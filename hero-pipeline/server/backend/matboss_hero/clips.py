"""One statement of a call as a finished clip, cut the way the review editor cuts its clips:

1. the statement grows or shrinks to whole sentences (it starts where a sentence starts and ends where one ends),
   so a question keeps its lead-in and an answer its ending;
2. its words are measured on the audio (``backend.services.align``, the editor's wav2vec2 aligner), so every cut
   below lands beside a word, never inside one (Deepgram's own times were often 0.1-0.3 s off, which clipped
   first words);
3. the editor's cleanup with silences and fillers "aggressive" and the syllable layer on (``syllables``: the
   hedge-syllable hunter, i.e. hidden hesitations, hidden repeats, stutters and guarded restarts, found on the
   letters the model hears in this clip);
4. words the reviewer deleted from the caption are cut out of the audio too;
5. a little air is kept before the first word and after the last (the first sound of a statement is never lost);
6. 1.4x (FFmpeg's atempo, pitch kept), then the voice at +18 dB through the editor's -0.4 dBFS look-ahead limiter;
   the encoded file is checked for true peak and turned down just enough when AAC pushed a peak over -0.5 dBTP.

No voice filter: no EQ, no denoise, no isolation.
"""

from __future__ import annotations

import base64
import difflib
import re
import subprocess
from pathlib import Path
from typing import Any, Optional

import numpy as np

from .config import settings

HESITATIONS = {"um", "uh", "uhm", "umm", "uhh", "erm", "er", "hmm", "hm", "mm", "mhm", "ah", "eh"}
CLEANUP = {"silence": "aggressive", "fillers": "aggressive"}   # + "syllables" for the finished cut
OUT_RATE = 48000
FPS = 30
BANDS = 16
GAIN_DB = 18.0            # the voice level the editor uses (doc 32: "+18 dB")
LIMIT = 0.955             # -0.4 dBFS, the editor's look-ahead limiter (latency compensated: timing unchanged)
TRUE_PEAK_DB = -0.5       # the encoded file's true peak stays under this (AAC overshoots limited audio by ~3 dB)
ALIGN_DRIFT_MS = 500      # an aligned word further than this from Deepgram's time was not found: Deepgram's is kept
NEIGHBOUR_GAP_S = 2.0     # the words around a statement are aligned with it only across pauses shorter than this
LEAD_MS = 120             # air kept before the first word
TAIL_MS = 160             # ... and after the last
TURN_GAP_S = 1.0          # a pause this long before a word starts a new sentence (the other person spoke)
END_GAP_S = 2.5           # an ending is looked for across shorter pauses only (a longer one is a new turn)
CONTEXT_WORDS = 14
GOOD_SHORT_S = 2.5        # a statement shortened to fit is worth hearing from this length (at 1.4x)        # how far a statement may grow to reach the start or end of its sentence
RENDER_V = 2


class ClipError(RuntimeError):
    pass


def decode(path: Path, *, channel: Optional[int], start: float, duration: float, rate: int) -> np.ndarray:
    """Mono float32 of one channel (``channel=None``: the file is mono) from ``start`` for ``duration`` seconds."""
    cmd = ["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-ss", f"{max(0.0, start):.3f}",
           "-t", f"{duration:.3f}", "-i", str(path)]
    if channel is not None:
        cmd += ["-af", f"pan=mono|c0=c{int(channel)}"]
    cmd += ["-ac", "1", "-ar", str(rate), "-f", "f32le", "-"]
    result = subprocess.run(cmd, capture_output=True, timeout=300)
    if result.returncode != 0:
        raise ClipError("FFmpeg could not decode the call: " + result.stderr.decode("utf-8", "replace")[-300:])
    return np.frombuffer(result.stdout, dtype=np.float32).copy()


def probe(path: Path) -> tuple[float, int]:
    result = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                             "stream=channels:format=duration", "-of", "default=nw=1", str(path)],
                            capture_output=True, text=True, timeout=120)
    duration = re.search(r"duration=([\d.]+)", result.stdout)
    channels = re.search(r"channels=(\d+)", result.stdout)
    if not duration:
        # WebM from a browser often has no duration in its header: decode to count.
        count = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-i", str(path), "-ac", "1",
                                "-ar", "8000", "-f", "s16le", "-"], capture_output=True, timeout=600)
        seconds = len(count.stdout) / 2 / 8000
    else:
        seconds = float(duration.group(1))
    return seconds, int(channels.group(1)) if channels else 1


def peaks(x: np.ndarray, rate: int = OUT_RATE, fps: int = FPS, bands: int = BANDS) -> str:
    """Per-frame energy in ``bands`` log-spaced bands (90-3800 Hz, the phone band), 0-255, base64. The site draws
    the waves from this while it plays without sound; with sound on it uses the live analyser instead."""
    hop, win = rate // fps, 2048
    frames = max(1, int(np.ceil(len(x) / hop)))
    padded = np.pad(x.astype(np.float32), (win // 2, win // 2 + hop))
    window = np.hanning(win).astype(np.float32)
    freqs = np.fft.rfftfreq(win, 1 / rate)
    edges = np.geomspace(90, 3800, bands + 1)
    spans = []
    for b in range(bands):
        lo = int(np.searchsorted(freqs, edges[b]))
        spans.append((lo, max(int(np.searchsorted(freqs, edges[b + 1])), lo + 1)))
    out = np.zeros((frames, bands), dtype=np.float32)
    for f in range(frames):
        seg = padded[f * hop:f * hop + win]
        if len(seg) < win:
            seg = np.pad(seg, (0, win - len(seg)))
        mag = np.abs(np.fft.rfft(seg * window))
        for b, (lo, hi) in enumerate(spans):
            out[f, b] = mag[lo:hi].mean()
    db = 20 * np.log10(out + 1e-9)
    top = float(np.percentile(db, 99.5))
    scaled = np.clip((db - (top - 48)) / 48, 0, 1)
    return base64.b64encode((scaled * 255).astype(np.uint8).tobytes()).decode("ascii")


def true_peak(path: Path) -> Optional[float]:
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true",
                             "-f", "null", "-"], capture_output=True, text=True, timeout=120)
    found = re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", result.stderr)
    try:
        return float(found[-1]) if found else None
    except ValueError:
        return None


def _encode_safe(x: np.ndarray, dest: Path) -> float:
    """Encode, then turn the clip down by what AAC pushed over the true-peak limit, and encode again, until the file
    itself measures under it (at most 6 encodes; the lowest-peak one is kept). Returns the gain taken off the file
    that was kept, in dB (0 when the first encode was fine)."""
    taken, best = 0.0, None
    for _ in range(6):
        _encode(x, dest)
        peak = true_peak(dest)
        if peak is None or peak <= TRUE_PEAK_DB:
            return round(taken, 1)
        if best is None or peak < best[0]:
            best = (peak, taken, x)
        step = peak - TRUE_PEAK_DB + 0.3
        x = (x * np.float32(10 ** (-step / 20))).astype(np.float32)
        taken += step
    _encode(best[2], dest)
    return round(best[1], 1)


def _encode(x: np.ndarray, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.m4a")
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar",
                             str(OUT_RATE), "-ac", "1", "-i", "-", "-c:a", "aac", "-b:a", "72k",
                             "-movflags", "+faststart", str(tmp)],
                            input=np.ascontiguousarray(x, dtype=np.float32).tobytes(), capture_output=True,
                            timeout=300)
    if result.returncode != 0:
        raise ClipError("FFmpeg could not encode the clip: " + result.stderr.decode("utf-8", "replace")[-300:])
    tmp.replace(dest)


# --- which words: whole sentences, minus the reviewer's deletions ---------------------------------------------


def _ends(text: str) -> bool:
    return bool(re.search(r"[.?!…][\"'”)]*$", text or ""))


def _full_stop(text: str) -> bool:
    """A sentence that ends: ".", "?" or "!" (not a trailing-off "..." or "\u2026")."""
    t = re.sub(r"[\"'\u201d)]+$", "", text or "")
    if re.fullmatch(r"(?:[A-Za-z]\.){2,}|(?:Mr|Mrs|Ms|Dr|St|vs|etc)\.", t):     # "U.S.", "a.m.", "Dr."
        return False
    return bool(re.search(r"[.?!]$", t)) and not re.search(r"(\.\.|\u2026)$", t)


def _clause(text: str) -> bool:
    return bool(re.search(r"[,;:—-][\"'”)]*$", text or ""))


def _hesitation(text: str) -> bool:
    return re.sub(r"[^a-z]", "", (text or "").lower()) in HESITATIONS


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower())


def snap(words: list[dict[str, Any]], span: list[int]) -> tuple[int, int]:
    """The statement on whole sentences: back to the start of the sentence it begins in (or on to the next one),
    on to the end of the sentence it stops in (or back to the last one that ends). A start may follow a pause of a
    second or more (the other person spoke); an ending needs its full stop, question mark or exclamation mark: a
    trailing-off "who will..." is not an ending."""
    n = len(words)
    a, b = max(0, int(span[0])), min(n - 1, int(span[1]))

    def starts(k: int) -> bool:
        return k == 0 or _ends(words[k - 1]["text"]) or words[k]["start"] - words[k - 1]["end"] >= TURN_GAP_S

    def stops(k: int) -> bool:
        return _full_stop(words[k]["text"])

    if not starts(a):
        back = next((k for k in range(a - 1, max(-1, a - CONTEXT_WORDS - 1), -1) if starts(k)), None)
        if back is not None:
            a = back
        else:
            on = next((k for k in range(a + 1, b) if starts(k)), None)
            if on is not None and b - on >= 2:
                a = on
    if not stops(b):
        on = None
        for k in range(b + 1, min(n, b + CONTEXT_WORDS + 1)):
            if words[k]["start"] - words[k - 1]["end"] >= END_GAP_S:
                break
            if stops(k):
                on = k
                break
        if on is not None:
            b = on
        else:
            # Back to the last sentence that ends, only if that keeps at least half of the statement ("No. Thank
            # you. I don't think you're a fit for me" stays whole rather than shrink to "No. Thank you.").
            back = next((k for k in range(b - 1, a, -1) if stops(k)), None)
            if back is not None and back - a >= 2 and back - a + 1 >= (b - a + 1) / 2:
                b = back
    return a, b


def deletions(base: list[list[Any]], text: str) -> list[int]:
    """Which spoken words (``base``: [[k, word], ...]) the reviewer took out of the caption ``text``. Only words
    removed outright count: a respelled or replaced word ("I will" -> "I'll") keeps its sound."""
    from . import captions  # noqa: PLC0415

    a = [_norm(w) for _k, w in base]
    b = [_norm(w) for w in captions.tokens(text)]
    out: list[int] = []
    for op, i1, i2, _j1, _j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if op == "delete":
            out += [int(base[i][0]) for i in range(i1, i2)]
    return sorted(out)


def _drop_unheard(text: str, base: list[list[Any]], heard: set[int], deleted: set[int]) -> str:
    """The reviewer's caption without the words the cleanup took out of the audio (a repeat, a restart): every
    caption word that is one of the statement's words, which the finished clip no longer has, goes. Words the
    reviewer typed that were never said (no match) stay."""
    from . import captions  # noqa: PLC0415

    toks = captions.tokens(text)
    a = [_norm(w) for _k, w in base]
    b = [_norm(w) for w in toks]
    drop: set[int] = set()
    for blk in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_matching_blocks():
        for i in range(blk.size):
            k = int(base[blk.a + i][0])
            if k not in heard and k not in deleted:
                drop.add(blk.b + i)
    if not drop:
        return text
    kept = [t for j, t in enumerate(toks) if j not in drop]
    out = " ".join(kept).strip()
    if out and toks and toks[0][:1].isupper() and 0 in drop:
        out = out[0].upper() + out[1:]
    return out or text


def _subtract(keep: list[tuple[float, float]], cuts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for x, y in keep:
        pieces = [(x, y)]
        for a, b in sorted(cuts):
            nxt = []
            for p, q in pieces:
                if b <= p or a >= q:
                    nxt.append((p, q))
                    continue
                if a > p:
                    nxt.append((p, a))
                if b < q:
                    nxt.append((b, q))
            pieces = nxt
        out += pieces
    return [(a, b) for a, b in out if b - a >= 1]


# --- measuring and cutting ------------------------------------------------------------------------------------


class _Window:
    """The statement's neighbourhood: its channel's audio, and every word in it measured on that audio."""

    def __init__(self, source: Path, pan: Optional[int], words: list[dict[str, Any]], lo: int, hi: int) -> None:
        from backend.services import align  # noqa: PLC0415

        self.words, self.lo, self.hi = words, lo, hi
        self.fallback = 0
        self.origin_ms = max(0, int(words[lo]["start"] * 1000) - align.MARGIN_MS)
        until_ms = int(words[hi]["end"] * 1000) + align.MARGIN_MS
        self.audio = decode(source, channel=pan, start=self.origin_ms / 1000,
                            duration=(until_ms - self.origin_ms) / 1000, rate=16000)
        chunk = [{"text": words[k]["text"], "start_ms": int(round(words[k]["start"] * 1000)),
                  "end_ms": int(round(words[k]["end"] * 1000))} for k in range(lo, hi + 1)]
        placed = align.align_words(chunk, self.audio, self.origin_ms)
        filled = align._fill(chunk, placed, align.voiced_share(self.audio, self.origin_ms))
        # A word the aligner put far from where Deepgram heard it start, or stretched over a long stretch of the window,
        # was not found (another voice, noise): it keeps Deepgram's time, fitted between its neighbours. (Only the
        # start counts: Deepgram stretches the last word of a turn into the silence after it.)
        times = []
        for c, v in zip(chunk, filled):
            s_, e_ = int(v[0]), int(v[1])
            heard = c["end_ms"] - c["start_ms"]
            if abs(s_ - c["start_ms"]) > ALIGN_DRIFT_MS or e_ - s_ > max(3 * heard, heard + 1500):
                s_, e_ = c["start_ms"], c["end_ms"]
                self.fallback += 1
            times.append([s_, e_])
        # A word's time covers its sound only: 200 ms or more of silence at its start or end is not the word (else
        # the cleanup shortens that pause and the caption loses a word the audio still has).
        q = _Quiet(self.audio)
        for w in times:
            a_, b_ = w[0] - self.origin_ms, w[1] - self.origin_ms
            x = b_ - 10
            while x > a_ + 40 and q.silent(x):
                x -= 10
            if b_ - x >= 200:
                w[1] = self.origin_ms + int(x) + 20
            x = a_ + 10
            while x < (w[1] - self.origin_ms) - 40 and q.silent(x):
                x += 10
            if x - a_ >= 200:
                w[0] = self.origin_ms + int(x) - 20
        for i in range(1, len(times)):
            if times[i][0] < times[i - 1][1]:
                times[i][0] = times[i - 1][1]
            if times[i][1] <= times[i][0]:
                times[i][1] = times[i][0] + 20
        self.ms = {lo + i: (int(v[0]), int(v[1])) for i, v in enumerate(times)}
        scores = [p[2] for p in placed if p is not None]
        self.median_score = float(np.median(scores)) if scores else None

    def slice16(self, start_ms: int, end_ms: int) -> np.ndarray:
        a = max(0, (start_ms - self.origin_ms) * 16)
        return self.audio[a:a + (end_ms - start_ms) * 16]


def _bounds(win: _Window, first: int, last: int) -> tuple[int, int]:
    """The clip's source window: some air around the statement, never into the words next to it."""
    s, _ = win.ms[first]
    _, e = win.ms[last]
    before = win.ms[first - 1][1] + 30 if first - 1 >= win.lo else 0
    after = win.ms[last + 1][0] - 30 if last + 1 <= win.hi else e + 400
    # A glued-on word before: the window still opens 15 ms before the first word (its onset is never outside it).
    return max(0, min(s - 15, max(s - 250, before))), max(e + 20, min(e + 250, after))


class _Quiet:
    """Loudness of the statement's window, 20 ms frames every 10 ms, against the cleanup's own silence threshold
    (its noise floor + 12 dB, within 45 dB of the loud speech)."""

    HOP = 10

    def __init__(self, audio16: np.ndarray) -> None:
        from backend.services import cleanup  # noqa: PLC0415

        _, info = cleanup.voiced_mask(cleanup.frame_energy_db(audio16))
        self.threshold = float(info["threshold_db"])
        n, hop = 320, 160                                   # 20 ms frames, 10 ms apart, at 16 kHz
        count = max(0, (len(audio16) - n) // hop + 1)
        if count:
            idx = np.arange(n)[None, :] + hop * np.arange(count)[:, None]
            x = audio16[idx].astype(np.float64)
            self.db = 20 * np.log10(np.sqrt((x * x).mean(axis=1)) + 1e-9)
        else:
            self.db = np.full(1, -120.0)

    def at(self, ms: float) -> float:
        """The level of the 20 ms around ``ms``."""
        k = int(round((ms - 10) / self.HOP))
        return float(self.db[min(max(k, 0), len(self.db) - 1)])

    def silent(self, ms: float) -> bool:
        return self.at(ms) <= self.threshold

    def all(self, a: float, b: float) -> bool:
        return all(self.silent(t) for t in np.arange(a + 5, b, self.HOP))


DIP_DB = 6.0        # a sound separate from the word: at least this much louder than the dip between them
RISE_DB = 3.0       # and the word at least this much louder than the dip
FOLLOW_MS = 300     # a sound running into the first word (or out of the last) is followed this far to its silence


def _side(q: _Quiet, edge: float, sign: int, air: float, bound: float) -> tuple[float, Optional[float]]:
    """One edge of the clip: ``edge`` is the first word's start (``sign`` -1) or the last word's end (+1); ``bound``
    the word next to it (never crossed, unless glued on: then the first word's own sound wins, 15 ms from it).

    Returns where to cut, and where the word's sound really starts (or ends) when that is not where the aligner put
    it. Sound touching the word: if a dip in loudness separates it from the word (an "uh" nobody transcribed, a
    breath, the last of an aside), the cut goes in the dip; if it just runs into the word, it is the word (the
    aligner can be late by 100 ms and more) and is kept to the silence before it, up to FOLLOW_MS. Then up to
    ``air`` ms of that silence."""
    step = float(q.HOP)
    guard = edge + sign * 15
    bound = min(bound, guard) if sign < 0 else max(bound, guard)
    far = edge + sign * (FOLLOW_MS + air)
    far = max(far, bound) if sign < 0 else min(far, bound)
    grid = [edge + sign * step * i for i in range(int(abs(far - edge) // step) + 1)]

    def clamp(cut: float) -> float:
        return max(bound, min(cut, guard)) if sign < 0 else min(bound, max(cut, guard))

    sil = next((i for i, x in enumerate(grid) if q.silent(x)), None)
    sound = grid[:sil] if sil is not None else grid
    if len(sound) >= 3:
        levels = [q.at(x) for x in sound]
        j = int(np.argmin(levels))
        outer = max(levels[j:])
        inner = max([q.at(edge - sign * d) for d in (20, 40, 60, 80)] + levels[:j])
        if j < len(sound) - 1 and outer - levels[j] >= DIP_DB and inner - levels[j] >= RISE_DB:
            return clamp(float(sound[j])), None
    if sil is None:
        return clamp(edge + sign * air), None
    sound_edge = float(grid[sil]) - sign * step / 2            # where the sound touching the word begins (or ends)
    k = sil
    while k + 1 < len(grid) and abs(grid[k + 1] - sound_edge) <= air and q.silent(grid[k + 1]):
        k += 1
    moved = sound_edge if abs(sound_edge - edge) > 20 else None
    return clamp(float(grid[k])), moved


def _edges(audio16: np.ndarray, first: dict[str, Any], last: dict[str, Any], before: Optional[dict[str, Any]],
           after: Optional[dict[str, Any]], duration: float) -> tuple[float, float, Optional[float]]:
    """Where the clip starts and ends (air is silence only, see ``_side``), and where the first word's sound really
    starts when the aligner put it later."""
    q = _Quiet(audio16)
    lead, onset = _side(q, first["start"], -1, LEAD_MS, (before["end"] + 20) if before else 0.0)
    tail, _ = _side(q, last["end"], +1, TAIL_MS, (after["start"] - 20) if after else duration)
    if onset is not None and onset > first["start"]:
        onset = None
    return max(0.0, lead), min(duration, tail), onset


def _plan(win: _Window, first: int, last: int, deleted: set[int], *, syllables: bool) -> dict[str, Any]:
    from backend.services import align, cleanup  # noqa: PLC0415

    start_ms, end_ms = _bounds(win, first, last)
    words_ms = [{"i": k, "text": win.words[k]["text"], "start_ms": win.ms[k][0], "end_ms": win.ms[k][1]}
                for k in range(first, last + 1)]
    audio16 = win.slice16(start_ms, end_ms)
    analysis = cleanup.analyze(words_ms, audio16, start_ms, end_ms, language="en", word_silences=True)
    analysis["timing"] = "aligned"       # measured above, so the cleanup may cut fillers on these times
    if syllables:
        from backend.services import heard as heard_mod  # noqa: PLC0415
        from backend.services import syllables as syl  # noqa: PLC0415

        _, _, vocab = align._model()
        heard = heard_mod.Heard.from_logp(align.emissions(audio16), 0, dict(vocab))
        analysis["syllables"] = syl.layer(analysis, audio16, heard)
    edit = cleanup.plan(analysis, {**CLEANUP, "syllables": bool(syllables)})
    duration = float(analysis["duration_ms"])
    keep = [(float(a), float(b)) for a, b in edit["keep"]] or [(0.0, duration)]

    # Words in clip ms, in order; the reviewer's deletions become cuts from the word before to the word after.
    ws = sorted(({"k": w["i"], "text": w["text"], "start": float(w["start_ms"] - start_ms),
                  "end": float(w["end_ms"] - start_ms)} for w in words_ms), key=lambda w: w["start"])
    pad = float(cleanup.WORD_PAD_MS)
    cuts, i = [], 0
    while i < len(ws):
        if ws[i]["k"] not in deleted:
            i += 1
            continue
        j = i
        while j + 1 < len(ws) and (ws[j + 1]["k"] in deleted or _hesitation(ws[j + 1]["text"])):
            j += 1
        a = ws[i - 1]["end"] + pad if i > 0 else 0.0
        b = ws[j + 1]["start"] - pad if j + 1 < len(ws) else duration
        if b > a:
            cuts.append((a, b))
        i = j + 1
    keep = _subtract(keep, cuts)
    spoken = [w for w in ws if w["k"] not in deleted and not _hesitation(w["text"])]
    if not spoken or not keep:
        raise ClipError("nothing would be left of the statement")

    # Air at the edges: the first sound of the statement is never shaved, nor the last one. Measured from the first
    # and last words the cleanup kept (an aside such as "I mean," cut at the start stays cut).
    def kept(w: dict[str, Any]) -> bool:
        span_ = max(1.0, w["end"] - w["start"])
        return sum(max(0.0, min(w["end"], y) - max(w["start"], x)) for x, y in keep) / span_ >= 0.5

    survivors = [w for w in spoken if kept(w)]
    if not survivors:
        raise ClipError("nothing would be left of the statement")
    first_w, last_w = survivors[0], survivors[-1]
    before = [w for w in ws if w["end"] <= first_w["start"]]
    after = [w for w in ws if w["start"] >= last_w["end"]]
    lead, tail, onset = _edges(audio16, first_w, last_w, before[-1] if before else None,
                               after[0] if after else None, duration)
    if onset is not None:
        # The aligner put the first word late: it starts where its sound does, and so does its caption.
        first_w["start"] = onset
        for w in words_ms:
            if w["i"] == first_w["k"]:
                w["start_ms"] = int(round(start_ms + onset))
    keep = [(max(a, lead), min(b, tail)) for a, b in keep if b > lead and a < tail]
    keep = [(a, b) for a, b in keep if b - a >= 1]

    # The cleanup keeps at most 100 ms of silence at an edge, and may have taken a late-aligned onset for a sound
    # without a word: its edge moves out to ours over pauses and wordless sound. Never over a filler or a hesitation
    # it recognised. In any case never closer than 15 ms to the word's own first or last sound.
    def blocked(a: float, b: float) -> bool:
        return any(r.get("start") is not None and float(r["start"]) < b and float(r["end"]) > a
                   and not str(r.get("why", "")).startswith(("pause", "sound without a word"))
                   for r in (edit.get("removed") or []))

    if keep and lead < keep[0][0] < first_w["end"]:
        if not blocked(lead, keep[0][0]):
            keep[0] = (lead, keep[0][1])
        elif keep[0][0] > first_w["start"] - 15:
            keep[0] = (max(lead, first_w["start"] - 15), keep[0][1])
    if keep and last_w["start"] < keep[-1][1] < tail:
        if not blocked(keep[-1][1], tail):
            keep[-1] = (keep[-1][0], tail)
        elif keep[-1][1] < last_w["end"] + 15:
            keep[-1] = (keep[-1][0], min(tail, last_w["end"] + 15))
    removed = edit.get("removed") or []
    return {"start_ms": start_ms, "end_ms": end_ms, "keep": keep, "words_ms": words_ms, "removed": removed,
            "seconds": sum(b - a for a, b in keep) / 1000 / settings().speed}


def render(source: Path, *, audio_channels: int, words: list[dict[str, Any]], channel: int, span: list[int],
           role: str, dest: Path, deleted: Any = (), text: Optional[str] = None,
           whole_sentences: bool = True, min_s: Optional[float] = None) -> dict[str, Any]:
    """Cut one statement (``words[span[0]..span[1]]``, Deepgram's words of ``channel``) into ``dest`` (.m4a).

    ``deleted``: word indices the reviewer removed from the caption (cut from the audio too). ``text``: the
    reviewer's caption, kept as it is; without it the caption is the words that remain. ``whole_sentences``: grow
    or shrink the span to whole sentences (off for a statement the reviewer already trimmed by hand). A statement
    too long is shortened by whole sentences: a question loses its first ones (its ending is the question), an
    answer its last ones."""
    from backend.services import audio_fx, cleanup  # noqa: PLC0415

    s = settings()
    deleted = {int(k) for k in deleted or ()}
    first, last = snap(words, span) if whole_sentences else (int(span[0]), int(span[1]))
    pan = channel if audio_channels > 1 else None
    # Two words of context each side, only across short pauses: a word 20 s away makes the aligner search 20 s.
    lo, hi = first, last
    while lo > 0 and first - lo < 2 and words[lo]["start"] - words[lo - 1]["end"] < NEIGHBOUR_GAP_S:
        lo -= 1
    while hi < len(words) - 1 and hi - last < 2 and words[hi + 1]["start"] - words[hi]["end"] < NEIGHBOUR_GAP_S:
        hi += 1
    win = _Window(source, pan, words, lo, hi)

    limit = s.max_statement_s
    seconds: dict[tuple[int, int], float] = {}

    def length(a: int, b: int) -> float:
        if (a, b) not in seconds:
            seconds[(a, b)] = _plan(win, a, b, deleted, syllables=False)["seconds"]
        return seconds[(a, b)]

    if length(first, last) > limit:
        # Shorter by whole sentences, else the moment as it was picked, else by clauses, then by words: the longest
        # that fits in each, taken as soon as it is worth hearing (GOOD_SHORT_S); otherwise the longest of all.
        # A question loses its first words (its ending is the question), an answer its last ones.
        lo, hi = int(span[0]), int(span[1])
        if role == "question":
            cut = lambda k: (k, last)                                                          # noqa: E731
            candidates = list(range(first + 1, last + 1))            # new first word, longest first
            tiers = [lambda k: _ends(words[k - 1]["text"]), None,
                     lambda k: _clause(words[k - 1]["text"]), lambda k: True]
        else:
            cut = lambda k: (first, k)                                                         # noqa: E731
            candidates = list(range(last - 1, first - 1, -1))        # new last word, longest first
            tiers = [lambda k: _full_stop(words[k]["text"]), None,
                     lambda k: _clause(words[k]["text"]), lambda k: True]
        found, best = None, None
        for test in tiers:
            if test is None:
                options = [(lo, hi)] if win.lo <= lo <= hi <= win.hi else []
            else:
                options = [cut(k) for k in candidates if test(k)]
            fit = next((o for o in options if o[1] >= o[0] and length(*o) <= limit), None)
            if fit is None:
                continue
            if best is None or length(*fit) > length(*best):
                best = fit
            if length(*fit) >= GOOD_SHORT_S:
                found = fit
                break
        found = found or best
        if not found:
            raise ClipError("could not shorten the statement to the limit")
        first, last = found
    final = _plan(win, first, last, deleted, syllables=True)

    start_ms, end_ms = final["start_ms"], final["end_ms"]
    edl = cleanup.Edl.of(final["keep"], end_ms - start_ms, s.speed)
    mapped = cleanup.map_words(final["words_ms"], edl, start_ms)
    audio = decode(source, channel=pan, start=start_ms / 1000, duration=(end_ms - start_ms) / 1000, rate=OUT_RATE)
    cut = np.asarray(cleanup.cut_audio(audio, edl, OUT_RATE), dtype=np.float32)
    raw_peak = float(np.max(np.abs(cut))) if len(cut) else 0.0
    out = np.asarray(audio_fx.run_filter(cut, OUT_RATE,
                                         f"volume={GAIN_DB:g}dB,alimiter=limit={LIMIT}:level=false:latency=true"),
                     dtype=np.float32)
    duration = len(out) / OUT_RATE
    if duration < (s.min_statement_s if min_s is None else min_s):
        raise ClipError(f"the statement is only {duration:.1f} s after the cuts")
    if duration > s.max_statement_s + 0.3:
        raise ClipError(f"the statement is still {duration:.1f} s after the cuts")
    trimmed_db = _encode_safe(out, dest)

    timeline = [{"k": w["i"], "text": w["text"], "start": (w["start_ms"] - start_ms) / 1000,
                 "end": (w["end_ms"] - start_ms) / 1000} for w in mapped]
    shown = [w for w in timeline if not _hesitation(w["text"])]
    if text is not None:
        text = _drop_unheard(text, [[k, words[k]["text"]] for k in range(first, last + 1)
                                    if not _hesitation(words[k]["text"])], {w["k"] for w in shown}, deleted)
    if text is None:
        text = " ".join(w["text"] for w in shown).strip()
        if text:
            text = text[0].upper() + text[1:]
        if text and not _ends(text):
            text = re.sub(r"[,;:]$", "", text) + "…"
    return {
        "duration": round(duration, 3),
        "text": text,
        "words": [[round(w["start"], 3), round(w["end"], 3), w["text"], w["k"]] for w in shown],
        "spoken": [[k, words[k]["text"]] for k in range(first, last + 1) if not _hesitation(words[k]["text"])],
        "span_used": [first, last],
        "deleted": sorted(k for k in deleted if first <= k <= last),
        "peaks": peaks(out),
        "fps": FPS,
        "bands": BANDS,
        "removed": len(final["removed"]),
        "removed_why": [str(r.get("why", ""))[:60] for r in final["removed"]][:40],
        "source_span": [round(start_ms / 1000, 3), round(end_ms / 1000, 3)],
        "render_v": RENDER_V,
        "words_v": RENDER_V,
        "gain_db": GAIN_DB,
        "true_peak_trim_db": trimmed_db,
        "limited_db": round(max(0.0, 20 * float(np.log10(max(raw_peak * 10 ** (GAIN_DB / 20), 1e-9) / LIMIT))), 1),
        "align_score": None if win.median_score is None else round(win.median_score, 3),
        "align_fallback": win.fallback,
    }
