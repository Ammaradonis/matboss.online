"""Deepgram (pre-recorded, nova-3): words with times for each channel of a call.

One request per call with ``multichannel=true``: the dialer records the two legs on two channels, so each channel
is one speaker and no diarization model is needed. ``filler_words=true`` keeps "uh"/"um" as words, which the speech
cleanup needs in order to cut them. The raw reply is cached per call so a re-run never pays twice.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import httpx

from .config import settings

LISTEN = "https://api.deepgram.com/v1/listen"


class DeepgramError(RuntimeError):
    pass


def transcribe(audio: Path, cache: Path, *, channels: int) -> list[list[dict[str, Any]]]:
    """Words per channel: ``[[{start, end, word, text, conf}, ...], ...]`` (seconds, call clock)."""
    if cache.is_file():
        payload = json.loads(cache.read_text(encoding="utf-8"))
    else:
        s = settings()
        if not s.deepgram_key:
            raise DeepgramError("DEEPGRAM_API_KEY is missing in /etc/rumble-intelligence/matboss.env")
        params = {
            "model": s.deepgram_model,
            "language": "en-US",
            "punctuate": "true",
            "smart_format": "true",
            "filler_words": "true",
            "multichannel": "true" if channels > 1 else "false",
            "diarize": "false" if channels > 1 else "true",
        }
        content_type = {".mp3": "audio/mpeg", ".webm": "audio/webm", ".wav": "audio/wav", ".m4a": "audio/mp4",
                        ".ogg": "audio/ogg", ".opus": "audio/ogg"}.get(audio.suffix.lower(), "application/octet-stream")
        with audio.open("rb") as fh:
            resp = httpx.post(LISTEN, params=params, content=fh.read(), timeout=600,
                              headers={"Authorization": f"Token {s.deepgram_key}", "Content-Type": content_type})
        if resp.status_code != 200:
            raise DeepgramError(f"Deepgram refused the request ({resp.status_code}): {resp.text[:300]}")
        payload = resp.json()
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(payload), encoding="utf-8")

    tracks: list[list[dict[str, Any]]] = []
    for ch in (payload.get("results") or {}).get("channels") or []:
        alt = (ch.get("alternatives") or [{}])[0]
        words = []
        for w in alt.get("words") or []:
            raw = str(w.get("word") or "")
            shown = str(w.get("punctuated_word") or raw)
            words.append({"start": float(w.get("start") or 0), "end": float(w.get("end") or 0), "word": raw.lower(),
                          "text": shown, "conf": float(w.get("confidence") or 0),
                          "speaker": w.get("speaker")})
        tracks.append(words)
    if channels == 1 and tracks and any(w.get("speaker") is not None for w in tracks[0]):
        # Mono call: split Deepgram's diarized speakers into pseudo-channels so the rest is the same.
        by_speaker: dict[int, list[dict[str, Any]]] = {}
        for w in tracks[0]:
            by_speaker.setdefault(int(w.get("speaker") or 0), []).append(w)
        tracks = [by_speaker[k] for k in sorted(by_speaker)]
    return tracks


def utterances(words: list[dict[str, Any]], *, gap: float = 0.9) -> list[dict[str, Any]]:
    """A channel's words grouped into utterances: a new one after a pause longer than ``gap`` seconds or after a
    sentence ends with a pause of at least half of that."""
    out: list[dict[str, Any]] = []
    for idx, w in enumerate(words):
        last = out[-1] if out else None
        prev = words[idx - 1] if idx else None
        new = (last is None or w["start"] - prev["end"] > gap
               or (re.search(r"[.?!]$", prev["text"]) and w["start"] - prev["end"] > gap / 2))
        if new:
            out.append({"start": w["start"], "end": w["end"], "words": [idx]})
        else:
            last["end"] = w["end"]
            last["words"].append(idx)
    for u in out:
        u["text"] = " ".join(words[i]["text"] for i in u["words"])
    return out
