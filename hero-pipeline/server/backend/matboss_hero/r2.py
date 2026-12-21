"""Cloudflare R2 through the account API (the same token the laptop's cold-call pipeline uses; no S3 key).

Source bucket (call-recordings): read only. Keys are recordings/<yyyy>/<mm>/<CallSid>/<file>.(mp3|webm), plus
recordings/twilio-backfill-2026-10-08.json, which holds the real time and the dialed number of the September calls.
Public bucket (matboss-hero): the published clips and manifest.json, served by the matboss-hero Worker.
"""

from __future__ import annotations

import json
import re
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx

from .config import settings

API = "https://api.cloudflare.com/client/v4/accounts/{account}/r2/buckets/{bucket}/objects"
KEY_RE = re.compile(r"^(?:.*/)?(\d{4})/(\d{2})/(CA[0-9a-fA-F]{32})/([^/]+)\.(mp3|webm|wav|m4a|ogg|opus)$")
BACKFILL_RE = re.compile(r"twilio-backfill-\d{4}-\d{2}-\d{2}\.json$")


class R2Error(RuntimeError):
    pass


def _base(bucket: str) -> str:
    s = settings()
    if not s.cf_account or not s.cf_token:
        raise R2Error("R2 needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in /etc/rumble-intelligence/matboss.env")
    return API.format(account=s.cf_account, bucket=bucket)


def _headers(extra: Optional[dict[str, str]] = None) -> dict[str, str]:
    return {"Authorization": f"Bearer {settings().cf_token}", **(extra or {})}


def _check(resp: httpx.Response, what: str) -> httpx.Response:
    if resp.status_code >= 400:
        detail = resp.text[:300]
        raise R2Error(f"R2 {what} failed ({resp.status_code}): {detail}")
    return resp


def list_objects(bucket: str, prefix: str = "") -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    cursor = ""
    with httpx.Client(timeout=60) as client:
        while True:
            params = {"per_page": "1000"}
            if prefix:
                params["prefix"] = prefix
            if cursor:
                params["cursor"] = cursor
            payload = _check(client.get(_base(bucket), params=params, headers=_headers()), "listing").json()
            if not payload.get("success"):
                raise R2Error(f"R2 refused the listing: {payload.get('errors')}")
            out.extend(payload.get("result") or [])
            info = payload.get("result_info") or {}
            if not info.get("is_truncated") or not info.get("cursor"):
                break
            cursor = info["cursor"]
    return [o for o in out if str(o.get("key", "")).startswith(prefix)]


def _url(bucket: str, key: str) -> str:
    return f"{_base(bucket)}/{urllib.parse.quote(key, safe='/')}"


def get_bytes(bucket: str, key: str) -> bytes:
    with httpx.Client(timeout=600) as client:
        return _check(client.get(_url(bucket, key), headers=_headers()), f"download of {key}").content


def download(bucket: str, key: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    with httpx.Client(timeout=600) as client, client.stream("GET", _url(bucket, key), headers=_headers()) as resp:
        _check(resp, f"download of {key}")
        with part.open("wb") as fh:
            for chunk in resp.iter_bytes(1 << 20):
                fh.write(chunk)
    part.replace(dest)
    return dest


def put_bytes(bucket: str, key: str, data: bytes, content_type: str) -> None:
    with httpx.Client(timeout=300) as client:
        _check(client.put(_url(bucket, key), content=data, headers=_headers({"Content-Type": content_type})),
               f"upload of {key}")


def delete(bucket: str, key: str) -> None:
    with httpx.Client(timeout=60) as client:
        resp = client.delete(_url(bucket, key), headers=_headers())
        if resp.status_code not in (200, 204, 404):
            _check(resp, f"delete of {key}")


def _parse_time(value: Any) -> Optional[str]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat()


def recordings() -> list[dict[str, Any]]:
    """One entry per call (CallSid), newest first, with the dialed number and real time when the backfill knows
    them. When a call has more than one audio object, Twilio's dual-channel MP3 is preferred, then the largest."""
    s = settings()
    objects = list_objects(s.source_bucket, s.source_prefix)
    backfill: dict[str, dict[str, Any]] = {}
    for obj in objects:
        if BACKFILL_RE.search(str(obj.get("key", ""))):
            try:
                data = json.loads(get_bytes(s.source_bucket, obj["key"]))
                for entry in data.get("recordings") or []:
                    if entry.get("callSid"):
                        backfill[str(entry["callSid"])] = entry
            except (R2Error, ValueError):
                pass
    calls: dict[str, dict[str, Any]] = {}
    for obj in objects:
        key = str(obj.get("key") or "")
        m = KEY_RE.match(key)
        if not m:
            continue
        sid, ext = m.group(3), m.group(5)
        entry = {"id": sid, "key": key, "ext": ext, "size": int(obj.get("size") or 0),
                 "uploaded": _parse_time(obj.get("last_modified")), "recorded_at": None, "to_number": ""}
        meta = backfill.get(sid)
        if meta:
            entry["recorded_at"] = _parse_time(meta.get("dateCreated"))
            call = meta.get("call") or {}
            legs = call.get("childLegs") or []
            entry["to_number"] = str((legs[0].get("to") if legs else "") or call.get("to") or "")
        have = calls.get(sid)
        if have is None or (ext == "mp3" and have["ext"] != "mp3") or (
                ext == have["ext"] and entry["size"] > have["size"]):
            calls[sid] = entry
    return sorted(calls.values(), key=lambda c: c["recorded_at"] or c["uploaded"] or "", reverse=True)
