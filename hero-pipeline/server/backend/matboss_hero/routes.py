"""HTTP: the dashboard at /matboss (through the SSH tunnel: http://localhost:18099/matboss) and its API at
/api/matboss. Everything here answers loopback requests only and 404s anything that came through the Cloudflare
tunnel, on top of the app's own public-host guard: this page holds a Google sign-in and a publish button.
"""

from __future__ import annotations

import html
import os
import re
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any, Optional
from urllib.parse import parse_qs, urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from pydantic import BaseModel

from . import captions, clips, google, pipeline, publish, sheet, store
from .config import settings

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "matboss"
CF_HEADERS = ("cf-ray", "cf-connecting-ip", "cf-ipcountry", "cf-visitor")


def local_only(request: Request) -> None:
    host = request.client.host if request.client else ""
    if host not in ("127.0.0.1", "::1", "localhost") or any(h in request.headers for h in CF_HEADERS):
        raise HTTPException(status_code=404)


def _scope_is_local(scope: dict[str, Any]) -> bool:
    client = scope.get("client") or ("", 0)
    headers = {k.decode("latin-1").lower() for k, _ in scope.get("headers") or []}
    return client[0] in ("127.0.0.1", "::1", "localhost") and not headers & set(CF_HEADERS)


class GoogleCallbackShim:
    """ASGI middleware for a shared Google redirect URI: a GET to `path` that carries a MatBoss sign-in state and comes
    from this machine is served by /matboss/google/callback. Everything else, every YouTube sign-in included, passes
    through untouched."""

    TARGET = "/matboss/google/callback"

    def __init__(self, app: Any, path: str) -> None:
        self.app = app
        self.path = path

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") == "http" and scope.get("method") == "GET" and scope.get("path") == self.path:
            query = parse_qs((scope.get("query_string") or b"").decode("latin-1"))
            state = (query.get("state") or [""])[0]
            if state.startswith(google.STATE_PREFIX) and _scope_is_local(scope):
                scope = {**scope, "path": self.TARGET, "raw_path": self.TARGET.encode()}
        await self.app(scope, receive, send)


def install(app: Any, prefix: str) -> None:
    """Called from backend/api/app.py (the hook patch_app.py puts there)."""
    app.include_router(router, prefix=f"{prefix}/matboss")
    app.include_router(page_router)
    path = urlsplit(settings().google_redirect_uri).path
    if path and path != GoogleCallbackShim.TARGET:
        app.add_middleware(GoogleCallbackShim, path=path)


router = APIRouter(tags=["matboss"], dependencies=[Depends(local_only)])
page_router = APIRouter(include_in_schema=False, dependencies=[Depends(local_only)])

_scan_thread: Optional[threading.Thread] = None
_scan_lock = threading.Lock()


# --- pages -------------------------------------------------------------------------------------------------


def _asset(name: str, media_type: str) -> FileResponse:
    path = FRONTEND / name
    if not path.is_file():
        raise HTTPException(status_code=404)
    return FileResponse(path, media_type=media_type, headers={"Cache-Control": "no-cache"})


@page_router.get("/matboss")
def page() -> FileResponse:
    return _asset("index.html", "text/html; charset=utf-8")


@page_router.get("/matboss/app.js")
def page_js() -> FileResponse:
    return _asset("app.js", "text/javascript; charset=utf-8")


@page_router.get("/matboss/app.css")
def page_css() -> FileResponse:
    return _asset("app.css", "text/css; charset=utf-8")


@page_router.get("/matboss/google/connect", response_model=None)
def google_connect() -> Any:
    try:
        return RedirectResponse(google.authorize_url(), status_code=302)
    except google.GoogleError as error:
        return _message("Google sign-in could not start", str(error))


@page_router.get("/matboss/google/callback", response_model=None)
def google_callback(code: str = "", state: str = "", error: str = "") -> Any:
    if error:
        return _message("Google sign-in was not completed", f"Google said: {error}")
    try:
        google.finish(code, state)
    except google.GoogleError as err:
        return _message("Google sign-in failed", str(err))
    return RedirectResponse("/matboss?google=connected", status_code=302)


@page_router.get("/matboss/media/{pick_id}/{role}.m4a")
def media(pick_id: str, role: str) -> FileResponse:
    if role not in ("question", "answer") or not pick_id.replace("-", "").isalnum():
        raise HTTPException(status_code=404)
    path = settings().clips_dir / pick_id / f"{role}.m4a"
    if not path.is_file():
        raise HTTPException(status_code=404)
    return FileResponse(path, media_type="audio/mp4", headers={"Cache-Control": "no-cache"})


def _message(title: str, text: str) -> HTMLResponse:
    return HTMLResponse(f"""<!doctype html><meta charset="utf-8"><title>{html.escape(title)}</title>
<body style="font:16px system-ui;background:#0a0a0a;color:#eee;padding:40px;max-width:720px;margin:auto">
<h1 style="color:#dc2626">{html.escape(title)}</h1><p>{html.escape(text)}</p>
<p><a style="color:#d4a017" href="/matboss">Back to the dashboard</a></p></body>""", status_code=400)


# --- API ---------------------------------------------------------------------------------------------------


@router.get("/status", summary="Google, spreadsheet, pipeline and publish state")
def status() -> dict[str, Any]:
    s = settings()
    meta = store.kv_get("sheet_meta") or {}
    return {
        "google": google.status(),
        "sheet": meta if meta.get("workbooks") else None,
        "auto_publish": publish.auto_settings(),
        "last_publish_error": store.kv_get("last_publish_error"),
        "calls": store.call_counts(),
        "picks": store.pick_counts(),
        "running": pipeline.running(),
        "run_state": store.kv_get("run_state") or {},
        "last_run": store.kv_get("last_run"),
        "last_sync": store.kv_get("last_sync"),
        "last_publish": store.kv_get("last_publish"),
        "config": {
            "source_bucket": s.source_bucket, "public_bucket": s.public_bucket, "public_base": s.public_base,
            "ollama_model": s.ollama_model, "deepgram_model": s.deepgram_model, "speed": s.speed,
            "max_statement_s": s.max_statement_s, "r2_ready": bool(s.cf_account and s.cf_token),
            "deepgram_ready": bool(s.deepgram_key), "sheet_timezone": s.sheet_timezone,
        },
    }


@router.post("/google/disconnect")
def google_disconnect() -> dict[str, Any]:
    google.disconnect()
    return google.status()


class SheetIn(BaseModel):
    link: str


@router.post("/sheet", summary="Set the spreadsheet link and read it")
def sheet_set(body: SheetIn) -> dict[str, Any]:
    try:
        result = sheet.sync(body.link)
    except (ValueError, google.GoogleError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {**result, "schools": pipeline.rematch_all()}


@router.get("/sheet/available", summary="The connected account's spreadsheets, for the picker")
def sheet_available() -> dict[str, Any]:
    try:
        files = google.spreadsheets()
    except google.GoogleError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    linked = set(sheet.linked())
    return {"files": [{**f, "linked": f["id"] in linked, "country": sheet.country_of(f["name"])} for f in files]}


@router.post("/sheet/sync", summary="Read the spreadsheet again")
def sheet_sync() -> dict[str, Any]:
    try:
        result = sheet.sync()
    except (ValueError, google.GoogleError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {**result, "schools": pipeline.rematch_all()}


class UnlinkIn(BaseModel):
    id: str


@router.post("/sheet/unlink", summary="Stop reading one workbook")
def sheet_unlink(body: UnlinkIn) -> dict[str, Any]:
    try:
        return sheet.unlink(body.id)
    except (ValueError, google.GoogleError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


class AutoIn(BaseModel):
    enabled: bool
    min_score: int = 9


@router.post("/auto-publish", summary="Publish strong picks without review (only when the school is certain)")
def auto_publish(body: AutoIn) -> dict[str, Any]:
    store.kv_set("auto_publish", {"enabled": body.enabled, "min_score": max(6, min(10, int(body.min_score)))})
    return publish.auto_settings()


@router.get("/schools", summary="Search the spreadsheet's school rows")
def schools(q: str = Query("", max_length=80)) -> list[dict[str, Any]]:
    return [sheet.public(r) for r in sheet.search(q)]


def _called(p: dict[str, Any], call: Optional[dict[str, Any]] = None) -> Optional[dict[str, Any]]:
    """The call time the site will show for this pick, with the school chosen now."""
    call = call if call is not None else (store.get_call(p["call_id"]) or {})
    chosen = sheet.refresh_school(((p.get("school") or {}).get("chosen")))
    return sheet.called_at(chosen, call) if chosen else None


@router.get("/picks", summary="The review queue")
def picks(status: str = Query("pending", pattern="^(pending|approved|rejected|all)$"),
          limit: int = Query(30, ge=1, le=200), offset: int = Query(0, ge=0)) -> dict[str, Any]:
    rows = store.list_picks(status, limit, offset)
    for p in rows:
        changed = {role: p[role] for role in ("question", "answer") if p.get(role) and captions.ensure(p[role])}
        if changed:
            store.update_pick(p["id"], **changed)
        if p["status"] == "pending":
            p["school"] = pipeline.rematch(p) or p.get("school")
        call = store.get_call(p["call_id"]) or {}
        p["call"] = {"id": call.get("id"), "recorded_at": call.get("recorded_at"), "uploaded": call.get("uploaded"),
                     "duration": call.get("duration"), "to_number": call.get("to_number")}
        p["called_at"] = _called(p, call)
        for role in ("question", "answer"):
            (p.get(role) or {}).pop("peaks", None)
            p[role]["url"] = _media_url(p["id"], role, p[role])
    return {"picks": rows, "counts": store.pick_counts()}


class DecisionIn(BaseModel):
    action: str
    school_ref: Optional[str] = None
    question_text: Optional[str] = None
    answer_text: Optional[str] = None
    question_offset_ms: Optional[int] = None
    answer_offset_ms: Optional[int] = None


@router.post("/picks/{pick_id}", summary="Approve, reject, reset, or set the school / shown text")
def decide(pick_id: str, body: DecisionIn) -> dict[str, Any]:
    p = store.get_pick(pick_id)
    if not p:
        raise HTTPException(status_code=404, detail="no such pick")
    fields: dict[str, Any] = {}
    if body.school_ref is not None:
        school = p.get("school") or {}
        if body.school_ref == "":
            school.update(chosen=None, chosen_by="reviewer")
        else:
            row = sheet.by_ref(body.school_ref)
            if not row:
                raise HTTPException(status_code=400, detail="that spreadsheet row no longer exists")
            school.update(chosen=sheet.public(row), chosen_by="reviewer")
        fields["school"] = school
    recut: list[str] = []
    for role, text, offset in (("question", body.question_text, body.question_offset_ms),
                               ("answer", body.answer_text, body.answer_offset_ms)):
        clip = p[role]
        if text is not None and text.strip() and re.sub(r"\s+", " ", text).strip()[:400] != clip.get("text"):
            clip["text"] = re.sub(r"\s+", " ", text).strip()[:400]
            clip["edited"] = True
            captions.ensure(clip)  # the new words, placed on the clip's measured word times
            fields[role] = clip
            # Words taken out of the caption come out of the audio too (and words typed back in come back).
            if clip.get("render_v") != clips.RENDER_V or clips.deletions(clip.get("spoken") or [], clip["text"]) \
                    != (clip.get("deleted") or []):
                recut.append(role)
        if offset is not None:
            captions.set_offset(clip, offset)
            fields[role] = clip
    if body.action in ("approve", "reject"):
        if body.action == "approve" and not ((fields.get("school") or p.get("school") or {}).get("chosen")):
            raise HTTPException(status_code=400, detail="choose the school before approving")
        fields.update(status="approved" if body.action == "approve" else "rejected", decided=store.now())
    elif body.action == "reset":
        fields.update(status="pending", decided=None)
    elif body.action != "edit":
        raise HTTPException(status_code=400, detail="action must be approve, reject, reset or edit")
    store.update_pick(pick_id, **fields)
    if recut:
        _recut(pick_id, recut)       # publishes again by itself when the pick is live
    # The hero updates itself: approving, taking back, or editing a live pair publishes in the background.
    elif p["status"] == "approved" or fields.get("status") == "approved":
        publish.request()
    updated = store.get_pick(pick_id) or {}
    if updated:
        updated["called_at"] = _called(updated)
        for role in ("question", "answer"):
            if updated.get(role):
                updated[role].pop("peaks", None)
                updated[role]["url"] = _media_url(updated["id"], role, updated[role])
        updated["recut"] = recut
    return updated


def _media_url(pick_id: str, role: str, clip: dict[str, Any]) -> str:
    return f"/matboss/media/{pick_id}/{role}.m4a?v={re.sub(r'[^0-9]', '', str(clip.get('rendered') or ''))}"


def _recut(pick_id: str, roles: list[str]) -> None:
    """Cut the clips again in a child process (the aligner loads torch, which stays out of the web app)."""
    root = Path(__file__).resolve().parents[2]
    try:
        result = subprocess.run([sys.executable, "-m", "backend.matboss_hero", "recut", pick_id,
                                 "--roles", ",".join(roles)], cwd=root, capture_output=True, text=True,
                                timeout=900, env={**os.environ, "PYTHONUNBUFFERED": "1"},
                                preexec_fn=lambda: os.nice(5))
    except subprocess.TimeoutExpired as error:
        raise HTTPException(status_code=504, detail="cutting the audio again took too long") from error
    if result.returncode != 0:
        tail = (result.stderr or result.stdout or "").strip().splitlines()[-1:] or ["unknown error"]
        raise HTTPException(status_code=500, detail=f"the caption was saved, but the audio could not be cut: {tail[0][:300]}")


class ScanIn(BaseModel):
    limit: int = 30


@router.post("/scan", summary="Start a scan of new calls in the background")
def scan_now(body: ScanIn) -> dict[str, Any]:
    global _scan_thread
    with _scan_lock:
        if pipeline.running() or (_scan_thread and _scan_thread.is_alive()):
            return {"started": False, "reason": "a scan is already running"}

        def work() -> None:
            try:
                pipeline.run(limit=max(1, min(int(body.limit), 200)))
            except pipeline.Busy:
                pass

        _scan_thread = threading.Thread(target=work, name="matboss-scan", daemon=True)
        _scan_thread.start()
    return {"started": True}


@router.get("/preview", summary="The manifest the site would get if published now")
def preview() -> dict[str, Any]:
    manifest, _ = publish.build()
    return manifest


@router.post("/publish", summary="Publish the approved pairs to matboss.online")
def publish_now() -> dict[str, Any]:
    try:
        return publish.publish()
    except Exception as error:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"{type(error).__name__}: {error}") from error
