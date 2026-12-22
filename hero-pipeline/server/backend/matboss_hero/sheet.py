"""The prospect spreadsheets (U.S. Conquest, The Official UK): the source of truth for school names, phone numbers,
addresses and call times.

`sync()` reads every tab of every linked workbook (read-only), finds each tab's header row by what the headers say,
and keeps one record per school row, tagged with its workbook's country. `match()` finds the school a call was made
to, from three signals:

  number  the dialed number, when the recording knows it (the September calls)
  time    a date/time logged in a sheet close to when the recording was made
  name    the school's distinctive name words heard in the first seconds of the call

The reviewer sees the evidence and can pick another row; nothing is published on a guess alone.
"""

from __future__ import annotations

import difflib
import re
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, Optional
from zoneinfo import ZoneInfo

import httpx

from . import google, store
from .config import settings

SHEETS = "https://sheets.googleapis.com/v4/spreadsheets"
ZONES = {
    "US": ("America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles"),
    "UK": ("Europe/London",),
}
US_STATES = {
    "alabama": "AL", "alaska": "AK", "arizona": "AZ", "arkansas": "AR", "california": "CA", "colorado": "CO",
    "connecticut": "CT", "delaware": "DE", "florida": "FL", "georgia": "GA", "hawaii": "HI", "idaho": "ID",
    "illinois": "IL", "indiana": "IN", "iowa": "IA", "kansas": "KS", "kentucky": "KY", "louisiana": "LA",
    "maine": "ME", "maryland": "MD", "massachusetts": "MA", "michigan": "MI", "minnesota": "MN",
    "mississippi": "MS", "missouri": "MO", "montana": "MT", "nebraska": "NE", "nevada": "NV",
    "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC",
    "north dakota": "ND", "ohio": "OH", "oklahoma": "OK", "oregon": "OR", "pennsylvania": "PA",
    "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", "tennessee": "TN", "texas": "TX",
    "utah": "UT", "vermont": "VT", "virginia": "VA", "washington": "WA", "west virginia": "WV",
    "wisconsin": "WI", "wyoming": "WY", "district of columbia": "DC",
}
STATE_TZ = {
    **{s: "America/New_York" for s in "CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV".split()},
    **{s: "America/Chicago" for s in "AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI".split()},
    **{s: "America/Denver" for s in "CO ID MT NM UT WY".split()},
    "AZ": "America/Phoenix", "CA": "America/Los_Angeles", "NV": "America/Los_Angeles", "OR": "America/Los_Angeles",
    "WA": "America/Los_Angeles", "AK": "America/Anchorage", "HI": "Pacific/Honolulu",
}
TZ_WORDS = [
    (r"\b(e[sd]?t|eastern)\b", "America/New_York"), (r"\b(c[sd]?t|central)\b", "America/Chicago"),
    (r"\barizona\b", "America/Phoenix"), (r"\b(m[sd]?t|mountain)\b", "America/Denver"),
    (r"\b(p[sd]?t|pacific)\b", "America/Los_Angeles"), (r"\b(ak[sd]?t|alaska)\b", "America/Anchorage"),
    (r"\b(h[sd]?t|hawaii)\b", "Pacific/Honolulu"), (r"\b(gmt|bst|uk|london|britain|england)\b", "Europe/London"),
]
# Words that say what kind of place a school is, not which one: hearing "karate" proves nothing.
GENERIC = set("""
the and of a an at in for by to on llc inc ltd limited co corp company usa us uk america american british england
national international world martial arts art karate taekwondo tae kwon do tkd jiu jitsu jujitsu jiujitsu bjj
brazilian mma kickboxing boxing muay thai kung fu judo krav maga aikido hapkido kenpo kempo wing chun capoeira sambo
wrestling grappling academy academies studio studios school schools center centre centers centres dojo dojang gym
gyms club clubs family fitness kids kid youth self defense defence institute training sports sport team systems
system combat fighting fight fighters championship champions black belt belts association program programs
programme leadership dragon dragons tiger tigers warrior warriors elite premier pro best top one
""".split())
# Tiger, dragon, elite...: very common in school names, so a hit on one of them alone is not a match either.


# --- phone numbers ------------------------------------------------------------------------------------------


def digits(value: Any) -> str:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\D", "", str(value if value is not None else ""))


def phone_key(value: Any) -> str:
    """A phone number in national form, so '+44 20 7946 0000', '020 7946 0000' and '442079460000' agree, as do
    '+1 (512) 555-0134' and '5125550134'. Empty when it cannot be a phone number."""
    d = digits(value)
    if d.startswith("00"):
        d = d[2:]
    if d.startswith("44") and len(d) in (11, 12):
        d = d[2:]
    elif d.startswith("1") and len(d) == 11:
        d = d[1:]
    if d.startswith("0"):
        d = d[1:]
    return d if 9 <= len(d) <= 10 else ""


def phones_in(value: Any) -> list[str]:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        value = digits(value)
    found = []
    for chunk in re.findall(r"\+?\d[\d\s().\-]{7,17}\d", str(value or "")):
        key = phone_key(chunk)
        if key and key not in found:
            found.append(key)
    return found


def format_phone(key: str, country: str, raw: str) -> str:
    if country == "US" and len(key) == 10:
        return f"({key[:3]}) {key[3:6]}-{key[6:]}"
    raw = re.sub(r"\s+", " ", raw or "").strip()
    return raw if raw and not raw.replace(".", "").isdigit() else ("0" + key if country == "UK" else key)


def spreadsheet_id(value: str) -> str:
    value = (value or "").strip()
    m = re.search(r"/spreadsheets/d/([A-Za-z0-9_\-]{20,})", value)
    if m:
        return m.group(1)
    if re.fullmatch(r"[A-Za-z0-9_\-]{20,}", value):
        return value
    raise ValueError("That is not a Google Sheets link or id.")


def country_of(title: str) -> str:
    t = (title or "").lower()
    if re.search(r"\b(uk|u\.k\.|united kingdom|england|britain|british)\b", t):
        return "UK"
    return "US"


# --- reading -------------------------------------------------------------------------------------------------


def _norm_header(value: Any) -> str:
    # camelCase headers (the scraper's export: phoneNumber, websiteUrl, decisionMaker) become words first.
    value = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", str(value or ""))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9/ ]+", " ", value.lower())).strip()


# Scraper columns that look like a known role but are not it: social and map links, the contact form, Google's
# business status, ad and quality data, the email's type and source.
IGNORED_HEADER = re.compile(
    r"\b(facebook|instagram|twitter|linkedin|youtube|tiktok|place|maps?|form|meta|quality|geography|rating|review|"
    r"category|target|relevance)\b|^business status$|^email (type|source)$")


def role_of(header: Any) -> Optional[str]:
    h = _norm_header(header)
    if not h or IGNORED_HEADER.search(h):
        return None
    if "email" in h or "e mail" in h:
        return "email"
    if re.search(r"\b(time ?zone|tz)\b", h):
        return "tz"
    if re.search(r"\b(owner|contact|instructor|sensei|person|decision maker|manager)\b", h):
        return "owner"
    if "fax" not in h and (re.search(r"\b(phone|tel|telephone|mobile|cell|ph)\b", h) or h in ("number", "no")):
        return "phone"
    if re.search(r"\b(website|web site|url|site|domain|link)\b", h):
        return "website"
    if "address" in h or h in ("street", "location"):
        return "address"
    if h in ("city", "town"):
        return "city"
    if h in ("state", "st", "region", "county"):
        return "state"
    if "zip" in h or "postal" in h or "postcode" in h or "post code" in h:
        return "zip"
    if re.search(r"\b(date|day|called|dialed|dialled|when|call on)\b", h):
        return "time" if re.fullmatch(r"(call )?time( called)?", h) else "date"
    if re.search(r"\btime\b", h):
        return "time"
    if re.search(r"\b(name|school|business|dojo|academy|studio|company|title|gym|club)\b", h):
        return "name"
    if re.search(r"\b(status|outcome|result|notes?|comments?|disposition)\b", h):
        return "notes"
    return None


def _header_row(values: list[list[Any]]) -> tuple[int, dict[int, str]]:
    best: tuple[int, dict[int, str]] = (-1, {})
    for idx, row in enumerate(values[:30]):
        roles = {col: role_of(cell) for col, cell in enumerate(row)}
        roles = {col: r for col, r in roles.items() if r}
        kinds = set(roles.values())
        if ("name" in kinds or "phone" in kinds) and len(kinds & {"name", "phone", "address", "date", "time",
                                                                 "city", "state", "website"}) >= 2:
            if len(kinds) > len(set(best[1].values())):
                best = (idx, roles)
    return best


def _serial_to_datetime(value: float) -> datetime:
    # Rounded to the minute: 16:42 is stored as 0.69583333..., which would otherwise floor to 16:41.
    return datetime(1899, 12, 30) + timedelta(minutes=round(float(value) * 1440))


def _parse_date(value: Any, country: str) -> tuple[Optional[date], Optional[time]]:
    """A cell of a date column: a Sheets serial number (date + optional fraction of a day) or text."""
    if isinstance(value, bool) or value in (None, ""):
        return None, None
    if isinstance(value, (int, float)):
        if 20000 < float(value) < 80000:
            dt = _serial_to_datetime(value)
            has_time = abs(float(value) - int(float(value))) > 1e-6
            return dt.date(), (dt.time() if has_time else None)
        return None, None
    text = str(value).strip()
    try:
        from dateutil import parser as dparser  # noqa: PLC0415  (available through pandas)
        dt = dparser.parse(text, default=datetime(2000, 1, 1), fuzzy=True, dayfirst=country == "UK")
        has_time = bool(re.search(r"\d{1,2}:\d{2}|\d\s*(am|pm)\b", text, re.I))
        if dt.year == 2000 and not re.search(r"\b20\d{2}\b|\b\d{1,2}/\d{1,2}/\d{2}\b", text):
            return None, (dt.time() if has_time else None)
        return dt.date(), (dt.time() if has_time else None)
    except (ImportError, ValueError, OverflowError):
        return None, None


def _parse_time(value: Any) -> Optional[time]:
    if isinstance(value, bool) or value in (None, ""):
        return None
    if isinstance(value, (int, float)):
        minutes = round((float(value) % 1) * 1440) % 1440
        return time(minutes // 60, minutes % 60)
    m = re.search(r"(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?", str(value), re.I)
    if not m:
        m2 = re.search(r"\b(\d{1,2})\s*([ap]\.?m\.?)\b", str(value), re.I)
        if not m2:
            return None
        hour, minute, ampm = int(m2.group(1)), 0, m2.group(2)
    else:
        hour, minute, ampm = int(m.group(1)), int(m.group(2)), m.group(3)
    if ampm:
        hour = hour % 12 + (12 if ampm.lower().startswith("p") else 0)
    return time(hour % 24, minute % 60)


def _cell(row: list[Any], col: int) -> Any:
    return row[col] if col < len(row) else None


def _text(value: Any) -> str:
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\s+", " ", str(value if value is not None else "")).strip()


def parse_tab(title: str, values: list[list[Any]], *, workbook: str = "", workbook_id: str = "",
              country: str = "US") -> tuple[list[dict[str, Any]], dict[str, Any]]:
    head, roles = _header_row(values)
    info: dict[str, Any] = {"workbook": workbook, "tab": title, "header_row": head + 1 if head >= 0 else None,
                            "rows": 0, "columns": {}, "with_phone": 0, "with_call_time": 0}
    if head < 0:
        return [], info
    headers = values[head]
    info["columns"] = {_text(headers[c]): r for c, r in roles.items()}
    by_role: dict[str, list[int]] = {}
    for col, role in roles.items():
        by_role.setdefault(role, []).append(col)
    tab_state = US_STATES.get(title.strip().lower(), "") if country == "US" else ""
    out = []
    for idx in range(head + 1, len(values)):
        row = values[idx]
        if not any(_text(c) for c in row):
            continue

        def first(role: str) -> str:
            for col in by_role.get(role, []):
                text = _text(_cell(row, col))
                if text:
                    return text
            return ""

        name = first("name")
        phones: list[str] = []
        for col in by_role.get("phone", []):
            for p in phones_in(_cell(row, col)):
                if p not in phones:
                    phones.append(p)
        if not name and not phones:
            continue
        city, state, zip_ = first("city"), first("state") or tab_state, first("zip")
        address = first("address")
        if address and city and city.lower() not in address.lower():
            address = f"{address}, {city}"
        if address and state and not re.search(rf"\b{re.escape(state)}\b", address, re.I):
            address = f"{address}, {state}"
        if address and zip_ and zip_ not in address:
            address = f"{address} {zip_}"
        if not address and (city or state):
            address = ", ".join(x for x in (city, state) if x)
        called: list[dict[str, Any]] = []
        times = [t for t in (_parse_time(_cell(row, c)) for c in by_role.get("time", [])) if t]
        for col in by_role.get("date", []):
            d, t = _parse_date(_cell(row, col), country)
            if d is None:
                continue
            t = t or (times[0] if times else None)
            called.append({"date": d.isoformat(), "time": t.strftime("%H:%M") if t else None,
                           "column": _text(headers[col])})
        record = {
            "ref": f"{workbook_id[:8]}:{title}!{idx + 1}",
            "workbook": workbook,
            "country": country,
            "tab": title,
            "row": idx + 1,
            "name": name,
            "phones": phones,
            "phone": format_phone(phones[0], country, first("phone")) if phones else "",
            "address": address,
            "city": city,
            "state": state,
            "website": first("website"),
            "owner": first("owner"),
            "tz": first("tz"),
            "notes": first("notes")[:300],
            "called": called,
        }
        out.append(record)
        info["rows"] += 1
        info["with_phone"] += bool(phones)
        info["with_call_time"] += any(c["time"] for c in called)
    return out, info


def _get(url: str, params: Any = None) -> dict[str, Any]:
    resp = httpx.get(url, params=params, headers={"Authorization": f"Bearer {google.access_token()}"}, timeout=60)
    if resp.status_code != 200:
        try:
            err = resp.json().get("error", {})
            detail = f"{err.get('status') or resp.status_code}: {err.get('message') or ''}"
        except ValueError:
            detail = str(resp.status_code)
        raise google.GoogleError(f"Google Sheets refused the read ({detail[:300]})")
    return resp.json()


def linked() -> list[str]:
    """The linked workbook ids (the first version stored a single `sheet_id`)."""
    ids = list(store.kv_get("sheet_ids", []) or [])
    legacy = store.kv_get("sheet_id")
    if legacy and legacy not in ids:
        ids.insert(0, legacy)
    return ids


def unlink(sid: str) -> dict[str, Any]:
    ids = [i for i in linked() if i != sid]
    store.kv_set("sheet_ids", ids)
    store.kv_delete("sheet_id")
    return sync() if ids else _save([], [])


def _read_workbook(sid: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    meta = _get(f"{SHEETS}/{sid}", {"fields": "properties.title,sheets.properties(sheetId,title,sheetType)"})
    title = (meta.get("properties") or {}).get("title") or sid
    country = country_of(title)
    tabs = [s["properties"] for s in meta.get("sheets", [])
            if s.get("properties", {}).get("sheetType", "GRID") == "GRID"]
    rows: list[dict[str, Any]] = []
    tab_info = []
    for offset in range(0, len(tabs), 10):
        batch = tabs[offset:offset + 10]
        params = [("ranges", "'" + t["title"].replace("'", "''") + "'") for t in batch]
        params += [("valueRenderOption", "UNFORMATTED_VALUE"), ("dateTimeRenderOption", "SERIAL_NUMBER"),
                   ("majorDimension", "ROWS")]
        data = _get(f"{SHEETS}/{sid}/values:batchGet", params)
        for tab, rng in zip(batch, data.get("valueRanges", [])):
            parsed, info = parse_tab(tab["title"], rng.get("values") or [], workbook=title, workbook_id=sid,
                                     country=country)
            rows.extend(parsed)
            tab_info.append(info)
    summary = {
        "id": sid, "title": title, "country": country, "url": f"https://docs.google.com/spreadsheets/d/{sid}/edit",
        "tabs": len(tabs), "rows": len(rows), "with_phone": sum(1 for r in rows if r["phones"]),
        "with_call_time": sum(1 for r in rows if any(c["time"] for c in r["called"])), "tab_info": tab_info,
    }
    return rows, summary


def _save(rows: list[dict[str, Any]], books: list[dict[str, Any]]) -> dict[str, Any]:
    summary = {
        "workbooks": books,
        "rows": len(rows),
        "with_phone": sum(1 for r in rows if r["phones"]),
        "with_call_time": sum(1 for r in rows if any(c["time"] for c in r["called"])),
        "synced_at": store.now(),
    }
    store.kv_set("schools", rows)
    store.kv_set("sheet_meta", summary)
    return summary


def sync(link: Optional[str] = None) -> dict[str, Any]:
    """Read every linked workbook again; with `link`, add that workbook first."""
    ids = linked()
    if link:
        sid = spreadsheet_id(link)
        if sid not in ids:
            ids.append(sid)
    if not ids:
        raise ValueError("Paste the link of a prospect spreadsheet first.")
    rows: list[dict[str, Any]] = []
    books = []
    for sid in ids:
        r, summary = _read_workbook(sid)
        rows.extend(r)
        books.append(summary)
    store.kv_set("sheet_ids", ids)
    store.kv_delete("sheet_id")
    return _save(rows, books)


def schools() -> list[dict[str, Any]]:
    return store.kv_get("schools", []) or []


def search(query: str, limit: int = 25) -> list[dict[str, Any]]:
    q = (query or "").strip().lower()
    if not q:
        return []
    qd = digits(q)
    qk = phone_key(q)
    out = []
    for r in schools():
        hay = " ".join([r["name"], r["address"], r["city"], r["state"], r["tab"], r.get("workbook", "")]).lower()
        if q in hay or (len(qd) >= 4 and any(qd in p or (qk and qk == p) for p in r["phones"])):
            out.append(r)
            if len(out) >= limit:
                break
    return out


def by_ref(ref: str) -> Optional[dict[str, Any]]:
    return next((r for r in schools() if r["ref"] == ref), None)


# --- matching ------------------------------------------------------------------------------------------------


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def name_score(name: str, heard: str) -> tuple[float, list[str]]:
    distinctive = [t for t in dict.fromkeys(_tokens(name)) if t not in GENERIC and len(t) >= 3 and not t.isdigit()]
    if not distinctive:
        return 0.0, []
    heard_tokens = set(_tokens(heard))
    hits = []
    for tok in distinctive:
        if tok in heard_tokens or (len(tok) >= 5 and difflib.get_close_matches(tok, heard_tokens, n=1, cutoff=0.86)):
            hits.append(tok)
    return len(hits) / len(distinctive), hits


def _call_span(call: dict[str, Any]) -> Optional[tuple[datetime, datetime]]:
    def parse(value: Any) -> Optional[datetime]:
        if not value:
            return None
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            return None
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

    duration = float(call.get("duration") or 0)
    if call.get("recorded_at"):              # Twilio's own dateCreated: the call's start
        start = parse(call["recorded_at"])
        return (start, start + timedelta(seconds=duration)) if start else None
    end = parse(call.get("uploaded"))        # the dialer uploads seconds after the call ends
    return (end - timedelta(seconds=duration + 60), end) if end else None


def _time_score(row: dict[str, Any], span: tuple[datetime, datetime], window_min: float,
                home_tz: str) -> tuple[float, str]:
    best, why = 0.0, ""
    start, end = span
    zones = (home_tz, *ZONES.get(row.get("country") or "US", ZONES["US"]), "UTC")
    for c in row.get("called") or []:
        try:
            d = date.fromisoformat(c["date"])
        except (KeyError, ValueError):
            continue
        if c.get("time"):
            hh, mm = (int(x) for x in c["time"].split(":"))
            naive = datetime.combine(d, time(hh, mm))
            for tz in zones:
                at = naive.replace(tzinfo=ZoneInfo(tz))
                gap = 0.0 if start <= at <= end else min(abs((at - start).total_seconds()),
                                                         abs((at - end).total_seconds())) / 60
                score = max(0.0, 1 - gap / window_min) - (0 if tz == home_tz else 0.05)
                if score > best:
                    best, why = score, f"logged {c['time']} {tz.split('/')[-1].replace('_', ' ')} on {c['date']}, " \
                                       f"{gap:.0f} min from the recording"
        else:
            local_days = {start.astimezone(ZoneInfo(z)).date() for z in zones}
            if d in local_days and best < 0.3:
                best, why = 0.3, f"logged on {c['date']} (no time)"
    return best, why


def match(call: dict[str, Any], heard: str, limit: int = 3) -> dict[str, Any]:
    """The best school rows for a call, with the evidence for each. `heard`: the first seconds of both sides."""
    s = settings()
    rows = schools()
    if not rows:
        return {"best": None, "candidates": [], "confidence": "none", "note": "No spreadsheet has been read yet."}
    span = _call_span(call)
    dialed = phone_key(call.get("to_number"))
    # The country code of the dialed number says which workbook to look in (+1 U.S. Conquest, +44 The Official UK).
    raw = digits(call.get("to_number"))
    country = "UK" if raw.startswith(("44", "0044")) else "US" if raw.startswith("1") and len(raw) == 11 else None
    everywhere = rows
    if country and any(r.get("country") == country for r in rows):
        rows = [r for r in rows if r.get("country") == country]
    if dialed:
        # The number dialed decides, nothing else: the row of that country's workbook that carries it (any workbook
        # if that one has none). Several rows can carry one number (a school listed in two tabs, a head office):
        # the one whose name was heard on the call first. A number in no row is said so; no school is guessed.
        hits = [r for r in rows if dialed in r["phones"]] or [r for r in everywhere if dialed in r["phones"]]
        if hits:
            ranked = sorted(hits, key=lambda r: -name_score(r["name"], heard)[0])
            candidates = [{"school": public(r), "score": 10.0, "name": round(name_score(r["name"], heard)[0], 2),
                           "time": 0.0, "evidence": ["the number dialed is this school's number"]}
                          for r in ranked[:limit]]
            return {"best": candidates[0]["school"], "candidates": candidates, "confidence": "high",
                    "by_phone": True, "note": "" if len(hits) == 1 else f"{len(hits)} rows carry this number"}
        book = {"UK": "The Official UK", "US": "U.S. Conquest"}.get(country or "", "the spreadsheets")
        shown = call.get("to_number") or dialed
        return {"best": None, "candidates": [], "confidence": "none", "by_phone": False,
                "note": f"The number dialed, {shown}, is in no row of {book}."}
    # No number known for the call: the time logged in the sheet and the name heard, as evidence.
    scored = []
    for row in rows:
        evidence, total = [], 0.0
        t, why_t = _time_score(row, span, s.time_window_min, s.sheet_timezone) if span else (0.0, "")
        n, hits = name_score(row["name"], heard)
        if t > 0:
            evidence.append(why_t)
        if n > 0:
            evidence.append("heard " + ", ".join(f"'{h}'" for h in hits))
        if total == 0 and n < 0.5 and t < 0.5:
            continue
        total += 0.6 * n + 0.4 * t
        scored.append((total, n, t, row, evidence))
    scored.sort(key=lambda x: x[0], reverse=True)
    top = scored[:limit]
    candidates = [{"school": public(row), "score": round(total, 3), "name": round(n, 2), "time": round(t, 2),
                   "evidence": evidence} for total, n, t, row, evidence in top]
    if not top:
        return {"best": None, "candidates": [], "confidence": "none", "note": "No row matched."}
    total, n, t, row, _ = top[0]
    runner_up = top[1][0] if len(top) > 1 else 0
    runner_up_time = max((x[2] for x in scored[1:]), default=0.0)
    if total >= 10 or (n >= 0.5 and t >= 0.5):
        confidence = "high"
    elif t >= 0.95 and runner_up_time < 0.8:
        # Logged within a minute of the recording, and no other row within four minutes: the sheet says who it was.
        confidence = "high"
    elif (n >= 0.67 or t >= 0.75) and total - runner_up >= 0.15:
        confidence = "medium"
    else:
        confidence = "low"
    return {"best": candidates[0]["school"], "candidates": candidates, "confidence": confidence, "note": ""}


def public(row: dict[str, Any]) -> dict[str, Any]:
    return {k: row.get(k) for k in ("ref", "workbook", "country", "tab", "row", "name", "phone", "address", "city",
                                     "state", "website", "tz", "called")}


# --- when the call was made, in the school's own time ----------------------------------------------------


def zone_of(school: dict[str, Any]) -> str:
    """The school's time zone: the sheet's time-zone column, else its state, else its country."""
    raw = str(school.get("tz") or "").strip()
    if raw:
        if re.fullmatch(r"[A-Za-z]+/[A-Za-z_/\-]+", raw):  # "America/Chicago"; not "EST", which has no summer time
            try:
                ZoneInfo(raw)
                return raw
            except (KeyError, ValueError):
                pass
        for pattern, zone in TZ_WORDS:
            if re.search(pattern, raw.lower()):
                return zone
    if (school.get("country") or "US") == "UK":
        return "Europe/London"
    state = str(school.get("state") or "").strip()
    abbr = state.upper() if len(state) == 2 else US_STATES.get(state.lower(), "")
    return STATE_TZ.get(abbr, "America/New_York")


def recording_start(call: dict[str, Any]) -> Optional[datetime]:
    """When the recording began: Twilio's own start time, or the dialer's upload time less the call's length."""
    for key, back in (("recorded_at", 0.0), ("uploaded", float(call.get("duration") or 0))):
        value = call.get(key)
        if not value:
            continue
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            continue
        dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        return dt - timedelta(seconds=back)
    return None


def _part_of_day(hour: int) -> str:
    if 5 <= hour < 12:
        return "morning"
    if 12 <= hour < 17:
        return "afternoon"
    if 17 <= hour < 21:
        return "evening"
    return "night"


def called_at(school: Optional[dict[str, Any]], call: dict[str, Any]) -> Optional[dict[str, Any]]:
    """The minute the call was made, for the site: the time logged in the sheet when it agrees with the recording
    (the sheet is the source of truth), otherwise the recording's own start. Shown in the school's time zone."""
    s = settings()
    start = recording_start(call)
    span = _call_span(call)
    zone = zone_of(school or {})
    at, source = start, "recording"
    if school and span:
        best_gap = None
        zones = (s.sheet_timezone, zone, *ZONES.get(school.get("country") or "US", ZONES["US"]), "UTC")
        for c in school.get("called") or []:
            if not c.get("time"):
                continue
            try:
                d = date.fromisoformat(c["date"])
                hh, mm = (int(x) for x in c["time"].split(":"))
            except (KeyError, ValueError):
                continue
            for tz in zones:
                instant = datetime.combine(d, time(hh, mm)).replace(tzinfo=ZoneInfo(tz))
                gap = 0.0 if span[0] <= instant <= span[1] else min(abs((instant - span[0]).total_seconds()),
                                                                     abs((instant - span[1]).total_seconds())) / 60
                if gap <= s.time_window_min and (best_gap is None or gap < best_gap):
                    best_gap, at, source = gap, instant, "sheet"
    if at is None:
        return None
    local = at.astimezone(ZoneInfo(zone))
    us = (school or {}).get("country", "US") != "UK"
    return {
        "at": at.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "tz": zone,
        "source": source,
        "weekday": local.strftime("%A"),
        "part": _part_of_day(local.hour),
        "time": local.strftime("%I:%M %p").lstrip("0"),
        "zone": local.tzname() or "",
        "date": f"{local.strftime('%b')} {local.day}, {local.year}" if us else f"{local.day} {local.strftime('%b %Y')}",
    }


def refresh_school(school: Optional[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """The same row as it is in the sheet now (the sheet is the source of truth for names and numbers)."""
    if not school or not school.get("ref"):
        return school
    row = by_ref(school["ref"])
    return public(row) if row else school
