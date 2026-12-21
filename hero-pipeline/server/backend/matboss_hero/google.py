"""Google sign-in for the MatBoss account: read-only access to the U.S. Conquest spreadsheet.

The browser reaches this server through the SSH tunnel (localhost:18099 -> 127.0.0.1:8099), so Google's redirect to
http://localhost:18099/matboss/google/callback lands here. The refresh token is kept in a 0600 file in the hero's
data directory and is never returned by any route or written to a log.
"""

from __future__ import annotations

import base64
import json
import os
import re
import secrets
import threading
import time
from typing import Any, Optional
from urllib.parse import urlencode

import httpx

from . import store
from .config import ensure_dirs, settings

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly"
# Names of the account's spreadsheets, for the dashboard's picker (file names and dates only, never contents).
DRIVE_LIST_SCOPE = "https://www.googleapis.com/auth/drive.metadata.readonly"
SCOPES = ("openid", "email", SHEETS_SCOPE, DRIVE_LIST_SCOPE)
DRIVE_FILES = "https://www.googleapis.com/drive/v3/files"
STATE_TTL_S = 900

_lock = threading.Lock()
_cached: dict[str, Any] = {}


class GoogleError(RuntimeError):
    pass


def _read_token() -> Optional[dict[str, Any]]:
    path = settings().token_file
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _write_token(data: dict[str, Any]) -> None:
    s = ensure_dirs()
    tmp = s.token_file.with_suffix(".tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(data, fh)
    os.replace(tmp, s.token_file)


def _email_from_id_token(id_token: str) -> str:
    """The id_token came straight from Google's token endpoint over TLS; it is only read for display."""
    try:
        payload = id_token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        return str(json.loads(base64.urlsafe_b64decode(payload)).get("email") or "")
    except (IndexError, ValueError):
        return ""


def client_configured() -> bool:
    s = settings()
    return bool(s.google_client_id and s.google_client_secret)


# Marks a sign-in this dashboard started, so the shared callback address can tell it from YouTube's.
STATE_PREFIX = "mbh."


def authorize_url() -> str:
    s = settings()
    if not client_configured():
        raise GoogleError("No Google OAuth client is configured on the server (MATBOSS_GOOGLE_CLIENT_ID/SECRET "
                          "in /etc/rumble-intelligence/matboss.env, or GOOGLE_CLOUD_CLIENT_ID/SECRET).")
    state = STATE_PREFIX + secrets.token_urlsafe(24)
    store.kv_set("google_oauth_state", {"state": state, "at": time.time()})
    return AUTH_URL + "?" + urlencode({
        "client_id": s.google_client_id,
        "redirect_uri": s.google_redirect_uri,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "false",
        "state": state,
    })


def finish(code: str, state: str) -> dict[str, Any]:
    saved = store.kv_get("google_oauth_state") or {}
    store.kv_delete("google_oauth_state")
    if not state or not secrets.compare_digest(str(saved.get("state") or ""), state):
        raise GoogleError("The sign-in did not start here (state mismatch). Start again from the dashboard.")
    if time.time() - float(saved.get("at") or 0) > STATE_TTL_S:
        raise GoogleError("The sign-in took longer than 15 minutes. Start again from the dashboard.")
    s = settings()
    resp = httpx.post(TOKEN_URL, data={
        "code": code,
        "client_id": s.google_client_id,
        "client_secret": s.google_client_secret,
        "redirect_uri": s.google_redirect_uri,
        "grant_type": "authorization_code",
    }, timeout=30)
    body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    if resp.status_code != 200:
        raise GoogleError(f"Google refused the code: {body.get('error') or resp.status_code} "
                          f"{body.get('error_description') or ''}".strip())
    refresh = body.get("refresh_token")
    if not refresh:
        raise GoogleError("Google returned no refresh token. Remove the app's access at "
                          "https://myaccount.google.com/permissions and connect again.")
    granted = set(str(body.get("scope") or "").split())
    data = {
        "refresh_token": refresh,
        "email": _email_from_id_token(str(body.get("id_token") or "")),
        "scopes": sorted(granted),
        "connected_at": store.now(),
    }
    _write_token(data)
    with _lock:
        _cached.clear()
        if body.get("access_token"):
            _cached.update(token=body["access_token"], expires=time.time() + int(body.get("expires_in") or 0) - 60)
    return {"email": data["email"], "scopes": data["scopes"]}


def status() -> dict[str, Any]:
    s = settings()
    token = _read_token()
    return {
        "client_configured": client_configured(),
        "redirect_uri": s.google_redirect_uri,
        "connected": bool(token and token.get("refresh_token")),
        "email": (token or {}).get("email") or "",
        "scopes": (token or {}).get("scopes") or [],
        "connected_at": (token or {}).get("connected_at"),
        "sheets_scope": SHEETS_SCOPE in ((token or {}).get("scopes") or []),
        "drive_scope": DRIVE_LIST_SCOPE in ((token or {}).get("scopes") or []),
    }


def spreadsheets() -> list[dict[str, Any]]:
    """The spreadsheets the connected account can open, most recently changed first (name, id, date, owner)."""
    if not status()["drive_scope"]:
        raise GoogleError("Connect Google again (step 1) and allow \"See information about your Google Drive "
                          "files\": that lets this page list your spreadsheets.")
    files: list[dict[str, Any]] = []
    page = ""
    for _ in range(10):
        params = {"q": "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
                  "orderBy": "modifiedTime desc", "pageSize": "200", "supportsAllDrives": "true",
                  "includeItemsFromAllDrives": "true",
                  "fields": "nextPageToken,files(id,name,modifiedTime,owners(displayName))"}
        if page:
            params["pageToken"] = page
        resp = httpx.get(DRIVE_FILES, params=params, headers={"Authorization": f"Bearer {access_token()}"},
                         timeout=30)
        if resp.status_code != 200:
            try:
                err = resp.json().get("error") or {}
            except ValueError:
                err = {}
            message = str(err.get("message") or resp.text[:200])
            if "has not been used" in message or "is disabled" in message:
                link = re.search(r"https://console\.developers\.google\.com/\S+", message)
                raise GoogleError("Turn on the Google Drive API for this Google Cloud project, then try again"
                                  + (f": {link.group(0).rstrip('.')}" if link else "."))
            if resp.status_code in (401, 403) and "scope" in message.lower():
                raise GoogleError("Connect Google again (step 1) so this page may list your spreadsheets.")
            raise GoogleError(f"Google Drive refused the list ({resp.status_code}): {message}")
        body = resp.json()
        for f in body.get("files") or []:
            files.append({"id": f["id"], "name": f.get("name") or f["id"], "modified": f.get("modifiedTime"),
                          "owner": ((f.get("owners") or [{}])[0]).get("displayName") or ""})
        page = body.get("nextPageToken") or ""
        if not page:
            break
    return files


def access_token() -> str:
    with _lock:
        if _cached.get("token") and _cached.get("expires", 0) > time.time():
            return _cached["token"]
        token = _read_token()
        if not token or not token.get("refresh_token"):
            raise GoogleError("Google is not connected. Open http://localhost:18099/matboss and connect.")
        s = settings()
        resp = httpx.post(TOKEN_URL, data={
            "refresh_token": token["refresh_token"],
            "client_id": s.google_client_id,
            "client_secret": s.google_client_secret,
            "grant_type": "refresh_token",
        }, timeout=30)
        body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
        if resp.status_code != 200:
            reason = body.get("error") or resp.status_code
            if reason == "invalid_grant":
                raise GoogleError("Google revoked or expired the sign-in (invalid_grant). If the OAuth app is in "
                                  "'Testing', tokens expire after 7 days: set it to 'In production', then connect "
                                  "again.")
            raise GoogleError(f"Google refused the refresh: {reason}")
        _cached.update(token=body["access_token"], expires=time.time() + int(body.get("expires_in") or 0) - 60)
        return _cached["token"]


def disconnect() -> None:
    token = _read_token()
    if token and token.get("refresh_token"):
        try:
            httpx.post(REVOKE_URL, data={"token": token["refresh_token"]}, timeout=20)
        except httpx.HTTPError:
            pass
    try:
        settings().token_file.unlink()
    except OSError:
        pass
    with _lock:
        _cached.clear()
