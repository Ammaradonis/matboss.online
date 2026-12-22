# Call-proof hero

The first section of matboss.online plays a montage of real cold calls with martial arts schools: Ammar's question,
then the owner's answer, then the next call. Each statement is cut to the words (silences, filler words and the
hedge-syllable hunter's hidden hesitations removed by the editor's "aggressive" cleanup, no voice filters), raised
+18 dB, played at 1.4×, and at most 7 s long, on whole sentences.

The visitor sees:
- Ammar's portrait.
- Captions, word for word as approved in the review queue, each word lighting up as it is heard (see "Captions").
- A ball of live audio waves that changes color the moment each new clip starts.
- The school's name, phone number and address, from the prospect spreadsheets.
- The minute the call was made, in the school's own time: "Called on a Wednesday morning, 9:42 AM CST".

Music ("3 am walk - daniel", 0:00–2:12, looping) plays underneath and dips under each statement.

The site renders it from a manifest on every visit. Nothing is rendered to a video file, uploaded to YouTube, or
redeployed when a new pair goes live.

```
R2 call-recordings/recordings/…           new calls from the dialer
        │  every 15 min (ri-matboss.timer, Hetzner)
        ▼
download → Deepgram nova-3 (one channel per side) → who is Ammar, who is the school
        → Ollama gemma3:4b proposes question→answer moments (checked: speakers, order, quotes)
        → clip (clips.py, see "The cut"): whole sentences → words aligned on the audio (wav2vec2)
          → cleanup "aggressive" + hedge-syllable hunter → words deleted from the caption cut out
          → 1.4× → +18 dB (look-ahead limiter) → AAC + wave peaks; caption times are the cut's own
        → match the school: dialed number (in that country's sheet) / time logged in the sheet / name heard
        ▼
review queue  http://localhost:18099/matboss   (approve, reject, fix the school or the text)
        │  approving publishes at once (or auto-publish, below)
        ▼
R2 matboss-hero  (clips/<hash>.m4a, manifest.json)  ──►  Worker matboss-hero.ammar-webalchemist.workers.dev
Storage Box  matboss-hero/   (same files, master copy)                         │
                                                                                ▼
                                          matboss.online  src/components/CallProofHero.tsx
```

## How the hero stays up to date

- The timer scans every new recording in `call-recordings` (each call once; transcripts are cached).
- Approving a pair in the dashboard publishes within seconds. Rejecting a pair that is live takes it down, and its
  clips are deleted from the public bucket.
- **Auto-publish** (dashboard card 5; off by default) publishes a strong pick without review, only when the school
  is certain: the dialed number matched, or the name heard and the logged call time agree. Every other pick waits
  for review, so nothing goes live under the wrong school's name.
- `manifest.json` is cached for 60 s, so visitors see a new pair within a minute. Clips have content-hash names and
  are cached forever.

## The cut

`clips.render`, the same production modules as the editor (`backend/services`: align, heard, syllables, cleanup,
audio_fx), in this order:
1. **Whole sentences.** The moment is widened back to the start of the sentence it begins in and on to the full stop,
   question mark or exclamation mark that ends it (a trailing "who will…" is not an end: it is dropped back to the
   last sentence that ends). Over 7 s at 1.4×, whole sentences come off (a question loses its first ones, an answer its
   last ones), then clauses, then words.
2. **Words on the audio.** Deepgram's word times are often 0.1–0.3 s off. Every word is aligned on the recording first
   (`align.align_words`, wav2vec2-base-960h from the local cache, 20 ms frames), and the cut is planned on those
   times: this is what used to swallow the first word of a question. The aligner hears the statement plus two words
   each side, but only across pauses under 2 s (a word 20 s away made it search 20 s of audio and lose words). A word
   it places over 0.5 s from where Deepgram heard it start keeps Deepgram's time; silence of 200 ms or more at the
   start or end of a word's time is trimmed off, so every word covers only its own sound.
3. **Cleanup "aggressive"** for silences and fillers, with the hedge-syllable hunter on (the hidden "uh"/"um" inside
   and between words, `syllables.layer`), exactly as editor clips get it.
4. **Deletions from the caption.** A word deleted in the queue's text box is cut out of the audio: from the end of
   the word before to the start of the word after, with the editor's 40 ms pad and 12 ms fades. A word changed rather
   than deleted keeps its audio ("I will" → "I'll"). Words the cleanup took out (a repeat, a restart) also leave the
   caption.
5. **Air at the edges, silence only**: up to 120 ms before the first word and 160 ms after the last, never into a
   neighbouring word. Sound touching the word is judged by its loudness: a dip between it and the word means another
   sound (an "uh" nobody transcribed, a breath, the end of an aside), and the clip starts in the dip; sound that just
   rises into the word is the word itself (the aligner is sometimes 100 ms late) and is kept back to the silence
   before it, and the caption's first word moves to that onset too. A filler or hidden hesitation the cleanup
   recognised is never brought back. The first word is never cut closer than 15 ms to its sound.
6. **1.4×** (atempo, pitch kept), then **+18 dB** through the editor's look-ahead limiter (−0.4 dBFS, latency
   compensated, so the timing doesn't move). AAC overshoots limited audio by up to ~3 dB, so the encoded file is
   checked and turned down just enough to stay under −0.5 dBTP (`true_peak_trim_db`).

A statement over 7 s loses whole sentences, else returns to the moment as it was picked, else loses clauses, then
words; whatever is kept must still be at least 2.5 s. New statements under 1.2 s are not proposed; re-cutting a pick
already in the queue accepts down to 0.6 s ("No. No. I haven't. No." is a real answer).

"Save captions" in the queue re-cuts a clip on the spot (about 10 s) when its deletions changed, and the new audio
plays in the card. Restoring a deleted word restores its audio. `recut` and `recut-all` (below) re-cut from the
source recording; nothing is cut twice.

## Captions

What the caption says is up to the reviewer: the text boxes in the queue are the captions, word for word. Under each
clip the queue shows every word with the moment it lights up on the site; press play and the words light up with the
audio, click a word to hear it.

Where the times come from: the cut itself. Each word's aligned time (step 2 above) goes through the same edit list
the audio is cut with, so it sits on the finished 1.4× clip after every cut. Edited text is placed on those words
(`captions.align`): a kept word keeps its time, a changed word takes the time of the word it replaces, an added word
goes in the gap next to it (dotted in the queue). If one clip still feels early or late, `−50 ms` / `+50 ms` moves all
of its captions (up to ±600 ms).

The site lights each word 40 ms before its time (the frame or two it takes to paint). It follows the audio's own clock,
carried forward between the browser's time updates, minus the audio output delay when sound goes through Web Audio.

How accurate it is, measured on 84 word onsets where the audio is clearly silent before the word:

| times from | median vs. the start of speech | within 50 ms |
|---|---|---|
| Deepgram alone | 30 ms late | 39 % |
| wav2vec2 alignment (now done before the cut) | 7 ms late | 63 % |

(The rest of the spread is partly the measurement: a soft first sound like "h" or "s" starts before the loudness
rises.) A loudness-based check and a second Deepgram pass on the clip were tried as automatic judges and dropped:
fed captions shifted on purpose by ±150 ms, neither could tell.

## The school

Nothing is typed or guessed. Every recording in R2 is filed under its Twilio CallSid
(`recordings/<y>/<m>/<CallSid>/…`); each sync looks that call up at Twilio once (read-only, `TWILIO_ACCOUNT_SID` +
`TWILIO_AUTH_TOKEN` in `matboss.env`) and keeps the number dialed: the outgoing leg's "to". Dialer calls also carry
it in R2's `twilio-backfill-*.json`.

The school is the spreadsheet row that carries that number, in the workbook of its country code (+1 U.S.
Conquest, +44 The Official UK; the other workbook if that one has none). The sheets' phone column is the scraper's
`phoneNumber` (plus `morePhoneNumbers` in some tabs); camelCase headers are read as words. When several rows carry
one number, the one whose name is heard on the call comes first. A number that is in no row is said so on the card
("The number dialed, …, is in no row of …"): no school is guessed. Only a call without any known number falls back
to the time logged in the sheet and the name heard.

This runs for every pick (pending, approved and rejected) after every sheet read, whenever a call's number becomes
known, and when the rule changes (`MATCH_RULE`); the scan reads the sheets again every hour, so rows added later are
found too. A school chosen by hand is kept unless the number dialed belongs to another row (the card then says
which choice it replaced). A live pair whose school changes is published again.

## The call time

The minute comes from the time logged in the spreadsheet when it agrees with the recording within 20 minutes; the
sheet is the source of truth. Otherwise it comes from the recording itself: Twilio's own start time, or the
dialer's upload time minus the call's length. Logged times are tried in `MATBOSS_SHEET_TIMEZONE` (Europe/Berlin),
the school's zone, and the other US or UK zones, and the reading closest to the recording wins.

The minute is shown in the school's zone: the sheet's time-zone column, else its state, else London for UK
schools. The review queue shows each pick's time exactly as the site will show it, and where it came from.

## Music

```bash
venv/bin/python -m backend.matboss_hero music /path/to/track.mp3 --end 132 --volume 0.26 --title "3 am walk - daniel"
```

This keeps the first `--end` seconds, adds short fades so the loop point doesn't click, encodes AAC, and publishes.
`--volume` is the level between statements; under a voice the player lowers it to 40% of that. The loudness of the
track is left as it is.

## Spreadsheets

Link each workbook in the dashboard: **U.S. Conquest** and **The Official UK**. Every tab is read; the header row
and the meaning of each column are found from the header text. "How each tab was read" shows what was found. A
workbook with UK/England/Britain in its title is read as UK: dates are day-first, numbers in national form, and
London time is tried for the logged call times. The sheet is the source of truth: the school's details are read
again from it at every publish.

## Homepage headlines

The homepage's rotating headline (`src/data/heroHeadlines.ts`, typed by `TypewriterHeadline`, a new one every
1.7 s, reshuffled every round) is written by the server's Ollama model from the founder's notes (`master.txt`, kept
out of this public repo): `headlines <file>`. The model's window is 4,096 tokens on the shared runner, so the file is
read in pieces of 9,000 characters and the model drafts three headlines for each; answers are kept on disk
(`<data>/headlines/<file hash>/`), so a stopped run resumes and a re-run only chooses again.

Dropped before choosing: over 64 characters (too long to type and read in one beat), duplicates and near-duplicates,
markdown, money, percentages and counts (in the notes they are worked examples: one school's tuition, the founder's
own revenue; on the homepage they would read as facts), call windows other than the 4-8 pm the page states, and
lines saying the AI fails. The same model then keeps the strongest of each batch of 36 until about 2.5 x the count
is left, ranks those, and the final pick skips near-duplicates, a third line opening with the same two words, and
any line the model, asked one at a time, says is not spoken to a school owner about their own school (the notes are
advice to the founder, and drafts often are too). Result in `headlines.json`, every candidate in `candidates.json`.
Reading takes 20-40 s a piece on the shared box: 184 pieces for the 1.4 MB file is one to two hours. Run it in the
background:

```
systemd-run --unit=matboss-headlines --collect -p Nice=10 -p WorkingDirectory=/opt/rumble-intelligence \
  /opt/rumble-intelligence/venv/bin/python -m backend.matboss_hero headlines <path to master.txt>
```

## Calls that are never used

- Calls with Top G (the AI coach) are not cold calls. The bot records them on its own server, not into
  `recordings/`. Any call that mentions Top G or Tate by name is skipped as well, and the model is told to return
  nothing when the other side is not a martial arts school.
- Voicemail, automated receptionists, one-sided calls, calls under 20 s, and calls where no question got a real
  answer are skipped before the model runs.

## Google Cloud (one time)

The dashboard reuses the OAuth client the server already has for publishing (`GOOGLE_CLOUD_CLIENT_ID/SECRET` in
`/etc/rumble-intelligence/publishing.env`). To use a separate one, set `MATBOSS_GOOGLE_CLIENT_ID/SECRET` in
`/etc/rumble-intelligence/matboss.env`.

1. Enable the Google Sheets API: https://console.cloud.google.com/apis/library/sheets.googleapis.com
2. Redirect URI: nothing to add. Sign-in returns to `http://localhost:18099/api/publish/oauth/youtube/callback`,
   already registered on the Web client by the YouTube publishing sign-in; `routes.install()` hands MatBoss's own
   sign-ins arriving there to `/matboss/google/callback` and leaves the others alone. To stop sharing it, register
   `http://localhost:18099/matboss/google/callback` (https://console.cloud.google.com/auth/clients → the Web client →
   Authorized redirect URIs) and set `MATBOSS_GOOGLE_REDIRECT_URI` to it.
3. Data access (scopes): https://console.cloud.google.com/auth/scopes → add
   `https://www.googleapis.com/auth/spreadsheets.readonly`, `https://www.googleapis.com/auth/drive.metadata.readonly`
   (the names of Drive files, for the spreadsheet list), plus `openid` and `email`. Enable the Drive API too:
   https://console.cloud.google.com/apis/library/drive.googleapis.com
4. Audience: https://console.cloud.google.com/auth/audience → **Publish app** (In production). In "Testing" the
   refresh token expires after 7 days. If the app stays in Testing, add the MatBoss Google account under
   Test users.
5. Open http://localhost:18099/matboss → Connect Google → choose "U.S. Conquest" in the list → Add & read every tab,
   then "The Official UK". Every tab (all 50 states) is read.

`localhost:18099` is the SSH tunnel to the Hetzner app (port 8099). The dashboard and its API only answer on the
loopback interface; through the public Cloudflare hostname they return 404.

## Deploy

```bash
# the server's address is not in the repo: HOST=user@host in the environment or in hero-pipeline/deploy.local
bash hero-pipeline/deploy.sh               # code + dashboard + timer, enable the timer, restart ri-api
bash hero-pipeline/deploy.sh --no-timer    # same, timer left as it is
bash hero-pipeline/deploy.sh --no-restart  # code only (the CLI and timer pick it up; the dashboard needs a restart)
python hero-pipeline/worker/deploy.py      # the public Worker (creates the matboss-hero bucket if missing)
```

On the server:

```bash
cd /opt/rumble-intelligence
venv/bin/python -m backend.matboss_hero status
venv/bin/python -m backend.matboss_hero scan --limit 5
venv/bin/python -m backend.matboss_hero publish
venv/bin/python -m backend.matboss_hero reprocess <CallSid>
venv/bin/python -m backend.matboss_hero recut <pick_id>             # cut a pick again from the recording
venv/bin/python -m backend.matboss_hero recut-all --status pending  # every pick (comma list: pending,rejected)
venv/bin/python -m backend.matboss_hero fill-numbers                # dialed numbers from Twilio (needs its keys)
venv/bin/python -m backend.matboss_hero headlines <notes.txt> --count 19   # homepage headlines (below)
journalctl -u ri-matboss --since today
```

Files: code in `/opt/rumble-intelligence/backend/matboss_hero` (plus a hook in `backend/api/app.py`), data in
`/var/lib/rumble-intelligence/matboss-hero` (SQLite, clips, cached transcripts, Google token, mode 0700).

## Server secrets

`/etc/rumble-intelligence/matboss.env` (0600): `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (R2 read/write and
Workers), `DEEPGRAM_API_KEY`, `MATBOSS_STORAGEBOX_HOST` (user@host of the Storage Box; without it the master copy
is skipped). Optional: `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` (dialed numbers, see "The school"). Plain `KEY=value`
lines with LF line endings. Optional overrides:
- `MATBOSS_OLLAMA_MODEL` (gemma3:4b).
- `MATBOSS_OLLAMA_CTX` (4096) and `MATBOSS_OLLAMA_THREADS` (default: the app's own `resources.ollama_threads`, 2).
  Keep both equal to what the other workers send. Ollama is shared with one model loaded at a time; any other
  value reloads the model. Without a thread count it reloads with one thread per vCPU, and on this busy machine
  those threads wait on each other: a request generated nothing for 10 minutes and held up the other worker too.
- `MATBOSS_OLLAMA_FORMAT` (none): `schema` or `json` make Ollama constrain every token with a grammar, which is
  slow on CPU with gemma3's large vocabulary.
- `MATBOSS_SHEET_TIMEZONE` (Europe/Berlin): the time zone call times are logged in.

## Costs and load

- Deepgram bills per audio minute and per channel (both sides are transcribed). Each call is transcribed once and
  cached; the first pass over the ~790 recordings in the bucket is the only large bill.
- Ollama runs on the server's CPU with 2 threads, shared with the other workers, at about 1–3 minutes per call. When
  Ollama is too busy to answer within 10 minutes, the run stops and the call keeps its place for the next run.
- R2 and the Worker are within Cloudflare's free tiers at this size (a clip is about 40–70 KB).

## The site

`src/components/CallProofHero.tsx` (above the old hero) and `src/lib/callProofPlayer.ts`. Until the first publish
the manifest does not exist and the component renders nothing, so the site can be deployed at any time.
`VITE_CALL_PROOF_BASE` points it at another host.

Browsers don't play sound before the visitor interacts with the page. The hero starts with sound (voices and
music) where the browser allows it. Otherwise it plays muted, with the waves drawn from the published peaks and a
"Tap for sound" button. A transcript list stays in the page for screen readers only.
