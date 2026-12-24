"""Ollama reads a call and proposes question -> answer moments worth showing on matboss.online.

The model only proposes. Every moment is checked here (right speakers, answer right after the question, quotes that
really are in the transcript) and then waits in the review queue; nothing reaches the website without a person.
"""

from __future__ import annotations

import difflib
import json
import re
from typing import Any, Optional

import httpx

from . import speakers
from .config import settings
from .deepgram import utterances

HESITATIONS = {"um", "uh", "uhm", "umm", "uhh", "erm", "er", "hmm", "hm", "mm", "mhm", "ah", "eh"}
# Ammar's calls with Top G (his AI coach) are not cold calls and never belong in the hero. They are recorded by the
# bot on its own server, not into the dialer's recordings/, but a call that sounds like one is skipped anyway.
TOP_G_MARKERS = re.compile(r"\b(top ?g|andrew tate|tristan tate|cobra tate|bugatti|escape the matrix|"
                           r"hustler'?s university|brokies?)\b", re.I)
MAX_TURNS = 80
NUM_PREDICT = 900

SCHEMA = {
    "type": "object",
    "properties": {
        "moments": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "question_turn": {"type": "integer"},
                    "answer_turn": {"type": "integer"},
                    "question_quote": {"type": "string"},
                    "answer_quote": {"type": "string"},
                    "theme": {"type": "string"},
                    "why": {"type": "string"},
                    "score": {"type": "integer"},
                },
                "required": ["question_turn", "answer_turn", "question_quote", "answer_quote", "theme", "why",
                             "score"],
            },
        },
    },
    "required": ["moments"],
}

SYSTEM = """You review a phone call between {seller} (he sells AI phone answering to martial arts schools) and a \
martial arts school in the U.S. or the UK.
If the other side is not a martial arts school (an AI coach such as Top G, a friend, a test call, a recording), \
return an empty list.
Find the best moments for a website that tells school owners: "your problem is common, I have talked to owners like \
you, and I ask the right questions."
A moment is one {SELLER} question turn followed by the school's direct answer turn.
Good answers admit or describe a real problem: missed calls during class, nobody at the front desk, after-hours or \
weekend calls, voicemail, slow callbacks, lost trial bookings, parents who never call back, the owner doing \
everything alone, staff stretched thin, how many calls they get or miss.
Good questions are short, specific and show he knows how a martial arts school runs.
Never pick: voicemail greetings, automated receptionists, rude or hostile replies, plain "not interested" brush-offs, \
talk about MatBoss prices, anything personal about the caller, or an answer that names a private person.
Copy both quotes word for word from the turn text. The answer quote is at most 22 words; the question quote at most \
18 words. Each quote must make sense on its own to a stranger: start the question quote where his sentence starts \
(include the words that say what he is asking about), and end the answer quote where the owner's sentence ends, \
never in the middle of a thought.
Return at most 3 moments, best first, or an empty list when nothing is good. Score 1-10: 10 means an owner plainly \
admits a problem an AI phone agent solves."""


SHAPE = ('{"moments": [{"question_turn": 12, "answer_turn": 13, "question_quote": "...", "answer_quote": "...", '
         '"theme": "missed calls", "why": "...", "score": 8}]}')


def _parse(content: str) -> dict[str, Any]:
    """The moments in a model reply. Without a grammar the model sometimes adds words, a second object, or writes
    each moment as its own object: every JSON object in the reply is read, and the moments from all of them kept."""
    text = re.sub(r"```(?:json)?", "", content or "")
    decoder = json.JSONDecoder()
    found: list[dict[str, Any]] = []
    seen_object = False
    pos = text.find("{")
    while pos >= 0:
        try:
            obj, end = decoder.raw_decode(text, pos)
        except ValueError:
            pos = text.find("{", pos + 1)
            continue
        if isinstance(obj, dict):
            seen_object = True
            if isinstance(obj.get("moments"), list):
                found.extend(m for m in obj["moments"] if isinstance(m, dict))
            elif "question_turn" in obj and "answer_turn" in obj:
                found.append(obj)
        pos = text.find("{", end)
    if not seen_object:
        raise ValueError("no JSON object in the reply")
    return {"moments": found}


class ScanError(RuntimeError):
    pass


class OllamaBusy(ScanError):
    """Ollama did not answer in time: shared with other workers, not this call's fault. Try again later."""


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9']+", "", (text or "").lower())


def build_turns(tracks: list[list[dict[str, Any]]], seller_channel: int, *, join_gap: float = 1.2,
                join_span: float = 45.0) -> list[dict[str, Any]]:
    """Both channels interleaved in the order things were said. Each turn keeps its channel and word indices."""
    rows = []
    for ch, words in enumerate(tracks):
        for u in utterances(words):
            rows.append((u["start"], ch, u))
    rows.sort(key=lambda r: r[0])
    turns: list[dict[str, Any]] = []
    for _, ch, u in rows:
        last = turns[-1] if turns else None
        if last and last["channel"] == ch and u["start"] - last["end"] <= join_gap \
                and u["end"] - last["start"] <= join_span:
            last["end"] = u["end"]
            last["words"].extend(u["words"])
            last["text"] = f"{last['text']} {u['text']}"
        else:
            turns.append({"channel": ch, "role": "seller" if ch == seller_channel else "owner",
                          "start": u["start"], "end": u["end"], "words": list(u["words"]), "text": u["text"]})
    for i, t in enumerate(turns):
        t["n"] = i
    return turns


def decide_seller(tracks: list[list[dict[str, Any]]]) -> speakers.Decision:
    as_utterances = {}
    for ch, words in enumerate(tracks):
        as_utterances[str(ch)] = [speakers.Utterance(u["start"], u["end"], u["text"]) for u in utterances(words)]
    return speakers.choose_seller(as_utterances, prefer="0")


def worth_scanning(turns: list[dict[str, Any]], tracks: list[list[dict[str, Any]]]) -> Optional[str]:
    """None when the call is worth a model run, otherwise the reason it is not."""
    owner = [t for t in turns if t["role"] == "owner"]
    seller = [t for t in turns if t["role"] == "seller"]
    hit = TOP_G_MARKERS.search(" ".join(t["text"] for t in turns))
    if hit:
        return f"sounds like a call with Top G, not a cold call ('{hit.group(0)}')"
    owner_words = sum(len(t["words"]) for t in owner)
    if owner_words < 20:
        return f"the school said only {owner_words} words"
    if not any("?" in t["text"] for t in seller):
        return "no question was asked"
    if speakers.classify_voice(" ".join(t["text"] for t in owner))["kind"] == "agent":
        return "the school's side is an automated receptionist"
    if speakers.classify_voice(" ".join(t["text"] for t in seller))["kind"] == "agent":
        return "the calling side is an AI agent, not a person"
    answered = any(t["role"] == "seller" and "?" in t["text"] and i + 1 < len(turns)
                   and turns[i + 1]["role"] == "owner" and len(turns[i + 1]["words"]) >= 6
                   for i, t in enumerate(turns))
    if not answered:
        return "no question got an answer of six words or more"
    return None


def _listing(turns: list[dict[str, Any]], seller_name: str, max_chars: int) -> str:
    lines, size = [], 0
    for t in turns[:MAX_TURNS]:
        who = seller_name.upper() if t["role"] == "seller" else "SCHOOL"
        text = t["text"] if len(t["text"]) <= 500 else t["text"][:500] + " ..."
        line = f"T{t['n']} {who}: {text}"
        size += len(line)
        if size > max_chars:
            break
        lines.append(line)
    return "\n".join(lines)


def ask(turns: list[dict[str, Any]]) -> list[dict[str, Any]]:
    s = settings()
    system = SYSTEM.format(seller=s.seller_name, SELLER=s.seller_name.upper())
    if s.ollama_format == "none":
        system += "\nAnswer with JSON only, no other words, in exactly this shape:\n" + SHAPE
    # What is left of the context after the instructions and the answer, at about 3 characters a token.
    max_chars = max(2000, (s.ollama_ctx - NUM_PREDICT - len(system) // 3 - 150) * 3)
    body = {
        "model": s.ollama_model,
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": "The call, one turn per line:\n\n" + _listing(turns, s.seller_name, max_chars)}],
        "stream": False,
        "options": {"temperature": 0.1, "num_ctx": s.ollama_ctx, "num_predict": NUM_PREDICT,
                    "num_thread": s.ollama_threads},
        "keep_alive": "5m",
    }
    if s.ollama_format == "schema":
        body["format"] = SCHEMA
    elif s.ollama_format == "json":
        body["format"] = "json"
    try:
        resp = httpx.post(f"{s.ollama_url}/api/chat", json=body,
                          timeout=httpx.Timeout(s.ollama_timeout, connect=10.0))
    except httpx.TransportError as error:  # timeouts, refused or dropped connections: Ollama, not the call
        raise OllamaBusy(f"Ollama at {s.ollama_url} did not answer within {s.ollama_timeout:.0f} s "
                         f"({type(error).__name__}); it is shared, so the call waits for the next run") from error
    except httpx.HTTPError as error:
        raise ScanError(f"could not reach Ollama at {s.ollama_url}: {error}") from error
    if resp.status_code == 503:
        raise OllamaBusy("Ollama's queue is full; the call waits for the next run")
    if resp.status_code != 200:
        raise ScanError(f"Ollama refused the request ({resp.status_code}): {resp.text[:300]}")
    try:
        content = _parse(resp.json()["message"]["content"])
    except (KeyError, ValueError, TypeError) as error:
        raise ScanError("Ollama did not return the JSON it was asked for") from error
    return list(content.get("moments") or [])


def locate(quote: str, turn: dict[str, Any], words: list[dict[str, Any]]) -> Optional[tuple[int, int]]:
    """The word indices (inclusive) a quote covers inside a turn, tolerant of small wording slips."""
    target = [_norm(t) for t in re.split(r"\s+", quote or "") if _norm(t) and _norm(t) not in HESITATIONS]
    seq = [(i, _norm(words[i]["text"])) for i in turn["words"]]
    seq = [(i, t) for i, t in seq if t and t not in HESITATIONS]
    if not target or not seq:
        return None
    tokens = [t for _, t in seq]
    n = len(target)
    for start in range(len(tokens) - n + 1):
        if tokens[start:start + n] == target:
            return seq[start][0], seq[start + n - 1][0]
    sm = difflib.SequenceMatcher(a=tokens, b=target, autojunk=False)
    blocks = [b for b in sm.get_matching_blocks() if b.size]
    if not blocks or sum(b.size for b in blocks) / n < 0.6:
        return None
    a0, a1 = blocks[0].a, blocks[-1].a + blocks[-1].size - 1
    if a1 - a0 + 1 > n * 1.6 + 2:
        return None
    return seq[a0][0], seq[a1][0]


def _last_question(turn: dict[str, Any], words: list[dict[str, Any]]) -> Optional[tuple[int, int]]:
    """Fallback for a question quote that could not be found: the turn's last sentence ending in '?'."""
    idx = turn["words"]
    end = next((k for k in range(len(idx) - 1, -1, -1) if words[idx[k]]["text"].endswith("?")), None)
    if end is None:
        return None
    start = end
    while start > 0 and not re.search(r"[.?!]$", words[idx[start - 1]]["text"]):
        start -= 1
    return idx[start], idx[end]


def moments(turns: list[dict[str, Any]], tracks: list[list[dict[str, Any]]]) -> list[dict[str, Any]]:
    """Ask the model, then keep only the moments that check out, each with its word spans."""
    s = settings()
    out = []
    by_n = {t["n"]: t for t in turns}
    for m in ask(turns):
        try:
            q_turn, a_turn = by_n[int(m["question_turn"])], by_n[int(m["answer_turn"])]
        except (KeyError, TypeError, ValueError):
            continue
        if q_turn["role"] != "seller" or a_turn["role"] != "owner" or not 0 < a_turn["n"] - q_turn["n"] <= 3:
            continue
        score = int(m.get("score") or 0)
        if score < s.min_score:
            continue
        q_words, a_words = tracks[q_turn["channel"]], tracks[a_turn["channel"]]
        q_span = locate(str(m.get("question_quote") or ""), q_turn, q_words) or _last_question(q_turn, q_words)
        a_span = locate(str(m.get("answer_quote") or ""), a_turn, a_words)
        if a_span is None and len(a_turn["words"]) <= 30:
            a_span = (a_turn["words"][0], a_turn["words"][-1])
        if not q_span or not a_span:
            continue
        if any(abs(x["answer"]["span"][0] - a_span[0]) < 3 and x["answer"]["channel"] == a_turn["channel"]
               for x in out):
            continue
        out.append({
            "score": score,
            "theme": str(m.get("theme") or "")[:80],
            "why": str(m.get("why") or "")[:300],
            "question": {"channel": q_turn["channel"], "turn": q_turn["n"], "span": list(q_span)},
            "answer": {"channel": a_turn["channel"], "turn": a_turn["n"], "span": list(a_span)},
        })
    return out[:3]
