"""The scan: find new calls in R2, transcribe each channel, let Ollama propose moments, cut the clips, queue them.

Runs from the ri-matboss timer every 15 minutes (and from the dashboard's "Scan now"). New calls are taken newest
first, so a call made today is reviewed today while the backlog drains behind it. One run at a time (file lock).
"""

from __future__ import annotations

import fcntl
import logging
import re
import shutil
import time
from datetime import datetime, timezone
from contextlib import contextmanager
from typing import Any, Iterator

from . import captions, clips, deepgram, publish, r2, scan, sheet, store, twilio
from .config import ensure_dirs, settings

log = logging.getLogger("matboss_hero")


class Busy(RuntimeError):
    pass


@contextmanager
def run_lock() -> Iterator[None]:
    s = ensure_dirs()
    fh = (s.data_dir / "run.lock").open("w")
    try:
        try:
            fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise Busy("a scan is already running") from error
        yield
    finally:
        fh.close()


def running() -> bool:
    s = ensure_dirs()
    with (s.data_dir / "run.lock").open("w") as fh:
        try:
            fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return True
        fcntl.flock(fh, fcntl.LOCK_UN)
    return False


def sync_calls() -> dict[str, Any]:
    found = r2.recordings()
    added = sum(store.add_call(c["id"], c["key"], c["size"], c["uploaded"] or "", c["recorded_at"], c["to_number"])
                for c in found)
    summary = {"found": len(found), "added": added, "at": store.now()}
    if twilio.configured():
        # The dialed number (and the exact start) of calls whose recording carries none.
        try:
            summary["numbers"] = twilio.fill_numbers(limit=300)
        except Exception as error:  # noqa: BLE001
            summary["numbers"] = {"error": str(error)[:200]}
    store.kv_set("last_sync", summary)
    return summary


def _early_text(tracks: list[list[dict[str, Any]]], seconds: float = 25.0) -> str:
    return " ".join(w["text"] for track in tracks for w in track if w["start"] < seconds)


def _compact_turns(turns: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [{"n": t["n"], "role": t["role"], "start": round(t["start"], 2), "end": round(t["end"], 2),
             "text": t["text"]} for t in turns]


def process_call(call: dict[str, Any]) -> dict[str, Any]:
    s = settings()
    cid = call["id"]
    ext = call["r2_key"].rsplit(".", 1)[-1]
    src = s.cache_dir / "calls" / f"{cid}.{ext}"
    if not src.is_file():
        r2.download(s.source_bucket, call["r2_key"], src)
    duration, channels = clips.probe(src)
    store.update_call(cid, duration=duration, channels=channels)
    call = {**call, "duration": duration, "channels": channels}

    def skip(reason: str) -> dict[str, Any]:
        store.update_call(cid, status="skipped", reason=reason)
        src.unlink(missing_ok=True)
        return {"id": cid, "status": "skipped", "reason": reason, "picks": 0}

    if duration < s.min_call_s:
        return skip(f"{duration:.0f} s: too short to be a conversation")
    tracks = deepgram.transcribe(src, s.cache_dir / "deepgram" / f"{cid}.json", channels=channels)
    tracks = [t for t in tracks if t]
    if len(tracks) < 2:
        return skip("only one voice in the recording")
    decision = scan.decide_seller(tracks)
    if decision.monologue or decision.buyer is None or decision.seller not in ("0", "1"):
        return skip("one-sided call (voicemail or no answer)")
    seller_channel = int(decision.seller)
    turns = scan.build_turns(tracks, seller_channel)
    store.update_call(cid, seller=decision.seller, transcript={
        "turns": _compact_turns(turns),
        "decision": {"seller": decision.seller, "buyer": decision.buyer, "confidence": decision.confidence,
                     "why": decision.why},
    })
    reason = scan.worth_scanning(turns, tracks)
    if reason:
        return skip(reason)

    found = scan.moments(turns, tracks)
    match = sheet.match(call, _early_text(tracks))
    store.update_call(cid, match=match)
    auto = publish.auto_settings()
    made, approved, problems = 0, 0, []
    for m in found:
        pick_id = f"{cid[-12:]}-{m['answer']['channel']}{m['answer']['span'][0]:04d}"
        dest = s.clips_dir / pick_id
        try:
            question = clips.render(src, audio_channels=channels, words=tracks[m["question"]["channel"]],
                                    channel=m["question"]["channel"], span=m["question"]["span"], role="question",
                                    dest=dest / "question.m4a")
            answer = clips.render(src, audio_channels=channels, words=tracks[m["answer"]["channel"]],
                                  channel=m["answer"]["channel"], span=m["answer"]["span"], role="answer",
                                  dest=dest / "answer.m4a")
        except clips.ClipError as error:
            problems.append(str(error))
            shutil.rmtree(dest, ignore_errors=True)
            continue
        # The words were measured on the audio before cutting (clips.render): the captions go on those times.
        for clip in (question, answer):
            clip["rendered"] = store.now()
            captions.ensure(clip)
        store.add_pick({
            "id": pick_id, "call_id": cid, "score": m["score"], "theme": m["theme"], "why": m["why"],
            "question": {**question, **m["question"]}, "answer": {**answer, **m["answer"]},
            # The school is the row carrying the number dialed (sheet.match); stamped so rematch() knows what
            # this was matched against.
            "school": {"chosen": match.get("best") if match.get("confidence") == "high" else None,
                       "confidence": match.get("confidence"),
                       "candidates": match.get("candidates") or [],
                       "chosen_by": "phone" if match.get("by_phone") else "auto",
                       "matched_with": (store.kv_get("sheet_meta") or {}).get("synced_at"),
                       "matched_number": call.get("to_number") or "", "rule": MATCH_RULE,
                       "note": match.get("note", "")},
        })
        made += 1
        # Auto-publish (off unless switched on in the dashboard): only a strong pick whose school is certain (the
        # dialed number, or the name heard *and* the logged time agree), so nothing goes live under a wrong name.
        if auto["enabled"] and m["score"] >= auto["min_score"] and match.get("confidence") == "high" \
                and match.get("best"):
            store.update_pick(pick_id, status="approved", decided=store.now())
            approved += 1
    note = f"{len(found)} moment(s) proposed, {made} queued" + (f", {approved} auto-approved" if approved else "") \
        + (f"; {'; '.join(problems)[:200]}" if problems else "")
    store.update_call(cid, status="scanned", reason=note)
    if not made:
        src.unlink(missing_ok=True)
    return {"id": cid, "status": "scanned", "reason": note, "picks": made, "approved": approved}


def run(limit: int = 30, *, sync: bool = True) -> dict[str, Any]:
    """One scan: list the bucket, then process up to ``limit`` calls. Raises Busy when another run holds the lock."""
    with run_lock():
        started = time.time()
        summary: dict[str, Any] = {"started": store.now(), "processed": 0, "picks": 0, "approved": 0, "skipped": 0,
                                   "failed": 0, "deferred": 0, "errors": []}
        store.kv_set("run_state", {"running": True, "started": summary["started"], "done": 0, "total": 0})
        try:
            if sync:
                summary["sync"] = sync_calls()
            # The spreadsheets are read again every hour, so rows added to them are found for new and old calls.
            synced_at = (store.kv_get("sheet_meta") or {}).get("synced_at") or ""
            stale = not synced_at or (datetime.now(timezone.utc)
                                      - datetime.fromisoformat(synced_at)).total_seconds() > SHEET_REFRESH_S
            if sheet.linked() and (not store.kv_get("schools") or stale):
                try:
                    sheet.sync()
                except Exception as error:  # noqa: BLE001
                    summary["errors"].append(f"sheet: {error}")
            if sheet.linked():
                summary["schools"] = rematch_all()
            todo = store.calls_to_process(limit)
            for idx, call in enumerate(todo):
                store.kv_set("run_state", {"running": True, "started": summary["started"], "done": idx,
                                           "total": len(todo), "call": call["id"]})
                try:
                    result = process_call(call)
                    summary["processed"] += 1
                    summary["picks"] += result["picks"]
                    summary["approved"] += result.get("approved", 0)
                    summary["skipped"] += result["status"] == "skipped"
                    if result.get("approved"):
                        # Live within the run: the hero updates as soon as a strong pick is found.
                        try:
                            summary["published"] = publish.publish().get("pairs")
                        except Exception as error:  # noqa: BLE001
                            summary["errors"].append(f"publish: {error}"[:200])
                except scan.OllamaBusy as error:
                    # Not the call's fault: it keeps its place and its attempts, and the run ends here, since the
                    # next call would wait just as long. The timer comes back in 15 minutes.
                    store.update_call(call["id"], status="new", reason=f"waiting for Ollama: {error}"[:400])
                    summary["deferred"] = len(todo) - idx
                    summary["errors"].append(f"stopped: {error}"[:200])
                    break
                except Exception as error:  # noqa: BLE001  (one bad call must not stop the run)
                    log.exception("matboss hero: call failed", extra={"call": call["id"]})
                    store.update_call(call["id"], status="failed", attempts=int(call.get("attempts") or 0) + 1,
                                      reason=f"{type(error).__name__}: {error}"[:400])
                    summary["failed"] += 1
                    summary["errors"].append(f"{call['id'][-8:]}: {error}"[:200])
        finally:
            summary["finished"] = store.now()
            summary["seconds"] = round(time.time() - started, 1)
            summary["errors"] = summary["errors"][:20]
            store.kv_set("last_run", summary)
            store.kv_set("run_state", {"running": False})
        return summary


MATCH_RULE = 2      # bumped when the matching rule changes: every pick is matched again once
SHEET_REFRESH_S = 3600


def rematch(pick: dict[str, Any]) -> dict[str, Any] | None:
    """The pick's school from the spreadsheets: again after every spreadsheet read, when the call's dialed number
    becomes known, and when the rule changes. The number dialed decides (``sheet.match``); a school the reviewer
    chose is kept unless the dialed number belongs to another row. Returns the new school, or None if unchanged."""
    synced = (store.kv_get("sheet_meta") or {}).get("synced_at")
    if not synced:
        return None
    school = pick.get("school") or {}
    call = store.get_call(pick["call_id"]) or {}
    number = call.get("to_number") or ""
    if (school.get("matched_with") == synced and school.get("matched_number", "") == number
            and school.get("rule") == MATCH_RULE):
        return None
    turns = (call.get("transcript") or {}).get("turns") or []
    match = sheet.match(call, " ".join(t["text"] for t in turns if t.get("start", 99) < 25))
    stamp = {"matched_with": synced, "matched_number": number, "rule": MATCH_RULE, "note": match.get("note", "")}
    mine = school.get("chosen") if school.get("chosen_by") == "reviewer" else None
    if mine:
        best = match.get("best") or {}
        if (match.get("by_phone") and best.get("ref") != mine.get("ref")
                and sheet.phone_key(number) not in sheet.phones_in(mine.get("phone"))):
            school = {"chosen": best, "confidence": "high", "candidates": match.get("candidates") or [],
                      "chosen_by": "phone", "replaced": mine.get("name"), **stamp}
        else:
            school = {**school, **stamp}
    else:
        by_phone = bool(match.get("by_phone"))
        school = {"chosen": match.get("best") if match.get("confidence") == "high" else None,
                  "confidence": match.get("confidence"), "candidates": match.get("candidates") or [],
                  "chosen_by": "phone" if by_phone else "auto", **stamp}
    store.update_pick(pick["id"], school=school)
    store.update_call(call["id"], match=match)
    return school


def rematch_all() -> dict[str, Any]:
    """Every pick (pending, approved, rejected) matched again where the spreadsheet, the dialed number or the rule
    changed since its last match. A live pair whose school changed is published again."""
    done = chosen = by_phone = 0
    republish = False
    for status in ("pending", "approved", "rejected"):
        for pick in store.list_picks(status, 5000, 0):
            try:
                school = rematch(pick)
            except Exception as error:  # noqa: BLE001
                log.warning("rematch %s: %s", pick["id"], error)
                continue
            if school is not None:
                done += 1
                chosen += bool(school.get("chosen"))
                by_phone += school.get("chosen_by") == "phone"
                old = (pick.get("school") or {}).get("chosen") or {}
                republish |= status == "approved" and old.get("ref") != (school.get("chosen") or {}).get("ref")
    out: dict[str, Any] = {"rematched": done, "school_found": chosen, "by_phone": by_phone}
    if republish:
        out["published"] = publish.publish()
    return out


def _source(call: dict[str, Any]) -> tuple[Any, int, list[list[dict[str, Any]]]]:
    """A call's recording (downloaded again if the cache lost it), its channel count and its words per channel,
    exactly as the scan saw them."""
    s = settings()
    ext = (call.get("r2_key") or "").rsplit(".", 1)[-1].lower() or "mp3"
    src = s.cache_dir / "calls" / f"{call['id']}.{ext}"
    if not src.exists():
        r2.download(s.source_bucket, call["r2_key"], src)
    channels = int(call.get("channels") or clips.probe(src)[1])
    tracks = deepgram.transcribe(src, s.cache_dir / "deepgram" / f"{call['id']}.json", channels=channels)
    return src, channels, [t for t in tracks if t]


def _same_words(text: str, words: list[str]) -> bool:
    norm = lambda t: [x for x in (re.sub(r"[^a-z0-9]+", "", w.lower()) for w in t.split()) if x]  # noqa: E731
    return norm(text) == norm(" ".join(words))


# A pick already in the queue was judged worth a look: a short real answer ("No. No. I haven't.") is kept.
RECUT_MIN_S = 0.6


def recut(pick_id: str, roles: tuple[str, ...] = ("question", "answer")) -> dict[str, Any]:
    """Cut a pick's clips again from the call, with the current cutter (clips.render) and the reviewer's caption.

    A caption the reviewer edited stays exactly as written, and every word they deleted from it is cut out of the
    audio; such a clip keeps its words (no sentences added). A caption nobody touched is cut fresh, on whole
    sentences. The caption timing offset is kept. An approved pick is published again."""
    pick = store.get_pick(pick_id)
    if not pick:
        raise KeyError(pick_id)
    call = store.get_call(pick["call_id"]) or {}
    src, channels, tracks = _source(call)
    s = settings()
    done = {}
    for role in roles:
        clip = pick[role]
        words = tracks[clip["channel"]]
        if clip.get("render_v") == clips.RENDER_V:
            edited = bool(clip.get("edited"))
            base = clip.get("spoken") or []
            span = clip.get("span_used") or clip["span"]
        else:
            # Cut before captions could cut audio: edited if the text is not the words the clip was made with.
            heard = [w[2] for w in (clip.get("words_deepgram") or clip.get("words") or [])]
            edited = not _same_words(clip.get("text") or "", heard)
            span = clip["span"]
            base = [[k, words[k]["text"]] for k in range(span[0], span[1] + 1) if not clips._hesitation(words[k]["text"])]
        if edited:
            deleted = clips.deletions(base, clip["text"])
            result = clips.render(src, audio_channels=channels, words=words, channel=clip["channel"], span=span,
                                  role=role, dest=s.clips_dir / pick_id / f"{role}.m4a", deleted=deleted,
                                  text=clip["text"], whole_sentences=False, min_s=RECUT_MIN_S)
        else:
            result = clips.render(src, audio_channels=channels, words=words, channel=clip["channel"],
                                  span=clip["span"], role=role, dest=s.clips_dir / pick_id / f"{role}.m4a",
                                  min_s=RECUT_MIN_S)
        offset = int((clip.get("captions") or {}).get("offset_ms") or 0)
        new = {**{k: clip[k] for k in ("channel", "turn", "span") if k in clip}, **result,
               "edited": edited, "rendered": store.now(), "captions": {"offset_ms": offset}}
        captions.ensure(new)
        store.update_pick(pick_id, **{role: new})
        done[role] = {"duration": new["duration"], "deleted": len(new["deleted"]), "edited": edited,
                      "words": len(new["words"]), "removed": new["removed"], "limited_db": new["limited_db"],
                      "span": [clip["span"], new["span_used"]], "text": new["text"]}
    if pick.get("status") == "approved":
        done["published"] = publish.publish()
    return done


def reprocess(call_id: str) -> dict[str, Any]:
    """Forget a call's picks that were never approved and process it again (e.g. after a prompt change)."""
    with run_lock():
        call = store.get_call(call_id)
        if not call:
            raise KeyError(call_id)
        for p in store.list_picks("pending", limit=1000):
            if p["call_id"] == call_id:
                shutil.rmtree(settings().clips_dir / p["id"], ignore_errors=True)
                store.update_pick(p["id"], status="rejected", decided=store.now(), why="replaced by a re-scan")
        store.update_call(call_id, status="new", attempts=0, reason="")
        return process_call(store.get_call(call_id))
