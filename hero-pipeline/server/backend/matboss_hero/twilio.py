"""The number dialed on a call, from Twilio, for recordings that carry none.

The softphone's browser recordings (.webm) are filed under their Twilio CallSid but hold no phone number. With
TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN (or TWILIO_API_KEY and TWILIO_API_SECRET) in matboss.env, each such call is
looked up once: the outgoing leg's "to" (a browser call is a parent leg from client:..., the dialed number is on its
child leg). Read-only; nothing is changed at Twilio.
"""

from __future__ import annotations

import logging
from email.utils import parsedate_to_datetime
from typing import Any

import httpx

from . import store
from .config import settings

log = logging.getLogger(__name__)
API = "https://api.twilio.com/2010-04-01/Accounts/{sid}"


class TwilioError(RuntimeError):
    pass


def configured() -> bool:
    s = settings()
    return bool(s.twilio_account_sid and s.twilio_user and s.twilio_secret)


def _get(client: httpx.Client, path: str, **params: Any) -> dict[str, Any]:
    s = settings()
    resp = client.get(API.format(sid=s.twilio_account_sid) + path, params=params or None,
                      auth=(s.twilio_user, s.twilio_secret), timeout=30)
    if resp.status_code == 404:
        return {}
    if resp.status_code != 200:
        raise TwilioError(f"Twilio refused the lookup ({resp.status_code})")
    return resp.json()


def _phone(value: Any) -> str:
    value = str(value or "")
    return value if value.startswith("+") or value.replace("-", "").isdigit() else ""


def _iso(value: Any) -> str:
    try:
        return parsedate_to_datetime(str(value)).isoformat() if value else ""
    except (TypeError, ValueError):
        return ""


def dialed(call_sid: str, client: httpx.Client) -> tuple[str, str]:
    """The number dialed on ``call_sid`` (E.164) and when the call started (ISO), "" for what Twilio doesn't know."""
    parent = _get(client, f"/Calls/{call_sid}.json")
    started = _iso(parent.get("start_time"))
    children = _get(client, "/Calls.json", ParentCallSid=call_sid, PageSize=5).get("calls") or []
    for leg in children:
        if _phone(leg.get("to")):
            return _phone(leg["to"]), started or _iso(leg.get("start_time"))
    return _phone(parent.get("to")), started


def fill_numbers(limit: int = 500) -> dict[str, Any]:
    """Look up the dialed number of calls that have none (once per call). Returns counts."""
    if not configured():
        return {"skipped": "Twilio is not configured"}
    with store.db() as con:
        rows = con.execute("SELECT id FROM calls WHERE to_number = '' ORDER BY uploaded DESC").fetchall()
    found = missing = 0
    with httpx.Client() as client:
        for row in rows:
            if found + missing >= limit:
                break
            call = store.get_call(row["id"]) or {}
            if (call.get("match") or {}).get("twilio_checked"):
                continue
            number, started = dialed(row["id"], client)
            if number:
                extra = {"recorded_at": started} if started and not call.get("recorded_at") else {}
                store.update_call(row["id"], to_number=number, **extra)
                found += 1
            else:
                store.update_call(row["id"], match={**(call.get("match") or {}), "twilio_checked": True})
                missing += 1
    return {"found": found, "not_found": missing}
