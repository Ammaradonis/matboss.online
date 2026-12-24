# Vendored from tate-voice-assistant/cold_calls/speakers.py (2026-12-15): which channel of a cold call is the
# seller. Kept identical apart from the Utterance import, so a fix there can be copied here unchanged.
# ruff: noqa
"""Which voice is Ammar, decided by what was said rather than by which channel it is on.

The recordings mostly answer this for free. The dialer records the two legs on two channels, so a
stereo call is already diarized perfectly and pyannote never runs. What the channels do *not* say is
which one is him -- and getting that backwards would produce a debrief that coaches the school owner
and praises the seller, which is worse than no debrief at all.

Two things are known about his calls and both are used here:

  1. **He talks first.** It is his dial; the other side picks up to "hello".
  2. **His first move is a question.** The opener is a question about their missed calls, and the
     transcript of that opener is full of the words a seller says and a school owner does not
     ("cold call", "martial arts", "how many calls", "voicemail").

So the decision is a score, not a lookup: who spoke first, who asked the first question, and which
side sounds like the seller. The channel order is a weak prior (channel 0 is his leg in every
recording checked) and never a verdict on its own; the reason is written into the transcript's JSON
so a wrong call can be seen and fixed instead of silently coaching the wrong person.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass
class Utterance:
    """The one type this module needs from the laptop pipeline's engines.py (copied, not imported)."""

    start: float
    end: float
    text: str
    speaker: str | None = None

    @property
    def seconds(self) -> float:
        return max(0.0, self.end - self.start)

#: Said by the seller, essentially never by the school. Weighted, because the opener's first four
#: words settle the question and "your school" does not: it appears in a school's own voicemail
#: greeting too.
SELLER_MARKERS: dict[str, int] = {
    "this is a cold call": 6, "a cold call, by the way": 6, "cold call": 4,
    "i called because": 4, "i'm calling because": 4, "i am calling because": 4,
    "i called you because": 4, "reason for my call": 3,
    "i'll be up front": 3, "ill be up front": 3, "be upfront": 3, "i'll be upfront": 3,
    "i work with martial arts schools": 5, "i help martial arts schools": 4,
    "i only work with martial arts": 4, "lead conversion": 3, "enrollment partner": 3,
    "how many calls do you": 4, "how many calls a week": 4, "how many calls": 3,
    "missed calls": 3, "missed call": 3, "voice mail": 2, "voicemail": 2,
    "give me a callback at": 4, "call me back at": 3, "worth five minutes": 3,
    "eighteen seconds": 4, "18 seconds": 4, "quick question": 2,
    "i noticed something": 3, "noticed something about your school": 4,
    "have you got": 2, "i wanted to share": 2, "heads up": 2,
    "ai phone agent": 4, "phone agent": 3, "front desk": 2, "trial class": 2, "trial classes": 2,
}

#: Said by the school's side: its voicemail, its receptionist, or the owner answering. These are
#: what stops a school's own greeting being mistaken for the seller -- which happened, because a
#: voicemail greeting says "martial arts" and "leave a message" and nothing else.
SCHOOL_MARKERS: dict[str, int] = {
    "leave a message": 5, "leave your name": 5, "leave a detailed message": 5,
    "after the tone": 5, "after the beep": 5, "please leave": 4,
    "you've reached": 5, "you have reached": 5, "youve reached": 5,
    "is not available": 5, "not available right now": 5, "person you are trying to reach": 5,
    "please state your name": 5, "state your name and": 4, "record your name": 5,
    "thank you for calling": 5, "thanks for calling": 4, "welcome to": 3,
    "google voice": 5, "press one": 4, "press 1": 4, "the person you dialed": 4,
    "how can i help you": 4, "how may i help you": 4, "may i help you": 4,
    "who's this": 3, "who is this": 3, "who am i speaking": 4,
    "not interested": 3, "take me off": 4, "stop calling": 4, "don't call": 3,
    "this is he": 3, "this is she": 3, "speaking": 1,
}

QUESTION_WORDS = ("?", "how many", "how much", "how long", "what do you", "what's your",
                  "do you ", "did you ", "have you ", "are you ", "is it ", "can i ", "would you ")

#: Only ever an answer to the phone ringing. "Hello?" contains a question mark and is not a
#: question, which matters because whoever answers the phone speaks first on every single call.
GREETINGS = {"hello", "hello?", "hi", "hey", "yes", "yeah", "yep", "no", "nope", "okay", "ok",
             "thanks", "thank you", "speaking", "morning", "good morning", "good afternoon",
             "sure", "right", "alright", "correct", "one moment", "hold on", "pardon"}

#: Some recordings are not Ammar's own calls at all: an AI voice agent is on the seller's side,
#: either dialing out (a test, or a live agent call) or answering a school's line. The debrief has to
#: know, because "you talked 84% of the call" is a fair note about a man and a nonsense note about a
#: script.
#:
#: Only the phrases a support agent says and a salesman does not. Two candidates were removed after
#: reading the transcripts they fired on: "I usually don't introduce myself first thing of the call"
#: and "the enrollment and communications partner for Martial Arts Academies" -- both turned out to
#: be Ammar himself on a real call, working from a script and using a name that is not his own. A
#: detector that calls a man a robot produces a debrief nobody can act on, so the bar is high: an
#: agent has to sound like it is *helping* rather than selling.
AGENT_MARKERS: dict[str, int] = {
    "i hear your frustration": 5, "anything else i can help you with": 5,
    "is there anything else i can help": 5, "how can i help you today": 4,
    "i don't have that information": 4, "i do not have that information": 4,
    "a team member will": 4, "i'll make sure a team member": 4, "i'll have a team member": 4,
    "that's definitely not my intention": 4, "not my intention": 2,
    "i'm here to help": 3, "im here to help": 3, "i'm here to listen": 3,
    "our system is set up": 3, "this is an automated": 5, "an automated assistant": 5,
    "we hate automation": 3, "we ask that new customers": 4,
    "send a quick text to this number": 4, "a coach will call or text back": 4,
    "thanks for asking": 2, "pass along": 2, "is there anything else you'd like": 4,
    "help with your": 2, "i can help with that": 3,
}

_STRIP = re.compile(r"[^a-z0-9?' ]+")

#: The seller track when the only voice on the call turned out to be the school's own greeting.
NOBODY = "(nobody)"


@dataclass
class Decision:
    """Who is who, and why -- the `why` is written into the transcript, not thrown away."""

    seller: str
    buyer: str | None
    why: list[str] = field(default_factory=list)
    confidence: str = "guess"          # certain | likely | guess
    monologue: bool = False            # only one side ever spoke (voicemail, no answer)

    @property
    def certain(self) -> bool:
        return self.confidence == "certain"


def _norm(text: str) -> str:
    return _STRIP.sub(" ", text.lower()).strip()


def _first_start(utterances: list[Utterance]) -> float:
    return min((u.start for u in utterances), default=float("inf"))


def _early_text(utterances: list[Utterance], within: float) -> str:
    return " ".join(u.text for u in utterances if u.start <= within)


def _score(text: str, markers: dict[str, int]) -> tuple[int, list[str]]:
    """Weighted hits: `{"cold call": 4}` is worth four points once, however often it is said."""
    hits = [phrase for phrase in markers if phrase in text]
    return sum(markers[phrase] for phrase in hits), hits


def _asks_question(utterances: list[Utterance], within: float) -> str | None:
    """The first real question asked inside `within` seconds, or None.

    "Hello?" and "Who is this?" are not it: the seller's opener is a question *about the school*
    ("how many calls a week hit voicemail"), and the person answering the phone says hello in every
    recording. So a question has to be more than a greeting's worth of words. The line is returned
    rather than counted, because it is the best evidence in the transcript for who is who.
    """
    for utterance in sorted(utterances, key=lambda u: u.start):
        if utterance.start > within:
            break
        text = utterance.text.strip()
        words = _norm(text).split()
        if len(words) < 3 or _norm(text) in GREETINGS:
            continue
        if any(word in text.lower() for word in QUESTION_WORDS):
            return text
    return None


def choose_seller(tracks: dict[str, list[Utterance]], *, within: float = 30.0,
                  prefer: str | None = None) -> Decision:
    """Decide which track is the seller.

    `tracks` maps a track label (a channel index as a string, or an engine speaker label) to its
    utterances. `prefer` is the weak prior: the label to break a tie with, normally "0" for the
    channel the dialer records his own leg on.
    """
    spoken = {label: [u for u in rows if u.text.strip()] for label, rows in tracks.items()}
    spoken = {label: rows for label, rows in spoken.items() if rows}
    if not spoken:
        raise ValueError("no speech in any track")
    if len(spoken) == 1:
        # One voice only. Which voice decides everything: his own message left on a school's
        # voicemail is a call with no buyer in it, and a school's greeting left on *his* line is a
        # call with no seller in it -- and calling the second one "Ammar" would have him debriefed
        # for a voicemail greeting a school recorded.
        only = next(iter(spoken))
        text = _norm(" ".join(u.text for u in spoken[only]))
        seller_points, seller_hits = _score(text, SELLER_MARKERS)
        school_points, school_hits = _score(text, SCHOOL_MARKERS)
        if school_points > seller_points:
            return Decision(seller=NOBODY, buyer=only, confidence="likely", monologue=True,
                            why=[f"only track {only} contains speech and it is the school's own "
                                 f"greeting or receptionist ({', '.join(school_hits[:3])}); nobody "
                                 f"from this side spoke"])
        return Decision(seller=only, buyer=None, confidence="certain", monologue=True,
                        why=[f"only track {only} contains speech (his message; the school's side "
                             f"was a voicemail machine or nobody answered)"])

    order = sorted(spoken, key=lambda label: _first_start(spoken[label]))
    first = order[0]
    scores: dict[str, int] = {label: 0 for label in spoken}
    reasons: dict[str, list[str]] = {label: [] for label in spoken}
    seller_hits: dict[str, list[str]] = {label: [] for label in spoken}

    # Weak on purpose. Whoever answers the phone speaks first on every call, so this is worth a
    # point and not a verdict -- the opener's words are what identify the seller.
    scores[first] += 1
    reasons[first].append("spoke first")

    questions = {label: _asks_question(rows, within) for label, rows in spoken.items()}
    for label, question in questions.items():
        if question:
            scores[label] += 2
            reasons[label].append(f"asked a question in the first {within:.0f}s: \"{question[:70]}\"")

    for label in spoken:
        # The first two minutes, where the opener and the school's greeting both live. Longer than
        # that and a chatty school owner starts sounding like a seller to a keyword list.
        text = _norm(_early_text(spoken[label], within * 4))
        points, hits = _score(text, SELLER_MARKERS)
        school_points, school_hits = _score(text, SCHOOL_MARKERS)
        scores[label] += points - school_points
        seller_hits[label] = hits
        if hits:
            reasons[label].append(f"seller words (+{points}): " + ", ".join(hits[:4]))
        if school_hits:
            reasons[label].append(f"school/voicemail words (-{school_points}): " + ", ".join(school_hits[:4]))

    def rank(label: str) -> tuple:
        """Highest wins; the chain is what a tie means. Words first, then who asked something
        real, then the channel the dialer records his leg on, then who spoke first."""
        return (scores[label], len(seller_hits[label]), 1 if questions[label] else 0,
                1 if prefer and label == prefer else 0, 1 if label == first else 0)

    seller = max(order, key=rank)
    best = scores[seller]
    if len([label for label in order if rank(label) == rank(seller)]) > 1 and prefer:
        seller = prefer
        reasons[seller].append(f"tie broken by channel order (channel {prefer} is the dialer's own leg)")

    buyer = next((label for label in order if label != seller), None)
    other = scores.get(buyer or "", 0)
    margin = best - other
    confidence = "certain" if margin >= 8 else "likely" if margin >= 3 else "guess"
    return Decision(
        seller=seller,
        buyer=buyer,
        why=reasons[seller] + ([] if buyer is None else [f"the other track scored {other}: "
                                                          + ("; ".join(reasons[buyer]) or "nothing")]),
        confidence=confidence,
    )


def classify_voice(text: str) -> dict:
    """Is the voice on the seller's side Ammar, or one of his AI phone agents?

    He sells AI phone agents, so some of what the dialer records is his product talking: a test
    call, a demo, or a live agent answering a school's line. The distinction has to reach the
    debrief -- "you talked for 84% of the call" is a fair criticism of a man and a nonsense one of
    a script, and the fix for one is delivery while the fix for the other is the prompt.

    Weighted evidence rather than a verdict, and generous about calling something human: an agent
    that slips through is a debrief that is a bit unfair, while a man mistaken for a bot is a
    debrief that is useless.
    """
    points, hits = _score(_norm(text), AGENT_MARKERS)
    return {
        "kind": "agent" if points >= 6 else "human",
        "points": points,
        "evidence": hits[:6],
    }

def merge(tracks: dict[str, list[Utterance]], decision: Decision, *, seller_label: str,
          buyer_label: str, join_gap: float = 1.2, join_span: float = 45.0) -> list[dict]:
    """Interleave the tracks into one timeline, in the order they were said.

    Consecutive utterances from the same speaker are joined into one turn when the pause between
    them is under `join_gap` (or the turn is still under `join_span` seconds), because a transcript
    that breaks every sentence onto its own line is unreadable and useless to quote from.
    """
    labelled: list[tuple[str, Utterance]] = []
    for label, rows in tracks.items():
        who = seller_label if label == decision.seller else (
            buyer_label if decision.buyer and label == decision.buyer else label)
        labelled.extend((who, u) for u in rows if u.text.strip())
    labelled.sort(key=lambda pair: pair[1].start)

    turns: list[dict] = []
    for who, utterance in labelled:
        last = turns[-1] if turns else None
        if (last and last["speaker"] == who
                and utterance.start - last["end"] <= join_gap
                and utterance.end - last["start"] <= join_span):
            last["end"] = max(last["end"], utterance.end)
            last["text"] = f"{last['text']} {utterance.text.strip()}".strip()
            last["parts"] += 1
        else:
            turns.append({"start": float(utterance.start), "end": float(utterance.end),
                          "speaker": who, "text": utterance.text.strip(), "parts": 1})
    return turns


def timestamp(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    hours, rest = divmod(total, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours:d}:{minutes:02d}:{secs:02d}" if hours else f"{minutes:02d}:{secs:02d}"
