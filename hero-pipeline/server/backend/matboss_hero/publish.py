"""Publish the approved pairs: clips and manifest.json to the public R2 bucket (served by the matboss-hero Worker to
matboss.online), and the same files to the Storage Box as the master copy.

The site reads manifest.json on every visit, so a publish is all it takes to update the hero: no render, no deploy.
A publish runs by itself whenever a pair is approved or taken back (request()), and after a scan that auto-approved
pairs. Clip names are their content hash, so the site can cache them forever; manifest.json is the only file that
changes. A clip that is no longer approved is deleted from the public bucket, not just left unlinked.
"""

from __future__ import annotations

import fcntl
import hashlib
import json
import logging
import shlex
import subprocess
import threading
from pathlib import Path
from typing import Any

from . import captions, r2, sheet, store
from .config import ensure_dirs, settings

log = logging.getLogger("matboss_hero")
_request_lock = threading.Lock()
_pending = False
_worker: threading.Thread | None = None


def _digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:24]


def _conversations() -> int:
    s = settings()
    with store.db() as conn:
        row = conn.execute("SELECT COUNT(*) AS n FROM calls WHERE duration >= ? AND status IN ('scanned', 'skipped')",
                           (s.min_call_s,)).fetchone()
    return int(row["n"])


def build() -> tuple[dict[str, Any], dict[str, Path]]:
    """The manifest as it would be published, and the files it needs (public key -> local path)."""
    s = ensure_dirs()
    files: dict[str, Path] = {}
    pairs = []
    for p in reversed(store.list_picks("approved", limit=2000)):
        chosen = sheet.refresh_school((p.get("school") or {}).get("chosen"))
        entry: dict[str, Any] = {"id": p["id"], "theme": p["theme"], "school": None, "called": None}
        if chosen:
            entry["school"] = {k: chosen.get(k) or "" for k in ("name", "phone", "address", "city", "state",
                                                                 "country")}
        call = store.get_call(p["call_id"]) or {}
        entry["called"] = sheet.called_at(chosen, call)
        ok = True
        for role in ("question", "answer"):
            local = s.clips_dir / p["id"] / f"{role}.m4a"
            if not local.is_file():
                ok = False
                break
            key = f"clips/{_digest(local)}.m4a"
            files[key] = local
            clip = p[role]
            # Captions: the reviewer's text, word for word, each word timed on this clip (offset applied).
            entry[role] = {"src": key, "duration": clip["duration"], "text": clip["text"],
                           "captions": captions.published(clip), "peaks": clip["peaks"]}
        if ok:
            pairs.append(entry)
    music = store.kv_get("music")
    if music and music.get("local") and Path(music["local"]).is_file():
        files[music["src"]] = Path(music["local"])
        music = {k: music[k] for k in ("src", "volume", "duration", "title") if k in music}
    else:
        music = None
    countries = sorted({(e["school"] or {}).get("country") or "US" for e in pairs})
    manifest = {
        "version": 2,
        "generated": store.now(),
        "speed": s.speed,
        "seller": {"name": s.seller_name, "company": "MatBoss"},
        "fps": 30,
        "bands": 16,
        "music": music,
        "stats": {"conversations": _conversations(), "pairs": len(pairs), "countries": countries},
        "pairs": pairs,
    }
    return manifest, files


def _storagebox(files: dict[str, Path], manifest_bytes: bytes) -> dict[str, Any]:
    s = settings()
    if not s.storagebox_host:
        return {"status": "skipped", "error": "MATBOSS_STORAGEBOX_HOST is not set in matboss.env"}
    if not Path(s.storagebox_key).is_file():
        return {"status": "skipped", "error": f"no Storage Box key at {s.storagebox_key}"}
    staging = s.data_dir / "storagebox"
    keep = set()
    for key, local in files.items():
        target = staging / key
        target.parent.mkdir(parents=True, exist_ok=True)
        keep.add(target)
        if not target.exists():
            target.write_bytes(local.read_bytes())
    for folder in ("clips", "music"):
        for old in (staging / folder).glob("*"):
            if old.is_file() and old not in keep:
                old.unlink()
    (staging / "manifest.json").write_bytes(manifest_bytes)
    ssh = " ".join(shlex.quote(a) for a in ["ssh", "-p", "23", "-i", s.storagebox_key, "-o", "BatchMode=yes",
                                            "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=30"])
    result = subprocess.run(["rsync", "-rt", "--delete", "--mkpath", "--timeout=120", "-e", ssh, f"{staging}/",
                             f"{s.storagebox_host}:{s.storagebox_dir}/"],
                            capture_output=True, text=True, timeout=900)
    if result.returncode != 0:
        return {"status": "failed", "error": (result.stderr or result.stdout).strip()[-300:]}
    return {"status": "saved", "dir": s.storagebox_dir, "files": len(files) + 1}


def publish() -> dict[str, Any]:
    """Upload what changed and the new manifest. One publish at a time across processes (file lock)."""
    s = ensure_dirs()
    with (s.data_dir / "publish.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        manifest, files = build()
        uploaded: set[str] = set(store.kv_get("public_keys", []) or [])
        sent = 0
        for key, local in files.items():
            if key not in uploaded:
                r2.put_bytes(s.public_bucket, key, local.read_bytes(),
                             "audio/mpeg" if key.endswith(".mp3") else "audio/mp4")
                uploaded.add(key)
                sent += 1
                store.kv_set("public_keys", sorted(uploaded))
        body = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        r2.put_bytes(s.public_bucket, "manifest.json", body, "application/json")
        removed = 0
        for key in sorted(uploaded - set(files)):
            r2.delete(s.public_bucket, key)
            uploaded.discard(key)
            removed += 1
        store.kv_set("public_keys", sorted(uploaded))
        now = store.now()
        for pair in manifest["pairs"]:
            store.update_pick(pair["id"], published=now)
        box = _storagebox(files, body)
        summary = {"at": now, "pairs": len(manifest["pairs"]), "uploaded": sent, "removed": removed,
                   "manifest": f"{s.public_base}/manifest.json", "bytes": len(body), "storagebox": box}
        store.kv_set("last_publish", summary)
        store.kv_delete("last_publish_error")
        return summary


def request() -> None:
    """Publish soon, in the background. Requests that arrive while one runs are folded into one more publish."""
    global _pending, _worker
    with _request_lock:
        _pending = True
        if _worker and _worker.is_alive():
            return
        _worker = threading.Thread(target=_drain, name="matboss-publish", daemon=True)
        _worker.start()


def _drain() -> None:
    global _pending
    while True:
        with _request_lock:
            if not _pending:
                return
            _pending = False
        try:
            publish()
        except Exception as error:  # noqa: BLE001
            log.exception("matboss hero: publish failed")
            store.kv_set("last_publish_error", {"at": store.now(), "error": f"{type(error).__name__}: {error}"[:400]})


def set_music(source: Path, *, end: float = 132.0, volume: float = 0.26, title: str = "") -> dict[str, Any]:
    """The background track: the first `end` seconds of `source`, which the site loops. Short fades at both ends so
    the loop point does not click. Not loudness-processed: `volume` is the level between statements; the player
    lowers it further under the voices."""
    s = ensure_dirs()
    folder = s.data_dir / "music"
    folder.mkdir(exist_ok=True)
    tmp = folder / "encoding.m4a"
    fade_out = max(0.0, end - 0.04)
    result = subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source), "-t", f"{end:.3f}", "-vn",
         "-af", f"afade=t=in:d=0.015,afade=t=out:st={fade_out:.3f}:d=0.04", "-c:a", "aac", "-b:a", "128k",
         "-ar", "44100", "-ac", "2", "-movflags", "+faststart", str(tmp)],
        capture_output=True, text=True, timeout=300)
    if result.returncode != 0 or not tmp.is_file():
        raise RuntimeError(f"ffmpeg could not encode the music: {result.stderr.strip()[-300:]}")
    final = folder / f"{_digest(tmp)}.m4a"
    tmp.replace(final)
    for old in folder.glob("*.m4a"):
        if old != final:
            old.unlink()
    from .clips import probe  # noqa: PLC0415
    duration, _ = probe(final)
    value = {"src": f"music/{final.name}", "local": str(final), "volume": round(float(volume), 3),
             "duration": round(duration, 3), "title": title or source.stem}
    store.kv_set("music", value)
    return value


def auto_settings() -> dict[str, Any]:
    value = store.kv_get("auto_publish") or {}
    return {"enabled": bool(value.get("enabled")), "min_score": int(value.get("min_score") or 9)}
