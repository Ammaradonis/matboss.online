"""Captions: the reviewer's text, word for word, each word timed on the finished clip (after the cuts, at 1.4×).

Where the times come from: each word is measured on the call's audio by the editor's aligner (wav2vec2, before the
clip is cut, clips.render) and carried through the same edit list the audio is cut with. Measured on 84 clean word
onsets, aligned times put a word's start a median 7 ms from where the speech begins (Deepgram alone: 30 ms, twice
the spread). Loudness checks and a second Deepgram pass were tried as judges and rejected: neither could tell a
correct clip from one shifted by 150 ms.

The reviewer may rewrite the text in the dashboard; `align()` puts the new words on the clip's measured words:

  kept word        its own time
  changed word     the time of the most similar word it replaces ("I will" -> "I'll", "call back" -> "callback"),
                   or, when none is alike, a share of the stretch it replaces
  added word       the gap between its neighbours (or shares a neighbour's time when there is no gap)
  removed word     dropped

Every word that did not keep its own time is counted as estimated, and the dashboard marks it. `offset_ms` moves a
whole clip's captions earlier (negative) or later, by ear, for the rare clip that feels off; applied when published.
"""

from __future__ import annotations

import difflib
import re
from typing import Any

MAX_OFFSET_MS = 600


def _norm(token: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (token or "").lower())


def tokens(text: str) -> list[str]:
    """Display tokens: words with their punctuation; a token of punctuation only ("—", "…") joins its neighbour."""
    out: list[str] = []
    for raw in (text or "").split():
        if not _norm(raw) and out:
            out[-1] = f"{out[-1]} {raw}"
        elif out and not _norm(out[-1]):
            out[-1] = f"{out[-1]} {raw}"
        else:
            out.append(raw)
    return out


def align(text: str, words: list[list[Any]], duration: float) -> dict[str, Any]:
    """`words`: the clip's timed words [[start, end, word], ...]. Returns {"words": [[start, end, token], ...],
    "estimated": [indices], "text": text} with times in seconds on the clip's own timeline."""
    shown = tokens(text)
    timed = [(float(w[0]), float(w[1]), str(w[2])) for w in words or [] if len(w) >= 3]
    duration = max(float(duration or 0), timed[-1][1] if timed else 0.0)
    if not shown:
        return {"words": [], "estimated": [], "text": ""}
    if not timed:
        # No timing at all: spread evenly (every word estimated).
        step = duration / len(shown) if duration else 0.0
        return {"words": [[round(i * step, 3), round((i + 1) * step, 3), t] for i, t in enumerate(shown)],
                "estimated": list(range(len(shown))), "text": " ".join(shown)}

    a = [_norm(w[2]) for w in timed]
    b = [_norm(t) for t in shown]
    out: list[list[Any]] = [[0.0, 0.0, t] for t in shown]
    estimated: list[int] = []
    ops = difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes()
    kept = sum(j2 - j1 for op, _i1, _i2, j1, j2 in ops if op == "equal")
    if kept < 0.3 * len(b):
        # A rewrite rather than an edit: nothing to anchor to, so the words share the speech evenly by length.
        _spread(out, 0, len(shown), timed[0][0], timed[-1][1], shown)
        ops, estimated = [], list(range(len(shown)))
    for op, i1, i2, j1, j2 in ops:
        if op == "equal":
            for k in range(j2 - j1):
                out[j1 + k][0], out[j1 + k][1] = timed[i1 + k][0], timed[i1 + k][1]
        elif op == "replace":
            _replace(out, timed, a, b, i1, i2, j1, j2, shown)
            estimated.extend(range(j1, j2))
        elif op == "insert":
            lo = timed[i1 - 1][1] if i1 > 0 else 0.0
            hi = timed[i1][0] if i1 < len(timed) else duration
            if hi - lo < 0.06 * (j2 - j1):
                # No room: the added words show with the word next to them.
                at = timed[i1][0] if i1 < len(timed) else timed[-1][1]
                lo = hi = at
            _spread(out, j1, j2, lo, hi, shown)
            estimated.extend(range(j1, j2))
        # "delete": the reviewer removed those words; nothing to place.
    # Monotonic and inside the clip.
    last = 0.0
    for w in out:
        w[0] = round(min(max(w[0], last), duration), 3)
        w[1] = round(min(max(w[1], w[0]), duration), 3)
        last = w[0]
    return {"words": out, "estimated": sorted(set(estimated)), "text": " ".join(shown)}


def _sim(x: str, y: str) -> float:
    if not x or not y:
        return 0.0
    if x == y:
        return 1.0
    if len(x) >= 2 and len(y) >= 2 and (x.startswith(y) or y.startswith(x) or x.endswith(y) or y.endswith(x)):
        return 0.75
    if (x[0] == y[0] and min(len(x), len(y)) == 1):  # "i" in "ill" / "im"
        return 0.55
    return difflib.SequenceMatcher(a=x, b=y, autojunk=False).ratio()


def _replace(out: list[list[Any]], timed: list[tuple[float, float, str]], a: list[str], b: list[str],
             i1: int, i2: int, j1: int, j2: int, shown: list[str]) -> None:
    """New words j1..j2 where the clip said i1..i2: anchor each new word to the most alike original word, in order
    (several new words may share one: "call back"), then spread the rest between their anchored neighbours."""
    n, m = i2 - i1, j2 - j1
    neg = -1e9
    # best[i][j]: best score using originals i.. and new words j..; a new word may match the same original as the
    # one before it (stay), or match nothing.
    best = [[0.0] * (m + 1) for _ in range(n + 1)]
    move = [[""] * (m + 1) for _ in range(n + 1)]
    for i in range(n, -1, -1):
        for j in range(m, -1, -1):
            if j == m:
                best[i][j], move[i][j] = 0.0, "end"
                continue
            options = [(best[i][j + 1], "skip_new")]
            if i < n:
                options.append((best[i + 1][j], "skip_old"))
                s = _sim(a[i1 + i], b[j1 + j])
                if s >= 0.5:
                    options.append((s + best[i][j + 1] + 0.001, "stay"))   # j matched, i may match again
            best[i][j], move[i][j] = max(options, key=lambda o: o[0]) if options else (neg, "")
    anchor: dict[int, int] = {}
    i = j = 0
    while j < m:
        step = move[i][j]
        if step == "skip_old":
            i += 1
        elif step == "stay":
            anchor[j1 + j] = i1 + i
            j += 1
        else:
            j += 1
    # Words anchored to the same original share its span, in order.
    groups: dict[int, list[int]] = {}
    for jj, ii in anchor.items():
        groups.setdefault(ii, []).append(jj)
    for ii, js in groups.items():
        _spread(out, js[0], js[-1] + 1, timed[ii][0], timed[ii][1], shown)
    # The rest: between the anchored neighbours (or the stretch's own bounds).
    j = j1
    while j < j2:
        if j in anchor:
            j += 1
            continue
        k = j
        while k < j2 and k not in anchor:
            k += 1
        lo = out[j - 1][1] if j > j1 else (timed[i1 - 1][1] if i1 > 0 else timed[i1][0])
        lo = max(lo, timed[i1][0]) if j == j1 else lo
        hi = out[k][0] if k < j2 else timed[i2 - 1][1]
        _spread(out, j, k, lo, max(lo, hi), shown)
        j = k


def _spread(out: list[list[Any]], j1: int, j2: int, start: float, end: float, shown: list[str]) -> None:
    weights = [max(1, len(_norm(shown[j]))) for j in range(j1, j2)]
    total = sum(weights)
    at = start
    for k, j in enumerate(range(j1, j2)):
        span = (end - start) * weights[k] / total if total else 0.0
        out[j][0], out[j][1] = at, at + span
        at += span


def ensure(clip: dict[str, Any]) -> bool:
    """Give a clip captions for its current text and word times: computed again when the text is edited or the words
    are measured again (a new cut). True if they changed."""
    cap = clip.get("captions") or {}
    source = [clip.get("text") or "", clip.get("words_v") or 0]
    if cap.get("source") == source and cap.get("words") is not None:
        return False
    offset = int(cap.get("offset_ms") or 0)
    clip["captions"] = {**align(source[0], clip.get("words") or [], clip.get("duration") or 0),
                        "offset_ms": offset, "source": source,
                        "timing": "measured" if clip.get("words_v") else "deepgram"}
    return True


def set_offset(clip: dict[str, Any], offset_ms: int) -> None:
    ensure(clip)
    clip["captions"]["offset_ms"] = max(-MAX_OFFSET_MS, min(MAX_OFFSET_MS, int(offset_ms)))


def published(clip: dict[str, Any]) -> list[list[Any]]:
    """The caption words as the site gets them: offset applied, inside the clip."""
    ensure(clip)
    cap = clip["captions"]
    shift = (cap.get("offset_ms") or 0) / 1000
    duration = float(clip.get("duration") or 0)
    return [[round(min(max(s + shift, 0.0), duration), 3), round(min(max(e + shift, 0.0), duration), 3), t]
            for s, e, t in cap["words"]]
