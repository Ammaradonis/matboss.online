# MatBoss Onboarding — The Complete Paid-School Intake

**What this document is:** everything you must collect from a martial arts school owner once they have paid, and every question you must have answered before you configure their AI phone agent. Sections 1–3 are gates and paperwork. Section 4 is the intake itself, field by field. Section 5 is what you send back for sign-off. Section 6 is the first week. Section 7 is the blank form to hand the owner.

**Why it is this long:** the corpus is blunt about where churn is decided. Time-to-first-value *is* the product (`64.txt`), and a single fumbled call kills an account faster than a missed feature — a parent hears the wrong class time and the owner blames you, not the technology (`4.txt`, `57.txt`). Every field below exists because leaving it blank produces a specific, named failure. Where a field maps to your existing system, it is tagged `[schema: ...]`; where it does not exist yet, it is tagged `[NEW]`.

**The one rule that governs all of it:** nothing goes onto a live client's phone line without test calls and the owner's sign-off on the script (`1.txt`, `4.txt`).

---

## 1. Pre-flight: before you take the money

Five qualifiers. If any one of these fails, do not sell — put them on a list and tell them what has to change. The corpus is explicit that taking money from a school that cannot get ROI burns onboarding cost, churns in 60 days, and then tells the whole region (`48.txt`).

| # | Check | Disqualifying answer | Why |
|---|---|---|---|
| 1 | **Call volume** | Fewer than ~6–8 inbound calls a week | Below this there is no measurable ROI and they churn (`48.txt`) |
| 2 | **Student count** | Under ~60 students | "You're not ready for this yet. Come back at 80 students." Real refusal is positioning (`48.txt`) |
| 3 | **Who says yes** | The person saying yes is not the person whose card is on file | Tests commitment, not enthusiasm (`23.txt`) |
| 4 | **Franchise control** | A franchisor controls phone systems or approved vendors | Find out *before* onboarding, or you meet a managing director who won't pay (`26.txt`) |
| 5 | **Calendar timing** | Their biggest intake of the year is inside the next 10 days | Do not eat their busiest month. Set the start date after the wave, or before it — never during (`1.txt`) |

**Also settle at the gate:** which location you are starting with, if they have several. "Which location would you like to start with? We can begin once the first location's onboarding payment is processed" (`23.txt`).

Then, and only then: payment link, and book the kickoff before you end the call.

---

## 2. The definition of "paid"

A deal is not a deal until three things exist (`23.txt`):

- [ ] **Signed agreement** — one page, accepted at checkout. Price, what you deliver, cancellation. Not a long contract the school sends to its lawyer (`2.txt`).
- [ ] **Payment method on file**, first charge taken.
- [ ] **Kickoff date booked** — in the calendar, with a time, before you hang up.

Capture for the file: signed agreement, payment authorisation record, onboarding confirmations. These are your chargeback protection (`23.txt`).

**Billing starts at go-live, not at signature** — when the phone is actually being answered (`1.txt`). If setup runs late, say so first and add time to the account. Taking setup fees from new schools while earlier schools still wait to go live is the failure pattern the corpus names explicitly (`1.txt`).

---

## 3. The zero-to-first-call clock

The corpus's hardest operating rule: **onboarding call booked within minutes, not "someone will reach out"; the agent answering something within 48 hours; the first captured lead texted to the owner personally** (`28.txt`).

| When | What must be true |
|---|---|
| **Minute 0** | Kickoff call booked. Onboarding confirmation sent. |
| **Within 4 minutes** | Owner receives written confirmation with the date and what to bring. |
| **Within 24 hours** | Intake form returned (or filled in live on the kickoff call). |
| **Within 48 hours** | Agent answering test calls on the school's number. |
| **Before go-live** | Test scenarios run, owner has heard it, script signed off. |
| **Within 72 hours** | Live. Signed-but-not-live inside 72 hours means onboarding is the problem (`54.txt`). |
| **First captured lead** | Texted to the owner personally, with the timestamp: *"Your agent just booked Sarah's son for Tuesday's 5pm kids class — that call came in at 8:42pm."* (`28.txt`) |

If you cannot hit 48 hours because an integration is not ready, **launch anyway** — the agent takes the caller's details and preferred time and passes them to the front desk, and you add the connector afterwards (`1.txt`, `7.txt`). Covered this week beats perfect next month.

**Do not publish a 48-hour SLA until your template library actually supports it** (`49.txt`). It is an internal target first.

---

## 4. The Intake — everything you must collect

### 4.0 The opener, before any field

> **"Before we configure anything — what do you need this thing to do that nobody's doing right now?"**

Ask it first, write down the answer verbatim, and put it at the top of the build file. The answer is rarely "answer the phone" (`73.txt`). Everything below gets prioritised against it.

---

### 4.1 Account and identity `[schema: users, schools]`

| Field | Notes |
|---|---|
| Legal school name | Exactly as it should be spoken. Confirm the pronunciation. |
| Trading name / what parents call it | If different — the agent uses this. |
| Owner full name and role | `[schema: users.owner_name]` |
| Best mobile for alerts | **Not** the front desk. This is the number that gets the 8:42pm text. |
| Owner email | `[schema: users.email]` |
| Billing email + who handles invoices | Often a spouse or bookkeeper, not the owner. |
| Timezone | `[schema: schools.timezone]` — get this right or every reminder lands at the wrong hour. |
| Full address + which entrance parents use | For the confirmation text. |
| Google Business Profile link | To claim/verify; used in the audit and in seasonal campaigns. |
| Website URL | `[schema: schools.website_url]` — scan it before the kickoff call. |
| Disciplines taught | `[schema: schools.discipline]` — BJJ, karate, TKD, Muay Thai, judo, MMA, boxing. |
| Number of locations, and which one is first | Multi-location: start with the flagship. Never all four (`5.txt`). |
| Current students | `[schema: schools.current_students]` |
| Monthly trial volume | `[schema: schools.monthly_trial_volume]` |
| No-show rate estimate | `[schema: schools.no_show_rate_estimate]` |

---

### 4.2 Phone and routing `[NEW — not in schema]`

This is the section most often skipped, and it is the one that produces dead air on day one.

- [ ] **Which number will the agent answer?** Main line, a new number, or a ring-fenced overflow number?
- [ ] **Port, forward, or new number?** State the trade-off: porting takes weeks; forwarding is same-day.
- [ ] **Ring strategy:** answer immediately, or ring the desk for N rings first and only pick up what nobody catches? *(The second is the safer default for a school with any daytime coverage.)*
- [ ] **After-hours behaviour:** does the school want the agent to answer 24/7, or only outside staffed hours?
- [ ] **Existing voicemail:** what does the current greeting say, and does it stay as a fallback?
- [ ] **Who else answers this number today** — an answering service, a spouse, a virtual receptionist? What happens to them?
- [ ] **Call recording and consent:** do you have the school's written authorisation to record? Which state/country rules apply? `[NEW — compliance]`
- [ ] **AI disclosure:** confirmed that the agent says it is an AI in its first sentence, non-removable (`52.txt`).

**Question to ask:** *"If a parent calls at 6:40pm on Tuesday, what happens today — and what do you want to happen instead?"*

---

### 4.3 People, names and handoffs `[NEW — not in schema]`

The corpus calls this the bench file: ask every owner you onboard, directly, *"who's your most reliable person here?"* You learn something about the account either way (`34.txt`).

| Collect | Why |
|---|---|
| Named human for escalations, with mobile | Anything sensitive, urgent or unusual routes to a person, with caller details attached (`1.txt`) |
| Second contact, for when the first is on holiday | Bus factor — a single contact is a single point of failure (`38.txt`) |
| Who owns the phone today, and their hours | Frames the whole conversation honestly |
| Who receives booking notifications | Decide: owner, front desk, or both |
| Who is authorised to approve a script change | Speeds up every fix in week one |
| Anyone who must **not** be bypassed | Politics inside a family-run school are real; respect them |
| The owner's private escalation line to you | *"If the agent ever says something wrong, text me directly at this number. Don't wait, and don't sit on it."* (`12.txt`) |

---

### 4.4 The greeting and the voice `[NEW — not in schema]`

- [ ] **Exact opening line.** Written out, word for word, as the school wants it spoken.
- [ ] **Pronunciation guide:** school name, instructor names, discipline names, town name. This is the single most common source of "your agent sounded dumb" (`10.txt`).
- [ ] **Voice choice:** masculine/feminine, accent, pace. Play two options on the call and let them pick.
- [ ] **Tone:** match their `followUpStyle` — `precise`, `warm` or `direct` `[schema: schools.follow_up_style]`.
- [ ] **What the agent may never say.** Get this in writing: no medical claims, no belt-promotion promises, no competitor comments, no safety guarantees.
- [ ] **Language(s).** English only, or a second language line? *(Second language is an add-on, priced separately.)*
- [ ] **How it refers to itself** — "the team at X", "X's front desk", "an AI assistant for X".

---

### 4.5 Schedule and hours `[NEW — not in schema]`

The corpus is unambiguous: **build the agent around their class schedule, and onboard by hand in days, not weeks** (`1.txt`, `5.txt`, `38.txt`). Everything in 4.7 and 4.8 is derived from this table.

For **every** class, every week:

| Day | Class name | Age group | Start | End | Instructor | Room/limit | Trial spaces? |
|---|---|---|---|---|---|---|---|
| Mon | | | | | | | |
| Tue | | | | | | | |
| … | | | | | | | |

Plus:

- [ ] **Term dates / holidays / closures** for the next 6 months.
- [ ] **Does the schedule change seasonally?** Summer camps, holiday timetable, exam weeks.
- [ ] **Blackout dates:** gradings, competitions, seminars, holidays — the agent must not book a trial into a closed week.
- [ ] **Timezone for every slot** `[schema: schools.timezone]` — and confirm DST behaviour.
- [ ] **Buffer rules:** minimum notice before a trial can be booked, and maximum days ahead.
- [ ] **Class capacity** per session, if trials consume a space.

---

### 4.6 Programs, ages and pricing `[NEW — where every price question is answered]`

The corpus names the questions that repeat in every school: minimum age for kids, what to wear to the first class, whether adults can start with zero experience, gi versus no-gi, belt-testing fees, contracts versus month-to-month (`1.txt`). Write the answers down.

**The single most important decision on this page:**

> **Pricing policy — pick exactly one:**
> - **(a) Quote prices on the call**, from a sheet you approve.
> - **(b) Do not quote prices** — invite them to the trial and let a human handle money.
> - **(c) Quote a range**, then hand off.
>
> Quoting a price the moment it is asked can kill trial bookings, and one misquoted price to a parent loses you the client and the referral (`57.txt`). Many owners choose (b). Do not leave this ambiguous — an agent improvising on price is the fastest way to lose the account.

| Program | Ages | Days/times | Monthly price | Joining fee | Uniform/gear | Trial allowed? |
|---|---|---|---|---|---|---|
| Little Dragons | | | | | | |
| Kids karate | | | | | | |
| Adult beginners | | | | | | |
| … | | | | | | |

Also collect:

- [ ] **Belt-testing / grading fees** — and how often they occur.
- [ ] **Family / sibling / multi-student pricing.**
- [ ] **Contract terms:** month-to-month, 6-month, 12-month, cancellation notice.
- [ ] **Discounts and who qualifies:** founding member, referral, student, military, family.
- [ ] **What is included in the price** (uniform, gradings, insurance, competitions).
- [ ] **Payment methods accepted**, and whether the agent may discuss them.
- [ ] **Anything the agent must never promise** — e.g. "you'll be a black belt in three years."

---

### 4.7 The trial offer `[schema: trial_config]`

The trial is the product. Get every detail.

- [ ] **What exactly is the trial?** Free class, free week, paid intro, two-class pass?
- [ ] **Trial duration in days** `[schema: trial_config.trial_duration_days]`
- [ ] **What the parent must bring** — clothing, water, waiver.
- [ ] **Waiver / liability form:** is it signed online beforehand, or at the door? Where does the link live?
- [ ] **Who runs the trial** and what the parent should expect on arrival.
- [ ] **Named person to ask for** at the door.
- [ ] **Trial capacity:** how many per class, and what happens when it is full?
- [ ] **Is there a separate offer for adults vs kids?**
- [ ] **What happens after the trial** — who follows up, when, and with what?
- [ ] **Is there a "bring a friend" or family-trial variant?**

---

### 4.8 The parent question bank `[NEW — the knowledge base]`

The corpus says: capture **the top 15 questions your desk answers every week**, and the ones you missed cost you a furious owner (`1.txt`). Ten to twenty entries is the working range.

Write each one as the parent asks it, and answer it exactly as the school wants it answered:

| # | Parent asks | Approved answer | Escalate? |
|---|---|---|---|
| 1 | "What age can they start?" | | No |
| 2 | "Do adults with no experience join?" | | No |
| 3 | "What should he wear to the first class?" | | No |
| 4 | "Is it gi or no-gi?" | | No |
| 5 | "How much is it a month?" | | Per 4.6 policy |
| 6 | "Do you do birthday parties?" | | No |
| 7 | "Can I watch the class?" | | No |
| 8 | "Do you do summer camps?" | | No |
| 9 | "My child has ADHD / anxiety — will this work?" | | **Yes** |
| 10 | "Is there a contract?" | | Per 4.6 |
| 11 | "Is there parking?" | | No |
| 12 | "Can we try before paying?" | | No |
| 13 | "My child was bullied at school…" | | **Yes — route to owner** |
| 14 | "Do you do competitions?" | | No |
| 15 | "Can I cancel my membership?" | | **Yes — never handle on the call** |

**Explicitly seed these scenario types too** — the corpus's own test set (`1.txt`): a nervous adult beginner, a parent asking whether classes help with focus, a member who wants to cancel, a birthday party enquiry, and a spam call.

---

### 4.9 Booking rules `[NEW + schema: integrations, booking handoff]`

Pick the integration path deliberately `[schema: IntegrationPath]`: `direct`, `email-forwarding`, `hosted-form`, `csv-upload`, `assisted-setup`.

- [ ] **Which system holds the calendar?** MindBody, Zen Planner, Kicksite, PushPress, Spark, Gymdesk, Google Calendar, paper `[schema: schools.current_software]`
- [ ] **Integration path chosen**, with credentials captured securely `[schema: integrations.encrypted_credentials]`
- [ ] **Fallback if the integration is not live on day one** — who receives the booking details, on what channel, within what time?
- [ ] **Forwarding email** `[schema: integrations.forwarding_email]` — confirm the address works before launch.
- [ ] **Can the agent book directly, or only request a booking?** This is the difference between "booked" and "booked, pending confirmation" and the owner must know which one they are getting.
- [ ] **Confirmation method:** SMS, email, or both? From which number/address?
- [ ] **What the confirmation text says** — get it approved line by line.
- [ ] **Double-booking rules:** what happens if two parents want the last trial space?
- [ ] **Cancellation and reschedule rules** — how much notice, and who is told.

---

### 4.10 No-show handling `[schema: trial_config]`

| Setting | Default | Ask |
|---|---|---|
| Trial duration | 7 days | `[schema: trial_config.trial_duration_days]` |
| Reminder offsets | 1440 / 180 / 30 min before | `[schema: trial_config.reminder_offsets_json]` — confirm the school's preference |
| No-show recovery delay | 15 minutes | `[schema: trial_config.no_show_recovery_delay_minutes]` |
| Second attempt delay | 4 hours | `[schema: trial_config.second_attempt_delay_hours]` |
| No-show detection method | `staff-marked` | `[schema: trial_config.no_show_detection_method]` — how does the system learn someone didn't turn up? |

**Questions to ask:**

- [ ] "Who marks a trial as a no-show today, and how would the system find out?"
- [ ] "How soon after a missed trial is it still appropriate to text the parent?"
- [ ] "Do you want the rebooking message to offer two specific times, or ask them to book?"
- [ ] "After how many failed attempts should the agent stop and hand it to a human?"
- [ ] "Do you want former students reactivated as well?" *(Separate add-on, written authorisation required — see 4.13.)*

---

### 4.11 Reminders and message cadence `[schema: workflows, workflow_steps]`

- [ ] **Which messages does the school actually want?** Confirmation on booking, reminder the night before, day-of nudge, post-trial follow-up, no-show rebooking, first-month check-in.
- [ ] **Quiet hours start / end** `[schema: trial_config.quiet_hours_start/end, workflows.quiet_hours_start/end]` — default `20:00`–`08:00`. Confirm against the school's local norms.
- [ ] **Channel per step:** SMS, email, or voice `[schema: workflow_steps.channel]`
- [ ] **Which steps create a staff action** `[schema: workflow_steps.creates_staff_action]`
- [ ] **Exact wording** for each message `[schema: workflow_steps.body_template]` — approved by the owner.
- [ ] **Sender identity:** which number and which name does the text come from?
- [ ] **How many messages before it feels like spam?** Get the owner's explicit ceiling.

**Chase every stop condition:**

> "What should make us **stop** messaging someone?" — a reply, an opt-out word, a cancellation request, a complaint, a wrong number, a bereavement.

---

### 4.12 Escalation and what the agent must never attempt `[schema: trial_config.human_escalation_enabled]`

The corpus is firm: anything unusual, sensitive or urgent routes to a human rather than being improvised (`1.txt`, `4.txt`).

**Route to a human, always:**
- [ ] Cancellations and refunds
- [ ] Complaints, or anyone who is upset
- [ ] Anything about a specific child's health, injury, disability or behaviour
- [ ] Safeguarding and child-protection matters
- [ ] Price negotiation or discount requests
- [ ] Legal, insurance or media enquiries
- [ ] Staff or instructor complaints
- [ ] Anything the agent is less than certain about

**Collect:**
- [ ] Escalation contact name and mobile (per 4.3)
- [ ] What the agent says when escalating — the exact handoff wording
- [ ] Whether the agent takes a message and texts, or transfers live
- [ ] Out-of-hours fallback behaviour
- [ ] After how many ignored messages it escalates `[schema: automation.escalationAfterIgnoredMessages]`

---

### 4.13 Compliance and consent `[NEW — non-negotiable]`

The corpus treats this as both a legal floor and a sales asset (`52.txt`, `57.txt`).

- [ ] **AI disclosure** in the first sentence — refused removal, everywhere it is required.
- [ ] **Recording consent:** which jurisdiction, and is it all-party? Consent captured in the greeting and in the school's agreement.
- [ ] **Written authorisation from the school** to record calls and to act on their behalf.
- [ ] **Data minimisation:** collect parent name, phone, preferred class time. Never a child's health, school or identifying details.
- [ ] **Retention period** for recordings and transcripts, and who can access them.
- [ ] **DNC and opt-out handling** — how a revocation is honoured automatically.
- [ ] **Outbound policy:** inbound-only unless written authorisation exists. Outbound AI voice sits in a heavier regulatory zone.
- [ ] **Who at the school is the data contact** for any subject access request.

---

### 4.14 Seasonality and the enrolment calendar `[NEW]`

The corpus says build ten dated anchors, because martial arts runs on a brutally predictable calendar (`29.txt`).

- [ ] **January surge** — dates and current offer
- [ ] **Back-to-school / late August** — dates and current offer
- [ ] **Summer camp signups (March–April)**
- [ ] **Next belt test / grading date**
- [ ] **Association event, seminar or SuperShow**
- [ ] **The week they add a second Little Dragons class**
- [ ] **Any anniversary, open day or community event**

---

### 4.15 Success criteria — what "working" means to this owner `[NEW]`

Ask, and write the answer down in their words:

> **"If we come back in 30 days and this is a success, what does the message say?"**

Then translate it into the numbers you will actually report:

- [ ] Calls answered
- [ ] After-hours calls caught
- [ ] Trials booked
- [ ] Confirmations and reminders sent
- [ ] No-shows rebooked
- [ ] Trials that became members *(reported, never guaranteed)*

**Never guarantee enrollments, revenue or retention.** Nobody can honestly guarantee those — they depend on the school's instructors, pricing and retention (`1.txt`, `3.txt`). Guarantee the mechanism: answer rate, response time, disclosure, script accuracy, cancel anytime.

---

### 4.16 What the owner must send you

Give them this as a list at kickoff. Do not let it become a three-week drip.

| Item | Needed by | Have it? |
|---|---|---|
| Class timetable (section 4.5) | Kickoff call | ☐ |
| Program and pricing sheet (4.6) | Kickoff call | ☐ |
| Trial offer details (4.7) | Kickoff call | ☐ |
| Top 15 parent questions (4.8) | Kickoff + 24h | ☐ |
| Two or three real call recordings or voicemails | Day 2 | ☐ |
| Access or credentials for the booking system | Day 2 | ☐ |
| Logo, and any brand voice notes | Day 3 | ☐ |
| Written authorisation to record and to act | Before go-live | ☐ |
| Named escalation contact with mobile | Before go-live | ☐ |
| Sign-off on the greeting and message templates | Before go-live | ☐ |

---

## 5. Before go-live — the sign-off pack

Send all four. Get a written yes on each.

1. **The approved script** — greeting, question handling, price policy, escalation wording.
2. **The message templates** — confirmation, reminder, no-show rebooking, follow-up, with exact wording.
3. **The test-call log** — every scenario you ran and what happened.
4. **The go-live note** — what goes live, on which number, at what time, and what the owner does if something goes wrong.

**Test calls to run, minimum** (`1.txt`, `4.txt`):

- [ ] A nervous adult beginner
- [ ] A parent asking whether classes help with focus
- [ ] A parent of a shy six-year-old
- [ ] Price asked three different ways
- [ ] A member who wants to cancel
- [ ] A birthday party enquiry
- [ ] A confused grandparent
- [ ] An angry complaint
- [ ] A spam / robocall
- [ ] Background noise — a toddler screaming, a car, a bad line
- [ ] An accent and a fast talker
- [ ] Silence, then a hang-up

**Then hand the owner the number and let them try to break it.** The corpus's strongest single move: ten seconds of hearing it beats ten minutes of explaining it (`5.txt`, `28.txt`).

---

## 6. After go-live — the retention mechanics

The corpus puts the churn window in the **first two weeks after payment** and says to plan for it deliberately (`28.txt`).

**Week 1.** Read every transcript by hand. Fix what fumbled, re-test, push the update. Send the owner the calls worth hearing. *(Included in the setup fee — never an add-on.)*

**Week 1–2.** Text the owner the first captured lead personally, with the timestamp: *"That call came in at 8:42pm while you were teaching the adult class."* This is the moment that ends the doubt.

**Week 2.** First numbers: calls answered, after-hours caught, trials booked.

**Week 3.** The proactive catch — something you noticed in their calls that they did not ask about, fixed and reported.

**Day 30.** The results review, with recordings behind every number. Only then discuss adding anything else. *(Selling the next thing before the owner has experienced the result is how an account goes quiet — `6.txt`.)*

**Ongoing:**

- [ ] Weekly message: three or four numbers and one unusual line.
- [ ] Monthly transcript skim — 20 minutes, find the fumbles, fix the prompt. One fix serves every school (`49.txt`).
- [ ] Keep their grading dates and anniversaries in the CRM (`82.txt`).
- [ ] Quarterly: "Who hasn't felt important because of us in the last 30 days?"
- [ ] Track: days from signature to first live call, tickets per live school, churn. If tickets per school rises, the agent is getting worse or onboarding is shipping broken configs (`49.txt`).

---

## 7. The blank form to send the owner

Copy this into an email or a form. It is the minimum that lets you build.

```
MATBOSS SETUP — YOUR SCHOOL

BEFORE WE START
1. What do you need this to do that nobody's doing right now?

THE SCHOOL
2. School name (and how it's pronounced):
3. Owner name / best mobile / email:
4. Timezone and full address:
5. Disciplines taught and current student count:
6. Website and Google Business Profile link:

THE PHONE
7. Which number should the agent answer?
8. Should it answer 24/7, or only outside staffed hours?
9. Who answers that number today?
10. Who should we text when something needs a human? (name + mobile)

THE SCHEDULE
11. Paste your full weekly timetable (day, class, ages, start, end).
12. Any closures, gradings or holidays in the next 6 months?

PROGRAMS AND PRICES
13. Your programs, age ranges and monthly prices.
14. On the phone, should the agent (a) quote prices, (b) not quote prices
    and invite them to a trial, or (c) quote a range? Pick one.
15. Belt-testing fees and family/sibling pricing:
16. Contract terms (month-to-month / fixed term / notice period):

THE TRIAL
17. What exactly is the trial, and how long does it last?
18. What should the parent bring, and who do they ask for?
19. Is there a waiver to sign? Where's the link?

QUESTIONS PARENTS ASK
20. List the 15 questions your front desk answers most, with the
    answer you want given. Mark any that should go to a human.

BOOKINGS
21. What software holds your calendar?
22. Should the agent book directly, or request a booking for your
    front desk to confirm?
23. What should the confirmation text say?

MESSAGES
24. Which messages do you want? (confirmation / reminder / rebooking /
    follow-up / first-month check-in)
25. What should make us STOP messaging someone?

COMPLIANCE
26. Do you authorise us to record calls and act on your behalf? (yes/no)
27. Who is your data contact for parent requests?

SUCCESS
28. If this works, what does the 30-day message say?
```

---

## 8. What this document deliberately does not do

- **It publishes no statistics.** Every figure in the corpus was illustrative. Do not turn any of them into an industry benchmark (`57.txt`).
- **It promises no outcomes.** No enrollment, revenue or retention guarantees. Mechanism only (`1.txt`, `3.txt`).
- **It does not fake capacity.** "One school per area" and any onboarding cap are real constraints you enforce, not closing tactics (`80.txt`, `82.txt`).
- **It does not take money from a school it cannot help.** Section 1 exists so you can say no (`48.txt`).

---

*Sources: `biz-legacy-for-copy/1–83.txt` (all read in full), consolidated in `biz-legacy-for-copy/PLAYBOOK.md`, with per-file detail in `content/lessons/batch-01.md` through `batch-10.md`. Schema tags map to `src/lib/onboarding.ts` and `netlify/functions/onboarding.ts`.*
