"""Homepage headlines written by the server's own Ollama model from a long notes file (master.txt).

The model's window is small (num_ctx 4096 on the shared runner), the file is not, so it goes in three passes:

1. read: the file is cut into pieces that fit the window; for each, the model writes up to three headlines from
   what that piece says. Answers are kept on disk, so a stopped run picks up where it left off.
2. filter: duplicates, headlines too long to type and read in one beat, any figure the homepage would state as a
   fact (money, percentages, counts: in the notes they are worked examples), markdown, and headlines that say the
   AI fails are dropped.
3. judge: the same model keeps the strongest of each batch, round after round, until the count asked for is left;
   near-duplicates and a third line with the same opening words are skipped.

Same model, thread count and window as the scan (``config.settings``), so the shared runner is never reloaded.
"""

from __future__ import annotations

import hashlib
import json
import logging
import random
import re
import time
from pathlib import Path
from typing import Any

import httpx

from .config import settings

log = logging.getLogger(__name__)

CHUNK_CHARS = 9000        # ~2,400 tokens: the piece, the instructions and the answer fit in 4,096
MAX_CHARS = 64            # typed and still read within one 1.7 s beat
MIN_CHARS = 18
BATCH = 36                # candidates the judge sees at once
FINAL_BATCH = 48          # the last round sees them all at once
KEEP_PER_BATCH = 7

PRODUCT = ("MatBoss is an AI phone agent for martial arts schools in the U.S. and the UK. It answers the school's "
           "phone in the school's name while the owner is teaching on the mat (parents call 4-8 pm, the same hours "
           "as class), answers the questions the front desk answers all week, and books trial classes into the "
           "schedule. Missed calls are lost students: the parent hangs up and calls the next school on Google.")

WRITE = ("You write headlines for the homepage of matboss.online. " + PRODUCT + "\n\n"
         "Read the excerpt from the founder's notes. Write exactly 3 different hyper-sensational headlines that "
         "would stop a martial arts school owner mid-scroll: urgent, emotional, confrontational, built on the "
         "sharpest idea in the excerpt (lost students, missed calls, money walking out the door, the phone ringing "
         "during class).\n"
         "Each headline names one concrete moment or consequence taken from this excerpt, spoken straight to the "
         "owner, and each uses a different idea from it. Never a generic slogan such as "
         "'Stop Losing Money Now' or 'Missed Calls = Lost Students'.\n"
         "Rules: at most 60 characters each. Use only numbers that appear in the excerpt; never invent statistics, "
         "money amounts, names or guarantees. No hashtags, emoji or quotation marks. English.\n"
         'Answer with JSON only: {"headlines": ["...", "..."]}. If the excerpt has nothing for a school owner, '
         'answer {"headlines": []}.')

JUDGE = ("You choose headlines for the homepage of matboss.online. " + PRODUCT + "\n\n"
         "From the numbered list, choose the {keep} most hyper-sensational headlines: the ones that hit a martial "
         "arts school owner hardest and make them need to read on. Prefer short, concrete and different from each "
         "other; skip vague, clumsy or repetitive ones. Skip any headline that is not spoken to a school owner "
         "about their own school (advice to a founder, a salesperson or an agency), and any that says an AI, the "
         "phone agent or MatBoss fails.\n"
         'Answer with JSON only: {{"chosen": [numbers]}}, best first.')

AUDIENCE = ("A martial arts school's website will show this headline to the school owners who visit it. Is it "
            "spoken to the owner of a martial arts school about their own school (its phone, calls, parents, "
            "students, trials, classes or money)? Advice to a founder, a salesperson or an agency about their own "
            "customers, product, outreach or results is NO.\n"
            'Answer with JSON only: {"owner": true} or {"owner": false}.')

# A clock time ("6:40pm", "8 PM") is a scene the site can show; any other figure in the notes is a worked example
# (one school's tuition, the founder's own revenue), and on the homepage it would read as a claim.
CLOCK = re.compile(r"\b\d{1,2}(?::\d{2})?\s*(?:[-–]\s*\d{1,2}(?::\d{2})?\s*)?(?:am|pm)\b", re.I)
RANGE = re.compile(r"\b(\d{1,2})(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::\d{2})?\s*(?:am|pm)\b", re.I)
# The product's own failure: the opposite of what the page sells.
SELF_DEFEAT = re.compile(r"\b(ai|agent|bot|robot|matboss)\b.*\b(died|dies|dead|fail\w*|broke\w*|crash\w*|silent|"
                         r"offline|glitch\w*|errors?|gone)\b", re.I)
STOP = set("a an and are at be before by can do does for from get has have how if in is it its it's just now of on "
           "or our so stop that the their them then they this to was what when while who why will with you your "
           "you're".split())


def _ollama(system: str, user: str, num_predict: int, temperature: float) -> dict[str, Any]:
    s = settings()
    body = {
        "model": s.ollama_model, "stream": False, "format": "json", "keep_alive": "5m",
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "options": {"temperature": temperature, "num_ctx": s.ollama_ctx, "num_predict": num_predict,
                    "num_thread": s.ollama_threads},
    }
    for attempt in range(3):
        try:
            resp = httpx.post(f"{s.ollama_url}/api/chat", json=body,
                              timeout=httpx.Timeout(max(s.ollama_timeout, 900.0), connect=10.0))
            resp.raise_for_status()
            content = resp.json().get("message", {}).get("content", "")
            m = re.search(r"\{.*\}", content, re.S)
            return json.loads(m.group(0)) if m else {}
        except (httpx.HTTPError, json.JSONDecodeError) as error:
            log.warning("ollama attempt %d: %s", attempt + 1, error)
            time.sleep(10 * (attempt + 1))
    return {}


def chunks(text: str) -> list[str]:
    """Pieces of at most CHUNK_CHARS, cut at the merged files' own headers, then at paragraphs."""
    sections = re.split(r"\n=+\n# [^\n]*\n=+\n", text)
    out: list[str] = []
    for section in sections:
        piece = ""
        for para in re.split(r"\n\s*\n", section):
            para = para.strip()
            if not para:
                continue
            while len(para) > CHUNK_CHARS:
                out.append(para[:CHUNK_CHARS])
                para = para[CHUNK_CHARS:]
            if len(piece) + len(para) + 2 > CHUNK_CHARS and piece:
                out.append(piece)
                piece = ""
            piece = f"{piece}\n\n{para}" if piece else para
        if len(piece) > 200:
            out.append(piece)
    return out


def _clean(line: Any) -> str:
    line = re.sub(r"\s+", " ", str(line or "")).replace("*", "").replace("__", "").strip()
    return re.sub(r"^\d+[.)]\s*", "", line.strip("\"'“”‘’").strip())


def _numbers(text: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)?", text))


def _figures(text: str) -> bool:
    """A figure the homepage would state as fact: money, a percentage, a count, or a call window other than the
    4-8 pm the rest of the page names."""
    if re.search(r"[$£€%]", text) or any((a, b) != ("4", "8") for a, b in RANGE.findall(text)):
        return True
    return bool(re.search(r"\d", CLOCK.sub("", text)))


def _words(line: str) -> set[str]:
    return {w for w in re.findall(r"[a-z']+", line.lower()) if w not in STOP}


def _similar(a: str, b: str) -> bool:
    wa, wb = _words(a), _words(b)
    return bool(wa and wb) and len(wa & wb) / len(wa | wb) >= 0.5


def _opener(line: str) -> str:
    return " ".join(re.findall(r"[a-z']+", line.lower())[:2])


def varied(lines: list[str], count: int, per_opener: int = 2, ok: Any = None) -> list[str]:
    """In the given order, skipping near-duplicates of a line already kept, a third line opening with the same
    two words ("Missed calls ..."), and lines `ok` (asked last, as it costs a model call) turns down."""
    out: list[str] = []
    for line in lines:
        if any(_similar(line, kept) for kept in out):
            continue
        if sum(_opener(kept) == _opener(line) for kept in out) >= per_opener:
            continue
        if ok is not None and not ok(line):
            continue
        out.append(line)
        if len(out) == count:
            break
    return out


def _key(line: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", line.lower()).strip()


def read_pass(pieces: list[str], cache: Path, limit: int | None = None) -> list[dict[str, Any]]:
    done: dict[str, Any] = json.loads(cache.read_text("utf-8")) if cache.exists() else {}
    todo = [i for i in range(len(pieces)) if str(i) not in done]
    if limit is not None:
        todo = todo[:limit]
    for i in todo:
        started = time.time()
        answer = _ollama(WRITE, f"EXCERPT:\n{pieces[i]}", num_predict=180, temperature=0.8)
        done[str(i)] = [_clean(x) for x in (answer.get("headlines") or []) if isinstance(x, str)][:3]
        cache.write_text(json.dumps(done, ensure_ascii=False, indent=0), "utf-8")
        log.info("read %d/%d (piece %d, %.0f s): %s", len(done), len(pieces), i, time.time() - started,
                 " | ".join(done[str(i)]))
    # Cached drafts are cleaned again with the current rules.
    return [{"text": _clean(h), "piece": int(i)} for i, hs in done.items() for h in hs]


def filter_pass(candidates: list[dict[str, Any]], pieces: list[str]) -> list[dict[str, Any]]:
    seen, out = set(), []
    for c in candidates:
        text, key = c["text"], _key(c["text"])
        if not (MIN_CHARS <= len(text) <= MAX_CHARS) or not key or key in seen:
            continue
        if _numbers(text) - _numbers(pieces[c["piece"]]) or _figures(text):
            continue   # a figure the notes never gave, or a worked example read as a claim
        if re.search(r"[#@]|https?:", text) or SELF_DEFEAT.search(text):
            continue
        seen.add(key)
        out.append(c)
    return out


_verdicts: dict[str, bool] = {}


def for_owner(line: str) -> bool:
    """The model's yes/no, one headline at a time: a small model judges a single line far better than it skips
    lines while ranking a list."""
    if line not in _verdicts:
        _verdicts[line] = _ollama(AUDIENCE, f"HEADLINE: {line}", num_predict=12, temperature=0.0).get("owner") is True
        log.info("for a school owner? %s: %s", "yes" if _verdicts[line] else "NO", line)
    return _verdicts[line]


def judge_pass(candidates: list[dict[str, Any]], count: int, rounds_log: list[dict[str, Any]]) -> list[str]:
    # Near-duplicates go before judging, so the judge's choices are not spent on variations of one line.
    pool = varied([c["text"] for c in candidates], len(candidates), per_opener=len(candidates))
    rng = random.Random(17)
    while len(pool) > count:
        rng.shuffle(pool)
        survivors: list[str] = []
        # The last round sees every survivor and chooses exactly `count`. Earlier ones keep about a fifth of each
        # batch, never so few that fewer than 2.5 x `count` are left: the variety rules need room to choose.
        final = len(pool) <= FINAL_BATCH
        batches = [pool] if final else [pool[i:i + BATCH] for i in range(0, len(pool), BATCH)]
        for batch in batches:
            floor = -(-int(count * 2.5) // len(batches))
            # The last round ranks more than it needs, so `varied` can skip repeats and still fill the count.
            keep = min(len(batch), count + 8) if final else min(len(batch) // 2, max(KEEP_PER_BATCH, floor))
            listing = "\n".join(f"{i + 1}. {line}" for i, line in enumerate(batch))
            answer = _ollama(JUDGE.format(keep=keep), listing, num_predict=120, temperature=0.2)
            chosen: list[str] = []
            for n in answer.get("chosen") or []:
                try:
                    line = batch[int(n) - 1]
                except (ValueError, TypeError, IndexError):
                    continue
                if line not in chosen:
                    chosen.append(line)
            # The model sometimes chooses fewer than asked: the rest of the batch keeps its order.
            chosen += [line for line in batch if line not in chosen][:max(0, keep - len(chosen))]
            survivors += chosen[:keep]
        if final:
            # The judge's order first, then the lines it did not rank; a repeat only if nothing else is left.
            ranked = survivors + [line for line in pool if line not in survivors]
            rest = [c["text"] for c in candidates if c["text"] not in ranked]
            survivors = varied(ranked + rest, count, ok=for_owner)
            survivors += [line for line in ranked if line not in survivors][:count - len(survivors)]
        rounds_log.append({"in": len(pool), "out": len(survivors)})
        log.info("judge round: %d -> %d", len(pool), len(survivors))
        if len(survivors) >= len(pool):
            break
        pool = survivors
    return pool[:count]


def generate(path: str, count: int = 19, limit: int | None = None) -> dict[str, Any]:
    text = Path(path).read_text("utf-8", errors="replace")
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]
    work = settings().data_dir / "headlines" / digest
    work.mkdir(parents=True, exist_ok=True)
    pieces = chunks(text)
    candidates = read_pass(pieces, work / "read.json", limit)
    read_left = len(pieces) - len(json.loads((work / "read.json").read_text("utf-8")))
    result: dict[str, Any] = {"source": Path(path).name, "pieces": len(pieces), "pieces_left": read_left,
                              "model": settings().ollama_model, "candidates": len(candidates)}
    if read_left:
        return result
    kept = filter_pass(candidates, pieces)
    (work / "candidates.json").write_text(json.dumps([c["text"] for c in kept], ensure_ascii=False, indent=0), "utf-8")
    rounds: list[dict[str, Any]] = []
    chosen = judge_pass(kept, count, rounds)
    result.update({"after_filter": len(kept), "rounds": rounds, "headlines": chosen,
                   "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
    (work / "headlines.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), "utf-8")
    return result
