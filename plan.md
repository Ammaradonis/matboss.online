# MatBoss Perfect Onboarding Plan

This document defines the ideal onboarding process for MatBoss, based on the staged architecture in `matboss_onboarding_architecture.html` and the current product positioning in this repository.

MatBoss is not positioned as a generic SaaS dashboard. It is the Enrollment Automation Engine for San Diego martial arts schools. Its job is to sit on top of the software a dojo already uses, seal the trial-to-enrollment leaks, automate the follow-up discipline most schools fail to maintain manually, and help the owner see measurable recovered revenue as quickly as possible.

The perfect onboarding process therefore cannot feel like a normal account setup wizard. It must feel like an enrollment system audit, implementation, activation, and first performance review compressed into a clear guided path.

The desired end state is simple:

- The owner knows exactly what MatBoss will do.
- The owner has paid or started the appropriate account path.
- The school profile is complete enough to personalize automation.
- The existing booking or member-management system is connected, or a fallback intake path is active.
- The no-show reminder, trial follow-up, and enrollment follow-up workflows are live.
- The dashboard shows baseline metrics and first targets.
- The owner receives a clear success page, support path, and next actions.
- The MatBoss team has the data needed to help the school recover missed enrollments.

## 1. Onboarding Thesis

The perfect MatBoss onboarding experience is built around one promise:

> "We will get your trial conversion system live without making you replace your current software."

Every screen, email, database record, automation, and support touchpoint must reinforce that promise.

The owner should never feel like they are signing up for another tool they have to manage. They should feel like they are installing enrollment discipline into their school.

MatBoss should not ask the owner to understand workflows, cron jobs, integrations, field mapping, or analytics models. It should ask concrete operational questions:

- "How many trial classes do you book per month?"
- "What software currently stores those trial bookings?"
- "What happens when a trial student misses class?"
- "Who should receive enrollment alerts?"
- "How quickly should a parent or student be contacted after missing a class?"
- "What is one new paid student worth to your school?"

Then MatBoss should translate those answers into automation.

## 2. Core Onboarding Principles

### 2.1 Keep the owner moving

The owner should always know:

- What step they are on.
- Why the step matters.
- How long the step should take.
- What data is required.
- What happens after they submit it.

Every page should include a progress indicator that maps to the nine architecture stages:

1. Landing and Signup
2. Email Verify
3. Account Setup
4. School Profile
5. Integration
6. Automation
7. Trial Config
8. Dashboard
9. Success

The owner should be able to complete the core onboarding in 10 to 20 minutes if they have login access to their existing school software.

### 2.2 Sell the result while collecting the data

MatBoss onboarding is not only setup. It is also a guided diagnosis. The best onboarding screens should explain why each question matters.

Example:

Instead of asking:

```text
Monthly trial volume
```

Use:

```text
How many trial classes does your school book in a normal month?

We use this to estimate your no-show leakage and set the first recovery target.
Example: 20 trials/month with a 30 percent no-show rate means 6 missed trials before follow-up quality is even considered.
```

### 2.3 Avoid the "software replacement" fear

Martial arts schools may already use Zen Planner, Mindbody, Kicksite, Gymdesk, PushPress, spreadsheets, Calendly, or manual texting. The onboarding must repeatedly clarify:

```text
MatBoss does not replace your current booking or school management software.
MatBoss connects to it, reads the enrollment moments that matter, and automates the follow-up your team does not have time to execute manually.
```

This point belongs on:

- The signup page.
- The integration screen.
- The automation builder screen.
- The success page.
- The first onboarding email.

### 2.4 Default to recommended automation

The owner should not be forced to build workflows from scratch. The workflow builder should offer a recommended preset named:

```text
San Diego Trial Recovery Baseline
```

This preset should include:

- Trial booking confirmation.
- 24-hour reminder.
- 3-hour reminder.
- 30-minute reminder.
- No-show recovery message within 15 minutes after the missed class.
- Second no-show recovery attempt 4 hours later.
- Next-day owner alert if no response.
- Post-trial enrollment follow-up after class.
- 48-hour enrollment follow-up if not converted.
- 7-day reactivation message for cold trial leads.

The owner can customize later. Onboarding should get the first version live.

### 2.5 Treat time-to-activation as the most important product metric

The most important onboarding metric is not "account created." It is:

```text
Time from signup to first active enrollment automation.
```

Recommended targets:

- Ideal: under 20 minutes.
- Acceptable: under 24 hours if integration approval is delayed.
- High-risk: over 48 hours without at least one live workflow.

### 2.6 Build trust through precision, not hype

The brand guide says the tone should be precise, structured, analytical, and local. Onboarding copy should not sound like a generic growth-hacker tool.

Good tone:

```text
Your trial follow-up window is short. This step sets the exact timing MatBoss will use when a lead books, misses, or completes a trial class.
```

Bad tone:

```text
Supercharge your dojo with AI-powered magic automations!
```

The product should feel like a performance coach, not a dashboard toy.

### 2.7 Make the system adaptive, predictive, and demonstrably alive

The perfect MatBoss onboarding flow should not be a fixed checklist that every school walks through identically. It should behave like an intelligent enrollment operations analyst that adapts to the school, proves value before asking for blind trust, and keeps visible momentum alive after setup.

This requires a cross-stage Onboarding Intelligence layer that can:

- Carry pre-signup leakage calculator inputs into signup, profile, dashboard, reporting, and success copy.
- Score the school's activation complexity from software type, trial volume, contact-data completeness, and owner/team structure.
- Route the owner into the fastest credible playbook instead of treating every account as a generic integration case.
- Predict integration risk before the owner reaches the integration screen.
- Recommend fallbacks as intentional setup paths, not as second-class backups.
- Generate an initial Enrollment Discipline Score during onboarding, not weeks later.
- Show a Data Confidence Score so owners understand whether missing phones, emails, statuses, or class times are limiting automation.
- Estimate time-to-first-recovered-opportunity so setup feels like a revenue clock starting, not administrative work.
- Create visible first wins through simulation, historical shadow analysis, test cycles, and first-real-trial alerts.
- Personalize message copy from school discipline, owner behavior preference, staff model, and public website voice.
- Reuse the owner's own 30-day goal in reports so MatBoss proves progress against the promise the owner actually cares about.

The core principle is:

```text
Never ask the owner to wait for value if MatBoss can show a useful projection, simulation, benchmark, or first protected trial immediately.
```

This layer should stay precise and honest. Projections must be labeled as estimates. Benchmarks must be aggregated and anonymized. AI-generated copy must be presented as editable recommendations, not magic. The goal is not hype; the goal is intelligent operational guidance.

## 3. Architecture Summary

The HTML architecture defines three columns for every onboarding stage:

- Frontend: what the owner sees and interacts with.
- Backend services: business logic and external service orchestration.
- Database operations: persistent records, status updates, logs, metrics, and configuration.

The stages from the architecture are:

| Stage | Frontend | Backend | Database |
| --- | --- | --- | --- |
| 1. Landing and Signup | Landing page, signup form, client-side validation | Auth Service, User Creation API | `users` insert |
| 2. Email Verify | OTP entry, resend option, timer | OTP Service, Email Queue | `otp_tokens` insert |
| 3. Account Setup | Subscription selection, billing details, terms | Billing Service, Stripe | `subscriptions` insert, `users` update |
| 4. School Profile | Dojo profile form with auto-save | School Profile Service | `schools` insert |
| 5. Integration | OAuth, API key, connection test | Integration Orchestrator, API Connector | `integrations`, `sync_logs` |
| 6. Automation | Workflow builder | Workflow Engine, Schedule Service | `workflows`, `workflow_steps` |
| 7. Trial Config | Trial duration, follow-up timing, thresholds | Trial Config Service | `trial_config` |
| 8. Dashboard | Metrics walkthrough and tooltips | Analytics Aggregator | `metrics view` |
| 9. Success | Completion page, support, next steps | Onboarding Webhook | `audit_log` insert |

The perfect onboarding process expands those stages into a complete operational flow.

The hyper-smart version also adds an intelligence layer across the columns:

| Intelligence capability | Frontend behavior | Backend service | Database impact |
| --- | --- | --- | --- |
| Live leakage diagnosis | Progressive calculator and revenue-at-stake panel | Leakage Projection Service | `lead_diagnostics`, `onboarding_intelligence` |
| Smart pathing | Recommended playbook and skipped/reordered steps | Onboarding Intelligence Service | `onboarding_routes`, `activation_risk_scores` |
| Website and Places prefill | Confirm suggested address, phone, discipline, software | Website Scanner, Places Lookup | `website_scans`, enriched `schools` fields |
| Shadow simulation | Historical "what MatBoss would have done" report | Shadow Sync Service | `shadow_simulations`, `simulation_events` |
| Sandbox test drive | Synthetic lead and compressed real-time workflow preview | Simulation Runner | `workflow_simulations` |
| Data confidence | Missing data warnings and fixes | Data Quality Service | `data_quality_snapshots` |
| Benchmarking | San Diego peer comparison tile | Benchmark Aggregator | `benchmark_snapshots` |
| First-win engine | First protected trial, first message, first recovery report | First Win Service | `first_win_events` |

## 4. Ideal Timeline

### 4.1 Pre-signup

Before the owner creates an account, MatBoss should have already framed the problem:

- Trial no-shows are a revenue leak.
- Manual follow-up breaks when staff get busy.
- Existing school software tracks bookings but does not guarantee disciplined conversion follow-up.
- MatBoss sits on top and automates the missing enrollment discipline.
- One extra student per month can cover the system.
- The owner has seen a self-generated revenue-at-stake estimate from their own trial volume, show rate, and student value.
- The owner has selected or been recommended an onboarding playbook that matches their reality: full integration, email-forwarding quick win, spreadsheet/manual setup, or assisted setup.

The landing page should drive one primary action:

```text
Start Enrollment System Setup
```

The highest-performing version should lead with a progressive calculator CTA:

```text
Calculate Your Trial Leakage
```

After the owner enters only monthly trials and rough show rate, the CTA changes to:

```text
Seal These Leaks in Under 15 Minutes
```

Secondary action:

```text
Book Leakage Diagnosis Call
```

### 4.2 Day 0: Signup and payment

The owner creates an account, verifies email, chooses or confirms plan, and completes billing.

Expected completion time:

```text
3 to 7 minutes
```

The owner's calculator inputs, school name, and public business match should pre-fill as much of the signup and profile path as possible. If a Google Maps or website lookup finds the school, the owner should confirm data instead of typing it again.

### 4.3 Day 0: School profile and integration

The owner enters the school profile, current software, trial volume, class types, and connects the existing system.

Expected completion time:

```text
5 to 10 minutes
```

The profile should display a live Revenue Leakage Meter, preliminary Enrollment Discipline Score, Data Confidence Score, and estimated time-to-first-recovered-opportunity. This turns Stage 4 from a form into an enrollment diagnosis.

If the owner cannot connect the integration immediately, MatBoss should provide fallback options:

- Upload CSV.
- Forward trial booking emails.
- Use a MatBoss hosted trial booking form temporarily.
- Schedule assisted setup.

The onboarding must never dead-end at integration failure.

Before the integration screen appears, the Onboarding Intelligence Service should predict whether the owner is likely to complete a direct connector quickly. If not, the UI should route them to the fastest high-confidence setup path first, such as email forwarding or the hosted MatBoss trial form.

### 4.4 Day 0 or Day 1: Automation activation

The owner accepts the recommended workflow preset, adjusts timing if needed, and activates automation.

Expected completion time:

```text
2 to 5 minutes
```

Immediately after activation, MatBoss should run either a sandbox Ghost Trial, a historical Shadow Sync, or both. The owner should see the configured workflow operate in compressed time before real prospects are contacted.

### 4.5 Day 1 to Day 7: First performance window

MatBoss monitors:

- Trial bookings imported.
- Reminders sent.
- No-shows detected.
- Recovery messages sent.
- Replies received.
- Conversions recorded.
- Data confidence changes.
- First protected trial event.
- First real automation sent.
- Staff action completion.

The dashboard should show early leading indicators even before revenue recovery appears.

Within the first 15 minutes after onboarding complete, the owner should be able to send a first Recovery Report to their own phone. This can be real if data exists or a clearly labeled sample if the school has no live trial yet.

### 4.5.1 Day 1 to Day 3: Momentum engine

MatBoss should not wait until Day 7 to prove life. It should send a Day 3 momentum message when there is enough activity or when activity is missing.

Examples:

```text
Your first trial is protected. MatBoss scheduled 3 reminders for Sarah's class tomorrow at 5:30 PM.
```

```text
No new trials have appeared yet. Add one upcoming trial manually or turn on email forwarding so MatBoss can protect the next opportunity.
```

```text
Schools like yours using Zen Planner usually see their first recovered opportunity by day 9. Your current estimate is 3.2 days because 4 trials are scheduled this week.
```

### 4.6 Day 7: First optimization prompt

MatBoss should automatically prompt:

```text
Your first 7-day enrollment discipline review is ready.
```

The review should compare:

- Baseline trial volume.
- Show rate.
- Reply rate.
- Rebooking rate.
- Follow-up speed.
- Potential recovered revenue.
- Enrollment Discipline Score movement.
- Data Confidence Score movement.
- Progress against the owner's own 30-day goal.
- Local benchmark context against anonymized San Diego martial arts schools.

### 4.7 Day 30: Success review

The first 30-day success moment should answer:

```text
Did MatBoss create or recover enough enrollment opportunity to justify the system?
```

The owner should see:

- Recovered no-shows.
- Trial students rebooked.
- New enrollments influenced.
- Estimated revenue recovered.
- Admin hours saved.
- Next workflow improvements.
- The original "Your School's Enrollment Reality" diagnosis.
- The owner's stated target and how close MatBoss came.
- One-click optimization recommendations for the next month.

## 5. Stage 1: Landing and Signup

### 5.1 Stage objective

The landing and signup stage converts an interested owner into a verified MatBoss account candidate without overwhelming them.

This stage must answer three questions in the owner's mind:

- "Is this for my type of school?"
- "Will this replace my current software?"
- "Is setup going to be painful?"

The correct answers:

- "Yes, if you run a martial arts school that books trials."
- "No, MatBoss sits on top of your current software."
- "No, setup is guided and can be completed quickly."

### 5.2 Landing page entry points

Primary CTA examples:

```text
Start Enrollment System Setup
```

```text
Plug Your Trial Follow-Up Leaks
```

```text
Install the Trial Recovery System
```

Secondary CTA examples:

```text
Book Free Leakage Diagnosis
```

```text
See How the Automation Works
```

```text
Calculate Lost Trial Revenue
```

The primary CTA should lead to the signup flow. The secondary CTA can open a booking modal or diagnosis call path.

### 5.2.1 Live Leak Diagnosis Simulator

The primary landing interaction should be a live leakage calculator, not only a static CTA. This calculator should ask for the smallest possible set of inputs and immediately translate them into a personalized "revenue at stake" estimate.

Minimum progressive inputs:

```text
Monthly trial volume
Rough show rate or rough no-show rate
Estimated value of one new student
Optional school name
```

The calculator should render a dynamic leakage waterfall:

```text
28 monthly trials
30 percent no-show estimate
8 likely missed trials
25 percent conservative recovery target
2 recoverable students
$3,321 estimated value per student
$6,642 estimated recovered opportunity
```

The result should be framed through loss aversion:

```text
Pacific Coast Jiu Jitsu may be leaving $6,642 in recoverable enrollment opportunity on the mat this month.
```

The CTA below the result should become specific:

```text
Seal These Leaks in Under 15 Minutes
```

The calculator should carry its values forward into onboarding:

- School name should pre-fill signup if provided.
- Trial volume should pre-fill Stage 4.
- Show/no-show estimate should seed the initial Enrollment Discipline Score.
- Estimated student value should pre-fill enrollment economics.
- The projected recovery range should appear again on the dashboard and success page.

This is a commitment device. The owner should feel they diagnosed their own leakage before MatBoss asks for account details.

### 5.2.2 Playbook-based entry paths

The landing and signup flow should also let the owner choose, or be assigned to, an onboarding playbook.

Recommended playbooks:

```text
Full Software Integration
Best for schools using Zen Planner, Mindbody, Kicksite, Gymdesk, PushPress, or another structured system.
```

```text
Email-Forwarding Quick Win
Best for schools whose trial requests arrive by email or website form.
```

```text
Spreadsheet or Manual Setup
Best for schools tracking trials in Google Sheets, Excel, staff texts, or paper.
```

```text
Assisted Setup
Best for owners who want MatBoss to help connect the system directly.
```

The selected playbook should change defaults throughout onboarding. A manual school should not be forced through an OAuth-first integration path. A Zen Planner school should not be shown email forwarding as the first option unless the integration risk score predicts friction.

### 5.3 Signup form fields

The architecture lists:

- Email
- Password
- Owner name

The perfect version can add one lightweight qualifying field without slowing down the user:

- School name

Recommended initial signup fields:

```text
Owner name
School name
Work email
Password
Confirm password
Terms checkbox
```

Optional smart calibration fields, if they can be shown without harming completion:

```text
Who handles trial follow-up today?
Solo owner
Small team
Dedicated staff

How should follow-up feel?
Conservative
Balanced
High-conversion focused
```

Do not ask for all school setup details yet. Save deeper profile questions for Stage 4.

If the owner entered a school name in the leakage calculator, MatBoss should run a public Places lookup and show a confirmable match:

```text
We found Pacific Coast Jiu Jitsu in San Diego.
Use this address and phone for setup?
```

This creates a "zero-input profile" path where the owner confirms public business data instead of typing basic fields later.

### 5.4 Signup copy

Header:

```text
Create your MatBoss Enrollment Engine account
```

Subheader:

```text
Set up automated trial reminders, no-show recovery, and enrollment follow-up without replacing your current school software.
```

Field helper text:

```text
Use the email where you want setup alerts, billing receipts, and enrollment recovery reports.
```

Button:

```text
Continue to Email Verification
```

Trust note:

```text
Setup usually takes 10 to 20 minutes. If your current software connection takes longer, your account will still be saved and MatBoss will give you a fallback setup path.
```

### 5.5 Client-side validation

Validation should be fast, calm, and specific.

Owner name:

- Required.
- Minimum 2 characters.
- Allow spaces, apostrophes, hyphens, and periods.

School name:

- Required.
- Minimum 2 characters.
- Maximum 120 characters.

Email:

- Required.
- Must be a valid email format.
- Trim whitespace.
- Lowercase before submission.

Password:

- Required.
- Minimum 12 characters.
- Must include at least one uppercase letter, one lowercase letter, one number, and one symbol.
- Must not contain the email local-part.
- Must not be in a common password list if feasible.

Terms:

- Required.
- Terms and privacy links should open in a new tab or modal.

Example validation messages:

```text
Enter the email address where setup and billing messages should be sent.
```

```text
Use at least 12 characters. Avoid school names, owner names, or obvious passwords.
```

```text
Confirm that you accept the MatBoss Terms and Privacy Policy before continuing.
```

### 5.6 Backend behavior

The Auth Service and User Creation API should:

- Accept a `POST /users` or equivalent signup request.
- Normalize email.
- Check for an existing account.
- Hash the password with a strong password hashing algorithm.
- Create a pending user record.
- Issue a short-lived onboarding session token.
- Trigger OTP creation for email verification.
- Rate-limit attempts per IP and per email.
- Log signup attempts without storing raw passwords.
- Store leakage calculator inputs as pre-account diagnostic data when available.
- Create or update an onboarding intelligence profile.
- Run public school lookup from school name when allowed.
- Assign initial owner persona and setup playbook.
- Estimate early activation risk and integration route.

Recommended signup states:

```text
PENDING_EMAIL_VERIFICATION
EMAIL_VERIFIED
PROFILE_STARTED
PROFILE_COMPLETE
INTEGRATION_PENDING
INTEGRATION_CONNECTED
AUTOMATION_CONFIGURED
AUTOMATION_ACTIVE
ONBOARDING_COMPLETE
```

Recommended intelligence states:

```text
DIAGNOSTIC_STARTED
LEAKAGE_ESTIMATED
PLAYBOOK_SELECTED
PUBLIC_PROFILE_MATCHED
PERSONA_CALIBRATED
ROUTE_RECOMMENDED
```

### 5.7 Database writes

Initial `users` record:

```text
user_id
email
password_hash
owner_name
school_name_initial
role = OWNER
email_verified_at = null
onboarding_status = PENDING_EMAIL_VERIFICATION
created_at
updated_at
last_login_at = null
signup_source
utm_source
utm_medium
utm_campaign
ip_hash
owner_persona
follow_up_style_preference
selected_playbook
```

The architecture lists:

```text
INSERT: user_id, email, password_hash, created_at
```

The perfect process should expand this with onboarding status and source attribution so the team can analyze which acquisition path produces activated schools.

Recommended pre-account diagnostic record:

```text
diagnostic_id
anonymous_session_id
user_id = null until signup
school_name_input
monthly_trial_volume
show_rate_estimate
no_show_rate_estimate
estimated_student_value_cents
estimated_leakage_cents
estimated_recovered_opportunity_low_cents
estimated_recovered_opportunity_high_cents
cta_clicked
created_at
converted_at
```

Recommended onboarding intelligence record created at signup:

```text
onboarding_intelligence_id
user_id
school_id = null until profile exists
selected_playbook
owner_persona
follow_up_style_preference
complexity_score
activation_risk_score
integration_risk_score
recommended_route
estimated_time_to_activation_minutes
estimated_time_to_first_recovered_opportunity_days
created_at
updated_at
```

### 5.8 Failure states

Duplicate email:

```text
An account already exists for this email. Sign in to continue setup, or reset your password.
```

Weak password:

```text
Use a stronger password so your school and billing data stay protected.
```

Rate limited:

```text
Too many signup attempts. Wait a few minutes before trying again.
```

Server error:

```text
We could not create the account. Your payment has not been charged. Try again or contact support.
```

### 5.9 Metrics

Track:

- Landing page CTA click rate.
- Leakage calculator start rate.
- Leakage calculator completion rate.
- Calculator-to-signup conversion rate.
- Pre-filled signup acceptance rate.
- Playbook selection distribution.
- Persona calibration completion rate.
- Signup form start rate.
- Signup completion rate.
- Client-side validation error rate.
- Duplicate account rate.
- Signup API error rate.
- Time from landing page view to user creation.
- Signup source.
- Device type.

Important funnel events:

```text
landing_cta_clicked
leakage_calculator_started
leakage_calculator_completed
leakage_projection_generated
playbook_selected
public_school_match_confirmed
persona_calibration_completed
signup_started
signup_validation_failed
signup_submitted
user_created
otp_generated
```

### 5.10 Perfect example

An owner named Daniel runs a BJJ academy in San Diego. He clicks "Start Enrollment System Setup." The signup page says MatBoss will connect to his existing software and activate trial recovery automation. He enters:

```text
Owner name: Daniel Reyes
School name: Pacific Coast Jiu Jitsu
Email: daniel@pacificcoastbjj.com
Password: [strong password]
```

The account is created with `onboarding_status = PENDING_EMAIL_VERIFICATION`. An OTP is generated, and Daniel lands on the verification screen immediately.

## 6. Stage 2: Email Verification

### 6.1 Stage objective

Email verification confirms the owner controls the email address before MatBoss creates billing records, stores school data, or allows integration credentials.

This stage must be fast and should not feel like a blocker.

### 6.2 Frontend experience

The architecture specifies:

- Enter OTP.
- Resend option.
- Timer.
- 30-minute expiry.

Recommended UI:

```text
Check your email

We sent a 6-digit code to daniel@pacificcoastbjj.com.
Enter it below to continue setting up your enrollment automation.

[ _ _ _ _ _ _ ]

Code expires in 29:41

Resend code
Change email
```

The input should:

- Auto-focus.
- Accept pasted codes.
- Strip spaces and hyphens.
- Auto-submit when six digits are entered.
- Show a clear timer.
- Allow resend after a short delay.

### 6.3 OTP email

Subject:

```text
Your MatBoss verification code
```

Email body:

```text
Your MatBoss verification code is:

482913

This code expires in 30 minutes.

You are verifying the email used to set up enrollment automation for your martial arts school. If you did not request this, ignore this email.
```

The email should also include:

- School name if available.
- Support contact.
- Security note.
- Link fallback if code entry fails.

### 6.4 Backend behavior

The OTP Service should:

- Generate a 6-digit numeric code.
- Store only a hashed version of the code.
- Set `expires_at` 30 minutes after creation.
- Store attempt count.
- Store resend count.
- Invalidate previous unused OTPs when a new one is generated.
- Rate-limit verification attempts.
- Mark email as verified on success.
- Update onboarding status to `EMAIL_VERIFIED`.

The Email Queue should:

- Send OTP email asynchronously.
- Retry transient delivery failures.
- Track provider delivery status.
- Store webhook confirmation if available.
- Alert if email delivery repeatedly fails.

### 6.5 Database writes

Initial OTP record:

```text
otp_id
user_id
token_hash
expires_at
attempts = 0
resend_count = 0
status = ACTIVE
created_at
verified_at = null
invalidated_at = null
```

On successful verification:

```text
users.email_verified_at = current timestamp
users.onboarding_status = EMAIL_VERIFIED
otp_tokens.status = VERIFIED
otp_tokens.verified_at = current timestamp
```

### 6.6 Failure states

Incorrect code:

```text
That code is not correct. Check the latest email from MatBoss and try again.
```

Expired code:

```text
That code expired. Send a new code to continue.
```

Too many attempts:

```text
Too many incorrect attempts. Send a new code or contact support.
```

Email not delivered:

```text
If the code has not arrived, check spam or send a new code. You can also change the email address if it was typed incorrectly.
```

### 6.7 Metrics

Track:

- OTP generated.
- OTP email queued.
- OTP email delivered.
- OTP email bounced.
- Verification success rate.
- Average time to verify.
- Resend rate.
- Attempt failure rate.
- Verification abandonment rate.

Events:

```text
otp_email_sent
otp_email_delivered
otp_verification_started
otp_verification_failed
otp_verified
otp_resend_requested
```

### 6.8 Perfect example

Daniel receives the code, pastes `482913`, and is verified in three seconds. The UI immediately transitions to account setup. The database records `verified_at`, and MatBoss now allows billing and deeper profile setup.

## 7. Stage 3: Account Setup

### 7.1 Stage objective

Account setup converts the verified owner into an active customer or trial-configured account, depending on the offer strategy. It collects billing details, plan selection, and terms acceptance.

The current repository includes Stripe subscription/payment logic for:

```text
Setup fee: $119
First month: $197
Total initial payment: $316
```

The perfect onboarding process should support this current offer while staying flexible for future tiering.

### 7.2 Recommended account setup structure

The stage should have three substeps:

1. Confirm plan.
2. Enter billing information.
3. Review terms and activate setup.

The screen should clearly separate:

- What the owner pays today.
- What the recurring monthly subscription will be.
- What MatBoss will do after payment.

### 7.3 Plan presentation

If MatBoss has one primary offer, do not create fake complexity. The recommended card should be:

```text
MatBoss Enrollment Engine

$119 setup + $197/month

Includes:
- Trial booking automation
- Reminder sequence
- No-show recovery sequence
- Enrollment follow-up sequence
- Dashboard and recovered revenue reporting
- Setup support for your current school software
```

If future tiers are introduced, the onboarding should default to the recommended plan and avoid forcing the owner to compare too many options.

Future tier examples:

```text
Launch
For one-location schools that need trial reminders and basic no-show recovery.
```

```text
Growth
For schools with steady trial volume that need advanced enrollment follow-up and staff alerts.
```

```text
Multi-School
For owners managing more than one location.
```

### 7.4 Billing copy

Header:

```text
Activate your enrollment system
```

Subheader:

```text
Your first payment covers setup and the first month. After activation, MatBoss runs your trial reminders, no-show recovery, and enrollment follow-up automatically.
```

Payment summary:

```text
Due today
$119 setup
$197 first month
$316 total

Monthly after first month
$197/month
```

Trust note:

```text
You are not replacing Zen Planner, Mindbody, Kicksite, Gymdesk, PushPress, or your current booking tool. MatBoss connects to your existing flow and automates the follow-up layer.
```

### 7.5 Billing form fields

Recommended required fields:

- Billing name.
- Billing email.
- Phone.
- Billing address if required by Stripe/tax.
- Payment method.
- Agreement checkbox.

Pre-fill from signup:

- Owner name.
- Email.
- School name in Stripe metadata.

Recommended optional fields:

- Billing contact if different from owner.
- Referral source.
- Tax ID if needed later.

### 7.6 Terms acceptance

The terms checkbox should be specific:

```text
I agree to the MatBoss Terms of Service and authorize MatBoss to charge the setup fee, first month, and recurring monthly subscription shown above.
```

Do not hide billing commitments behind vague language.

### 7.7 Backend behavior

The Billing Service should:

- Create or reuse a Stripe customer.
- Store Stripe customer ID.
- Create PaymentIntent or Checkout Session for setup plus first month.
- Create subscription after successful first payment if that is the webhook-based design.
- Attach payment method for future monthly billing where supported.
- Store price ID, setup fee, first month, and plan metadata.
- Handle asynchronous Stripe webhooks.
- Mark subscription state accurately.
- Block automation activation if payment is required and failed.
- Allow support override for manually approved accounts.

Recommended billing states:

```text
BILLING_NOT_STARTED
BILLING_STARTED
PAYMENT_ACTION_REQUIRED
PAYMENT_FAILED
PAYMENT_SUCCEEDED
SUBSCRIPTION_PENDING
SUBSCRIPTION_ACTIVE
SUBSCRIPTION_PAST_DUE
SUBSCRIPTION_CANCELED
```

### 7.8 Database writes

The architecture lists:

```text
subscriptions table
INSERT: user_id, tier, stripe_id, status, billing_cycle

users table
UPDATE: subscription_id, verified_at
```

Recommended expanded subscription record:

```text
subscription_id
user_id
school_id = null until school profile exists
stripe_customer_id
stripe_subscription_id
stripe_payment_intent_id
stripe_price_id
plan_code
tier
setup_fee_cents
first_month_cents
currency = USD
billing_cycle = MONTHLY
status
trial_ends_at = null unless used
current_period_start
current_period_end
created_at
updated_at
activated_at
canceled_at
last_payment_error
```

Update user:

```text
users.subscription_id = created subscription id
users.onboarding_status = ACCOUNT_SETUP_COMPLETE
```

### 7.9 Payment failure states

Card declined:

```text
The payment was declined. Try another payment method or contact your bank.
```

3D Secure required:

```text
Your bank needs one more verification step before MatBoss can activate your account.
```

Network failure:

```text
The payment form lost connection. Your account is saved. Refresh this page and continue.
```

Webhook delay:

```text
Payment received. We are confirming the subscription with Stripe. This usually takes a few seconds.
```

### 7.10 Events and metrics

Track:

- Plan viewed.
- Billing form started.
- Payment method entered.
- Payment submitted.
- Payment succeeded.
- Payment failed.
- Subscription created.
- Subscription webhook delayed.
- Terms accepted.
- Time from email verification to payment completion.

Events:

```text
account_setup_started
plan_selected
billing_started
payment_submitted
payment_failed
payment_succeeded
subscription_created
account_setup_completed
```

### 7.11 Perfect example

Daniel sees one recommended offer: MatBoss Enrollment Engine for $119 setup plus $197/month. The payment summary is clear. Stripe processes the $316 initial payment. The webhook creates the subscription, and MatBoss marks the account as `ACCOUNT_SETUP_COMPLETE`. Daniel is moved into the school profile form.

## 8. Stage 4: School Profile

### 8.1 Stage objective

The school profile stage collects the operational facts MatBoss needs to personalize automation.

This stage must feel like a professional diagnosis, not a generic profile form. The owner should understand that each answer improves the enrollment system.

### 8.2 Frontend experience

The architecture specifies:

- Dojo name.
- Location.
- Phone.
- Classes offered.
- Auto-save.

The perfect version should group questions into sections:

1. School identity.
2. Location and contact.
3. Current software.
4. Trial class structure.
5. Enrollment economics.
6. Staff routing.

The form should auto-save every few seconds and whenever the owner leaves a field.

The smart version should also behave like a diagnostic console. As fields are confirmed, the sidebar should update:

```text
Revenue Leakage Meter
Enrollment Discipline Score
Data Confidence Score
Estimated Time to First Recovered Opportunity
Recommended Setup Path
```

The owner should understand that every confirmed detail either reduces setup friction, increases automation accuracy, or improves the projected recovery model.

### 8.2.1 Zero-input school profile and website intelligence

Stage 4 should not start from a blank form if MatBoss can infer public facts safely. The owner should enter or confirm a website URL and school name, then MatBoss should use public business sources to suggest profile values.

Inputs MatBoss can use:

```text
School name from signup
School website URL
Google Places or Maps business result
Website title and metadata
Visible phone numbers
Address snippets
Schema.org LocalBusiness data
Embedded booking widget URLs
Known provider scripts and iframe domains
Social profile links
```

Fields MatBoss should suggest:

```text
School display name
Main phone
Street address
City
State
ZIP
Timezone
Primary discipline
Website
Current booking or school-management software
Likely integration provider
```

Detected software examples:

```text
zenplanner.com widget -> suggest Zen Planner
mindbodyonline.com widget -> suggest Mindbody
kicksite.net forms -> suggest Kicksite
gymdesk.com embeds -> suggest Gymdesk
pushpress.com checkout or lead forms -> suggest PushPress
calendly.com booking links -> suggest Calendar or email-forwarding path
```

The UI should show every inferred value as a confirmation, not an invisible overwrite:

```text
We found these details on your website. Confirm what is correct.

Phone: 619-555-0100
Address: 1234 Garnet Ave, San Diego, CA
Detected booking tool: Zen Planner
Primary discipline: Brazilian Jiu Jitsu
```

If confidence is low, the UI should say so:

```text
MatBoss found a booking link, but it could not identify the provider with high confidence. Choose the source where trial bookings appear.
```

This turns profile setup into proof that MatBoss understands martial arts school infrastructure.

### 8.3 School identity fields

Required:

```text
School name
Primary discipline
Owner name
Main website
```

Discipline options:

```text
Brazilian Jiu Jitsu
Karate
Taekwondo
MMA
Muay Thai
Judo
Boxing
Kickboxing
Mixed martial arts school
Other
```

Example:

```text
School name: Pacific Coast Jiu Jitsu
Primary discipline: Brazilian Jiu Jitsu
Website: https://pacificcoastbjj.example
```

### 8.3.1 Goal-linked narrative

The profile should capture one emotional and one numeric definition of success. These should be reused in the dashboard, 7-day review, 30-day review, and success emails.

Questions:

```text
In one sentence, what do you want MatBoss to achieve in the next 30 days?
```

```text
How many new paid students would make MatBoss feel unquestionably worth it this month?
```

Examples:

```text
Goal: Stop losing kids' trial students when parents get busy.
Target: 4 new paid students this month.
```

```text
Goal: Make sure every adult BJJ trial gets a same-day follow-up.
Target: 3 new paid students this month.
```

Later report copy should reuse the owner's exact words:

```text
You said MatBoss should "stop losing kids' trial students when parents get busy." This week, MatBoss protected 6 kids' trial bookings and recovered 2 missed classes.
```

### 8.4 Location and contact fields

Required:

```text
Street address
City
State
ZIP
Main phone
Timezone
```

Default timezone for San Diego:

```text
America/Los_Angeles
```

Even if the user is currently outside California, the brand positioning and target geography are San Diego first. The product should not assume the browser timezone is the school timezone.

Recommended helper text:

```text
Use the timezone of the school location. MatBoss uses this for reminder timing and no-show recovery windows.
```

Location should be verified through a public map source when possible and optionally confirmed with device GPS only if the owner explicitly allows it. The school timezone must come from the school location, not the owner's current device location.

GPS confirmation copy:

```text
Use my current location only if I am at the school right now.
```

### 8.5 Current software fields

Required:

```text
What software currently handles your trial bookings?
```

Options:

```text
Zen Planner
Mindbody
Kicksite
Gymdesk
PushPress
Calendly
Google Calendar
Spreadsheet
Manual texting
Website form only
Other
```

Follow-up:

```text
Where do new trial requests first appear?
```

Options:

```text
Inside school management software
Email inbox
Google Calendar
CRM
Website form notification
Staff text message
Other
```

This helps MatBoss choose integration or fallback method.

### 8.5.1 Integration risk prediction during profile

The profile should calculate an integration risk score before Stage 5. Inputs include:

- Current software.
- Where new trial requests first appear.
- Whether the school uses structured software, website email forms, calendars, DMs, or spreadsheets.
- Trial volume.
- Public website scanner confidence.
- Whether the owner chose a playbook.
- Whether the owner has admin access to the current system.

Example routing messages:

```text
Fastest path: Zen Planner direct connection. MatBoss detected a Zen Planner booking widget and your trial volume is high enough to justify full sync now.
```

```text
Fastest path: Email forwarding first. Schools with website-form trial requests usually get live faster by forwarding booking emails, then connecting deeper software later.
```

```text
Fastest path: Hosted MatBoss trial form. Your current process appears manual, so MatBoss can protect new trials immediately while the full system is organized.
```

Fallback paths should be framed as recommended paths when they are the fastest route to activation.

### 8.6 Trial class structure fields

Required:

```text
How many trial classes do you book per month?
How long is a standard trial period?
Which classes can trial students attend?
Do trial students book a specific class time?
Do you currently send reminders before trial class?
What happens if they miss the trial?
```

Recommended options for monthly trial volume:

```text
0 to 5
6 to 10
11 to 20
21 to 40
41 to 75
76+
```

Recommended trial duration:

```text
Single intro class
3-day trial
7-day trial
14-day trial
30-day trial
Custom
```

### 8.7 Enrollment economics fields

Required:

```text
Average monthly membership price
Average enrollment fee
Estimated average student lifetime
```

If the owner does not know lifetime value, ask simpler:

```text
How long does an average student stay?
```

Options:

```text
Less than 6 months
6 to 12 months
12 to 24 months
24+ months
Not sure
```

MatBoss can estimate lifetime value from those answers.

Example:

```text
Average monthly membership: $179
Enrollment fee: $99
Average student lifetime: 18 months
Estimated value of one student: $3,321
```

This turns the profile into immediate revenue math.

### 8.7.1 Real-time Revenue Leakage Meter

The enrollment economics section should render a persistent sidebar calculation as the owner enters trial volume, show rate, no-show estimate, membership price, enrollment fee, and student lifetime.

The meter should show:

```text
Current monthly trial volume
Estimated no-shows
Estimated unrecovered opportunities
Average student value
Estimated monthly leakage
Conservative recovery range
Recovered opportunity if MatBoss activates today
```

Example:

```text
Revenue Leakage Meter

28 trials/month
30 percent estimated no-show rate
8 likely missed trials
2 to 3 recoverable opportunities
$3,321 estimated value per student
$6,642 to $9,963 projected recovered opportunity this month
```

The meter should visually "lock in" more of the opportunity as setup progresses:

```text
Profile complete: 25 percent of recovery path locked
Trial source connected: 55 percent locked
Workflow active: 80 percent locked
First trial protected: 100 percent active for live opportunities
```

The number must be labeled as estimated opportunity, not guaranteed revenue.

### 8.7.2 Enrollment Discipline Score during onboarding

MatBoss should calculate a preliminary Enrollment Discipline Score as soon as the profile has enough diagnostic data. This score should not wait for the mature dashboard.

Inputs:

```text
Trial volume
Show/no-show estimate
Current reminder process
Current no-show response time
Post-trial follow-up speed
Staff ownership clarity
Data completeness
Integration readiness
```

Example:

```text
Enrollment Discipline Score: 34/100

Largest leaks:
- Manual follow-up after missed trial classes.
- No structured no-show recovery inside the first 4 hours.
- Trial contact records are missing phone numbers too often.
```

The UI should frame upcoming steps as the fix:

```text
Connecting your trial source and activating no-show recovery should move this score from 34 to an estimated 61 before the first weekly review.
```

This makes profile questions feel like diagnosis, not busywork.

### 8.7.3 Data Confidence Score

Data quality should be made visible during onboarding because automation is bounded by input quality.

Data Confidence Score inputs:

- Percent of trial leads with phone numbers.
- Percent with email addresses.
- Percent with class date and time.
- Percent with reliable attendance or status.
- Percent with source or program interest.
- Integration health.
- Duplicate rate.

Example:

```text
Data Confidence: 72%

Strong:
- 94 percent of trial leads have email addresses.
- Class times are present for upcoming trials.

Needs attention:
- 18 percent of imported trial leads are missing phone numbers.
- No-show status is not reliably marked in the source system.
```

The score protects trust. If automation underperforms because data is incomplete, MatBoss can show the owner what to fix.

### 8.7.4 AI-assisted Enrollment Story

After the owner confirms discipline, trial volume, current software, and economics, MatBoss should generate a short "Your School's Enrollment Reality" summary for approval.

Example:

```text
Pacific Coast Jiu Jitsu books about 28 trial classes per month. With an estimated 30 percent no-show rate, 8 to 9 trial students may miss class before the enrollment conversation starts. Because one student is worth roughly $3,321 over 18 months, even two recovered trial opportunities can materially cover MatBoss. Your largest current leak is delayed no-show follow-up, so the first automation target is contact within 15 minutes of a missed trial.
```

The owner can approve, edit, or regenerate it. The approved summary should appear later in:

- Dashboard onboarding.
- Success page.
- First 7-day report.
- First 30-day report.
- Assisted setup internal notes.
- AI copy personalization context.

This gives MatBoss a precise, owner-specific narrative anchor.

### 8.8 Staff routing fields

Required:

```text
Who should receive owner/staff alerts?
```

Fields:

```text
Name
Role
Email
Phone
Alert types
```

Alert type options:

```text
New trial booked
Trial no-show
Trial rebooked
Trial completed
Enrollment follow-up needed
Integration issue
Weekly report
```

Example:

```text
Name: Daniel Reyes
Role: Owner
Phone: 619-555-0100
Alerts: No-show, rebooked, weekly report
```

### 8.8.1 Persona and staff model calibration

The profile should refine the initial persona captured at signup:

```text
Solo operator
Owner handles all follow-up and needs maximum automation with minimal decisions.
```

```text
Small team
One to three staff members share trial follow-up and need clear ownership alerts.
```

```text
Multi-staff
Staff own daily follow-up while owner monitors score, reports, and escalations.
```

This should adapt:

- Staff alert defaults.
- Workflow escalation timing.
- Dashboard default view.
- Success page next actions.
- Momentum emails.
- Internal support priority.

The owner should also choose follow-up intensity:

```text
Conservative
Balanced
High-conversion focused
```

This adjusts message tone, retry frequency, and human escalation timing so owners do not disable automations later because the system feels too timid or too aggressive.

### 8.8.2 Risk-based dynamic questioning

The profile should ask fewer questions when the school is simple and more questions when additional configuration materially improves results.

Low-complexity path:

```text
0 to 10 trials/month
One trial type
One location
Owner handles follow-up
Simple software or email form
```

Ask only the fields needed to activate.

High-complexity path:

```text
40+ trials/month
Multiple disciplines or age groups
Multiple staff members
Multiple trial offers
Structured software integration
```

Ask additional questions about:

- Kids versus adult programs.
- Beginner versus advanced trial classes.
- Staff assignment rules.
- Program-specific message tone.
- Separate enrollment targets.
- Multi-location routing if needed.

High-impact accounts should be tagged for monitoring and internal outreach because extra setup quality can materially change recovered revenue.

### 8.9 Auto-save behavior

Auto-save should:

- Save after 800 to 1500ms of inactivity.
- Save on blur.
- Save before route transitions.
- Display "Saved" state.
- Display "Saving..." state.
- Display "Could not save" with retry.
- Maintain local draft if network fails.

Draft states:

```text
DRAFT_STARTED
DRAFT_SAVED
DRAFT_SAVE_FAILED
PROFILE_COMPLETE
```

### 8.10 Backend behavior

The School Profile Service should:

- Validate required fields.
- Normalize phone numbers.
- Validate address.
- Geo-index the school location.
- Store timezone explicitly.
- Link school to owner user.
- Compute early revenue leakage estimates.
- Create default settings for communication windows.
- Prevent duplicate school records for the same owner unless multi-location is enabled.
- Merge public lookup and website scanner suggestions with owner-confirmed fields.
- Generate the preliminary Enrollment Discipline Score.
- Generate the Data Confidence Score.
- Calculate the live Revenue Leakage Meter values.
- Generate the AI-assisted Enrollment Story.
- Estimate time-to-first-recovered-opportunity.
- Run integration risk prediction and route recommendation.
- Store owner goal, numeric success target, persona, and follow-up intensity.

### 8.11 Database writes

The architecture lists:

```text
schools table
INSERT: user_id, name, location, phone, classes, created_at
```

Recommended expanded school record:

```text
school_id
owner_user_id
name
discipline
website
phone
address_line_1
address_line_2
city
state
postal_code
country
timezone
latitude
longitude
current_software
trial_source
monthly_trial_volume
estimated_no_show_rate
average_membership_price_cents
enrollment_fee_cents
average_student_lifetime_months
owner_goal_statement
monthly_success_target_students
owner_persona
follow_up_style_preference
recommended_playbook
public_profile_confidence
website_scan_id
places_lookup_id
classes_offered_json
staff_alerts_json
profile_status
created_at
updated_at
completed_at
```

Recommended profile intelligence record:

```text
profile_intelligence_id
school_id
enrollment_discipline_score
data_confidence_score
estimated_monthly_leakage_cents
estimated_recovery_low_cents
estimated_recovery_high_cents
estimated_time_to_first_recovered_opportunity_days
integration_risk_score
recommended_integration_path
approved_enrollment_story
score_inputs_json
created_at
updated_at
```

Recommended website scan record:

```text
website_scan_id
school_id
website_url
status
detected_phone
detected_address
detected_disciplines_json
detected_booking_provider
detected_provider_confidence
detected_widgets_json
detected_social_links_json
raw_findings_summary
created_at
```

### 8.12 Failure states

Invalid phone:

```text
Enter the phone number staff or prospects already recognize for your school.
```

Invalid address:

```text
We could not validate that school address. You can still continue, but review the timezone before activating reminders.
```

Auto-save failure:

```text
Your changes are stored on this device but were not saved to MatBoss yet. Check your connection and retry.
```

### 8.13 Metrics

Track:

- Profile started.
- Profile auto-save success rate.
- Required field completion rate.
- Public profile lookup success rate.
- Website scan success rate.
- Suggested field acceptance rate.
- Current software distribution.
- Trial volume distribution.
- Revenue Leakage Meter viewed.
- Enrollment Discipline Score generated.
- Data Confidence Score generated.
- Enrollment Story approved.
- Owner goal captured.
- Persona calibrated.
- Risk-based branch used.
- Profile completion rate.
- Time from account setup to profile completion.

Events:

```text
school_profile_started
public_profile_lookup_started
public_profile_lookup_confirmed
website_scan_started
website_scan_completed
website_provider_detected
school_profile_autosaved
school_profile_autosave_failed
revenue_leakage_meter_updated
enrollment_discipline_score_generated
data_confidence_score_generated
enrollment_story_generated
enrollment_story_approved
owner_goal_captured
persona_profile_confirmed
school_profile_completed
school_revenue_estimate_generated
```

### 8.14 Perfect example

Daniel completes the profile:

```text
School: Pacific Coast Jiu Jitsu
Discipline: Brazilian Jiu Jitsu
Location: San Diego, CA
Current software: Zen Planner
Monthly trials: 21 to 40
Trial type: 7-day trial
Average membership: $179/month
Enrollment fee: $99
Average lifetime: 18 months
```

MatBoss estimates that one recovered student is worth about $3,321 before retention variation. The UI explains that even one recovered enrollment can materially cover the system cost.

The smart profile also generates:

```text
Enrollment Discipline Score: 34/100
Data Confidence Score: 78%
Recommended path: Zen Planner direct connection
Estimated time to first recovered opportunity: 3.2 days
Goal: Recover at least 4 missed kids' trial opportunities this month
```

## 9. Stage 5: Integration

### 9.1 Stage objective

The integration stage connects MatBoss to the place where trial data already exists.

This is the highest-risk onboarding step because integration failure can stop activation. The perfect process provides multiple paths, explains why connection matters, and gives fallback options.

The smart version should treat integration as a routing problem, not a pass/fail screen. By the time the owner arrives here, MatBoss should already know the likely fastest path from the playbook, website scan, current software answer, trial source answer, public provider detection, and integration risk score.

### 9.2 Core integration message

The screen should open with:

```text
Connect the system that already receives your trial bookings.

MatBoss will not replace it. MatBoss reads the trial events, detects follow-up moments, and activates reminders, no-show recovery, and enrollment follow-up.
```

### 9.3 Supported integration types

The architecture mentions:

- OAuth flow.
- API key entry.
- Connection test.
- Zen Planner.
- Mindbody.
- 12+ integrations.

The perfect connector should support:

```text
OAuth connection
API key connection
Webhook connection
Calendar connection
Email parsing
CSV import
Manual hosted MatBoss form
Assisted setup
```

This prevents the onboarding from collapsing if a provider does not offer clean OAuth.

### 9.3.1 Predictive integration routing

Before the owner chooses a connector manually, MatBoss should show the recommended path:

```text
Recommended path: Zen Planner direct connection
Reason: Your website uses a Zen Planner booking widget and you reported 28 monthly trials.
Estimated setup time: 4 minutes
```

or:

```text
Recommended path: Email-forwarding quick win
Reason: Your trial requests appear to arrive from a website form, not a structured school-management integration.
Estimated setup time: 2 minutes
```

or:

```text
Recommended path: Hosted MatBoss trial form
Reason: Your current trial process is manual. This gets new trials protected today while assisted setup organizes historical records.
Estimated setup time: 3 minutes
```

Risk scoring should consider:

- Provider selected.
- Provider detected from website.
- Whether the owner has admin permission.
- Trial data location.
- Contact data completeness.
- Software-specific known friction.
- Trial volume.
- Whether fallback activation is faster than full integration.

Fallbacks should be renamed in the UI as activation paths:

```text
Fastest path
Full data path
Assisted path
Temporary intake path
```

This prevents owners from feeling that email forwarding, CSV import, or hosted forms are inferior. If one of those gets the school live fastest, MatBoss should say so clearly.

### 9.4 Integration provider cards

Recommended provider cards:

```text
Zen Planner
Best if your trials are booked or managed in Zen Planner.
Connection method: API or assisted credentials depending on account permissions.
```

```text
Mindbody
Best if trial appointments, intro offers, or leads are managed in Mindbody.
Connection method: OAuth or API credentials depending on account setup.
```

```text
Kicksite
Best if your martial arts leads and prospects are tracked in Kicksite.
Connection method: API, export, or email parser fallback.
```

```text
Gymdesk
Best if you manage leads, trials, and members in Gymdesk.
Connection method: API, webhook, or CSV fallback.
```

```text
Manual or Other
Use this if your trial requests arrive by email, website form, spreadsheet, DMs, or staff text.
MatBoss can still activate a fallback workflow.
```

### 9.4.1 Activation guarantee and white-glove escape hatch

The integration screen should carry a calm but strong activation guarantee:

```text
We will get your trial recovery system live within 48 hours or refund the setup fee.
```

This guarantee should be tied to assisted setup conditions and should not imply impossible provider access. The operational promise is that MatBoss will get at least one viable trial intake path and one workflow live, even if the full provider connector needs more time.

If the owner selects assisted setup, fails connection twice, or remains on the integration screen for more than 4 minutes without a successful connection, MatBoss should trigger a friction intervention.

Friction trigger examples:

```text
This connector can be annoying the first time. Want MatBoss to finish setup with you?
```

```text
You can skip Zen Planner for now and turn on email forwarding in 2 minutes. MatBoss will still protect new trials today.
```

```text
Text me setup help
```

The friction trigger should offer:

- Concierge chat.
- SMS setup help.
- Assisted setup booking.
- Switch to recommended fallback.
- Copy provider-specific instructions.

If assisted setup is chosen, MatBoss should auto-create an internal ticket with all collected context:

```text
School name
Owner contact
Current software
Trial source
Website scan findings
Integration errors
Recommended fallback
Trial volume
Revenue leakage estimate
Owner goal
Suggested MatBoss specialist or support queue based on school type and software
```

### 9.5 OAuth flow

Steps:

1. Owner selects provider.
2. MatBoss redirects to provider authorization.
3. Owner approves access.
4. Provider redirects back to MatBoss.
5. Backend stores access token encrypted.
6. Backend tests data access.
7. Backend pulls a small sample of recent trial records.
8. Owner confirms field mapping.
9. Integration status becomes connected.

### 9.6 API key flow

Steps:

1. Owner selects provider.
2. UI shows exact instructions to find API key.
3. Owner enters API key.
4. Backend encrypts key before storage.
5. Backend tests authentication.
6. Backend pulls sample records.
7. Owner confirms mapping.

Example helper copy:

```text
Paste the API key from your current school software. MatBoss encrypts this credential and uses it only to read trial and enrollment events needed for automation.
```

### 9.7 Email parser fallback

If a school cannot connect through API or OAuth, MatBoss should generate a unique forwarding address:

```text
pacific-coast-jiu-jitsu@intake.matboss.online
```

The owner can forward trial booking notification emails to that address.

The parser extracts:

- Prospect name.
- Prospect email.
- Prospect phone.
- Trial class date.
- Trial class time.
- Class type.
- Source.

The UI should provide provider-specific forwarding instructions.

The parser should be AI-assisted where deterministic templates fail. It should classify and extract trial details from messy website-form emails, forwarded staff messages, and inconsistent notifications while still requiring confidence thresholds.

Extraction confidence example:

```text
Student name: Maya Thompson, 96 percent confidence
Parent phone: 619-555-0100, 92 percent confidence
Preferred class: Kids BJJ, 81 percent confidence
Trial date: Tuesday 5:30 PM, 76 percent confidence, needs confirmation
```

Low-confidence fields should become staff actions instead of silently powering automation.

### 9.8 CSV fallback

If the owner has trial data in a spreadsheet, MatBoss should support CSV upload with field mapping.

Required columns:

```text
Prospect name
Phone or email
Trial date
Trial status
```

Recommended columns:

```text
Source
Class type
Parent name
Membership interest
Staff owner
Notes
```

CSV import should be treated as a temporary bridge, not the ideal ongoing setup.

### 9.9 Hosted MatBoss form fallback

If the school has no usable integration, MatBoss should offer a hosted form:

```text
Use MatBoss Trial Intake Form
```

This form can be embedded or linked from the school's website. It captures trial leads directly into MatBoss until the deeper integration is complete.

Fields:

```text
Student name
Parent name if minor
Email
Phone
Preferred class
Preferred day/time
Age
Experience level
How did you hear about us?
```

### 9.10 Connection test

The connection test should show:

```text
Authentication: Passed
Recent trial records: 18 found
Required fields: 5 of 5 mapped
Upcoming trial classes: 7 found
Last sync: Just now
```

If something fails:

```text
Authentication: Passed
Trial records: Not found
Recommended fix: Choose where your trial bookings are stored, or use email forwarding.
```

### 9.10.1 Shadow Sync testing

After a direct integration, CSV import, calendar connection, or email parser has enough recent data, MatBoss should run a Shadow Sync before live automation activation.

Shadow Sync looks back 7 to 14 days and answers:

```text
What trial bookings happened?
Who showed?
Who missed?
Who was contacted late or not at all?
What would MatBoss have sent?
Which opportunities would have been protected?
```

Example Shadow Sync result:

```text
Last 14 days

17 trial bookings found
6 no-shows detected
4 no-shows had no same-day follow-up
3 would have received a recovery message within 15 minutes
2 high-value opportunities should have received owner escalation
Estimated missed opportunity: $6,642 to $9,963
```

The UI should show a timeline of actual historical moments:

```text
Tuesday 5:30 PM: Maya Thompson missed Kids BJJ trial.
MatBoss would have sent: "We missed you at class today. Want us to hold another spot this week?"
Owner alert would have fired after 2 ignored messages.
```

This proves value before the first live message and creates a safe pre-activation review. It must be read-only and should not contact historical leads unless the owner explicitly starts a reactivation workflow.

### 9.11 Field mapping

MatBoss must map external fields into canonical internal fields.

Canonical prospect fields:

```text
external_id
first_name
last_name
student_name
parent_name
email
phone
age
discipline_interest
source
notes
```

Canonical trial fields:

```text
trial_id
prospect_id
school_id
scheduled_start_at
scheduled_end_at
class_name
status
assigned_staff
created_at_source
updated_at_source
```

Canonical status values:

```text
BOOKED
CONFIRMED
REMINDER_SENT
SHOWED
NO_SHOW
REBOOKED
ENROLLED
LOST
UNKNOWN
```

### 9.12 Backend behavior

The Integration Orchestrator should:

- Manage provider-specific connection flows.
- Encrypt credentials.
- Store provider metadata.
- Run connection tests.
- Trigger initial sync.
- Create sync logs.
- Normalize records.
- Detect duplicates.
- Map provider fields to MatBoss fields.
- Schedule ongoing sync.
- Raise integration health alerts.
- Run predictive integration routing.
- Trigger friction intervention when integration stalls.
- Create assisted setup tickets with context.
- Run Shadow Sync for historical opportunity analysis.
- Store AI parser confidence for fallback sources.
- Update Data Confidence Score after initial sync.
- Feed the First Win Service with upcoming trials.

The API Connector should:

- Pull trial data.
- Pull prospect data.
- Pull enrollment status where available.
- Handle rate limits.
- Retry transient errors.
- Back off on provider failure.
- Log permanent errors clearly.

### 9.13 Database writes

The architecture lists:

```text
integrations table
INSERT: school_id, provider, api_key (encrypted), status, synced_at

sync_logs table
INSERT: integration_id, records_synced, last_sync, errors
```

Recommended expanded `integrations` record:

```text
integration_id
school_id
provider
connection_type
credential_encrypted
oauth_access_token_encrypted
oauth_refresh_token_encrypted
scopes
status
health_status
last_tested_at
last_synced_at
sync_frequency_minutes
field_mapping_json
recommended_path
integration_risk_score
activation_path_type
assisted_setup_ticket_id
created_at
updated_at
disabled_at
error_code
error_message
```

Recommended `sync_logs` record:

```text
sync_log_id
integration_id
school_id
sync_started_at
sync_finished_at
status
records_seen
records_created
records_updated
records_skipped
errors_json
provider_rate_limited
next_retry_at
```

Recommended `shadow_simulations` record:

```text
shadow_simulation_id
school_id
integration_id
lookback_days
status
trials_found
no_shows_found
late_followups_found
matboss_actions_simulated
estimated_missed_opportunity_low_cents
estimated_missed_opportunity_high_cents
created_at
completed_at
```

Recommended `simulation_events` record:

```text
simulation_event_id
shadow_simulation_id
trial_id
prospect_id
event_type
would_have_triggered_workflow
simulated_message
simulated_send_time
estimated_value_cents
confidence_score
created_at
```

### 9.14 Security requirements

Integration credentials must:

- Be encrypted at rest.
- Never be returned to the frontend after save.
- Be masked in UI.
- Be scoped to minimum required access where possible.
- Be rotatable.
- Be deletable.
- Be logged only as metadata, never raw secrets.

Access should be limited by role. Staff users should not be able to view credentials unless explicitly authorized.

### 9.15 Failure states

Invalid credentials:

```text
The connection was rejected. Check the API key or reconnect with the correct account permissions.
```

No trial data found:

```text
Connection succeeded, but MatBoss did not find trial records in this account. Choose where trial bookings are stored or use the forwarding fallback.
```

Provider outage:

```text
The provider is not responding right now. Your account is saved. MatBoss will retry automatically and you can continue with a temporary fallback.
```

Field mapping incomplete:

```text
MatBoss needs at least a name and phone or email to activate follow-up. Map the missing field or choose another intake source.
```

### 9.16 Metrics

Track:

- Integration provider selected.
- Recommended integration path viewed.
- Recommended path accepted.
- Recommended path overridden.
- Connection started.
- OAuth returned.
- API key submitted.
- Connection test passed.
- Connection test failed.
- Friction trigger shown.
- Concierge help requested.
- Assisted setup ticket created.
- Initial sync records found.
- Shadow Sync started.
- Shadow Sync completed.
- Historical missed opportunities shown.
- Field mapping completed.
- Fallback selected.
- AI parser confidence distribution.
- Assisted setup requested.

Events:

```text
integration_started
integration_recommended_path_viewed
integration_recommended_path_accepted
integration_recommended_path_overridden
integration_provider_selected
integration_credentials_submitted
integration_test_passed
integration_test_failed
integration_friction_triggered
integration_concierge_requested
assisted_setup_ticket_created
integration_initial_sync_started
integration_initial_sync_completed
shadow_sync_started
shadow_sync_completed
shadow_sync_opportunity_viewed
integration_fallback_selected
integration_connected
```

### 9.17 Perfect example

Daniel selects Zen Planner. He connects through the available method. MatBoss tests the connection and finds:

```text
23 recent prospect records
9 upcoming trial classes
4 no-shows in the last 14 days
```

MatBoss maps:

```text
Zen Planner prospect name -> MatBoss student_name
Zen Planner contact email -> MatBoss email
Zen Planner mobile phone -> MatBoss phone
Zen Planner appointment date -> MatBoss scheduled_start_at
Zen Planner appointment status -> MatBoss trial status
```

The owner sees "Connection healthy" and continues to automation.

Before continuing, Daniel also sees a Shadow Sync:

```text
In the last 14 days, Pacific Coast Jiu Jitsu had 4 missed trials. MatBoss would have contacted all 4 within 15 minutes and escalated 2 to owner follow-up. Estimated missed opportunity: $6,642.
```

This makes the automation stage feel like the obvious next step rather than another configuration screen.

## 10. Stage 6: Automation

### 10.1 Stage objective

The automation stage turns profile and integration data into live workflows.

The owner should not be asked to design complex automation logic from scratch. The perfect process gives them a recommended baseline, shows the sequence in plain English, and lets them make simple timing and copy adjustments.

The smart version should also make the invisible visible. Before the first real student receives a message, the owner should be able to watch a sandboxed Ghost Trial run through the exact configured workflow, review AI-personalized copy, and see how the first live trial will be protected.

### 10.2 Recommended workflow preset

Preset name:

```text
San Diego Trial Recovery Baseline
```

Preset description:

```text
A disciplined follow-up system for martial arts schools that book trial classes. It confirms the trial, sends reminders, recovers no-shows quickly, and follows up after class until the enrollment opportunity is resolved.
```

Included workflows:

1. New trial booked confirmation.
2. Trial reminder sequence.
3. No-show recovery sequence.
4. Trial completed enrollment follow-up.
5. Cold trial reactivation.
6. Owner/staff alert sequence.

### 10.2.1 Behavior-calibrated automation defaults

The preset should adapt to the owner's follow-up style and staff model rather than forcing one universal cadence.

Follow-up intensity defaults:

```text
Conservative
Fewer touches, warmer copy, earlier human review before aggressive reactivation.
```

```text
Balanced
Recommended default: disciplined reminders, clear no-show recovery, human escalation after two ignored attempts.
```

```text
High-conversion focused
Faster no-show recovery, more direct CTA language, stronger escalation for attended-but-not-enrolled trials.
```

Staff model defaults:

```text
Solo operator
Minimize manual tasks; send only high-value owner alerts.
```

```text
Small team
Assign staff actions by program, class time, or default staff owner.
```

```text
Multi-staff
Use staff queues, escalation deadlines, and owner oversight reports.
```

The UI should show what changed:

```text
Because you selected Balanced follow-up and Small team, MatBoss will send two automated no-show recovery messages before creating a staff action.
```

### 10.3 Workflow 1: New trial booked confirmation

Trigger:

```text
Trial status changes to BOOKED
```

Timing:

```text
Immediately after booking
```

SMS example:

```text
Hi Maya, you are booked for your trial class at Pacific Coast Jiu Jitsu on Tuesday at 5:30 PM. Reply YES to confirm or HELP if you need a different time.
```

Email example:

```text
Subject: Your trial class is booked

Hi Maya,

Your trial class at Pacific Coast Jiu Jitsu is booked for Tuesday at 5:30 PM.

Please arrive 10 minutes early. Wear comfortable athletic clothes and bring water.

If you need to reschedule, reply to this email or call the school at 619-555-0100.
```

Owner alert example:

```text
New trial booked: Maya Thompson, Tuesday 5:30 PM, Kids BJJ. Source: Website form.
```

### 10.4 Workflow 2: Trial reminder sequence

Trigger:

```text
Trial scheduled_start_at is approaching and trial status is BOOKED or CONFIRMED
```

Recommended reminder timing:

```text
24 hours before trial
3 hours before trial
30 minutes before trial
```

The exact timing should be smart by default. For San Diego schools, MatBoss should consider school location, class time, day of week, and common local travel friction when recommending reminder timing.

Traffic-aware timing examples:

```text
North County prospect, weekday 5:30 PM trial in central San Diego:
Add a 90-minute travel-aware reminder because rush-hour travel may exceed 40 minutes.
```

```text
Saturday morning kids' karate trial:
Keep the 30-minute reminder because travel pressure is lower and parents need same-day confirmation.
```

If precise student location is unavailable, MatBoss should use conservative school-level timing and avoid pretending to know more than it does.

24-hour SMS:

```text
Reminder: Maya's trial class at Pacific Coast Jiu Jitsu is tomorrow at 5:30 PM. Reply YES to confirm or RESCHEDULE if another time works better.
```

3-hour SMS:

```text
Maya's trial class is today at 5:30 PM. Please arrive 10 minutes early. Reply RESCHEDULE if you cannot make it.
```

30-minute SMS:

```text
Pacific Coast Jiu Jitsu trial starts in 30 minutes. We will see you soon.
```

### 10.5 Workflow 3: No-show recovery sequence

Trigger:

```text
Trial status changes to NO_SHOW
```

or:

```text
Trial scheduled_end_at passed and status is still BOOKED or CONFIRMED
```

Recommended timing:

```text
15 minutes after missed class
4 hours after missed class if no reply
Next morning if no reply
Owner alert after second failed contact
```

15-minute SMS:

```text
Hi Maya, we missed you at trial class today. No problem if something came up. Want us to hold a spot for another class this week?
```

4-hour SMS:

```text
Quick follow-up from Pacific Coast Jiu Jitsu. We can move Maya's trial to Wednesday or Thursday this week. Reply WED, THU, or HELP.
```

Next-morning SMS:

```text
Last check-in about Maya's trial class. If this week got busy, we can still help you pick a better time. Reply RESCHEDULE and we will send options.
```

Owner alert:

```text
No-show recovery needed: Maya Thompson missed Tuesday 5:30 PM and has not replied after two messages. Recommended action: personal call today.
```

### 10.6 Workflow 4: Trial completed enrollment follow-up

Trigger:

```text
Trial status changes to SHOWED or COMPLETED
```

Timing:

```text
1 hour after completed trial
24 hours after completed trial if not enrolled
48 hours after completed trial if not enrolled
```

1-hour SMS:

```text
Thanks for coming to Pacific Coast Jiu Jitsu today. If Maya enjoyed class, the next step is choosing a membership option. Want us to send the beginner schedule and enrollment details?
```

24-hour SMS:

```text
Following up from Maya's trial class. The best progress comes from starting while motivation is fresh. Would you like help choosing the right beginner class?
```

48-hour owner alert:

```text
Enrollment follow-up: Maya attended trial class 48 hours ago and has not enrolled. Recommended action: owner call or personal text.
```

### 10.7 Workflow 5: Cold trial reactivation

Trigger:

```text
Trial lead is older than 7 days, not enrolled, and not marked lost
```

SMS:

```text
Hi Maya, checking back from Pacific Coast Jiu Jitsu. If you are still considering martial arts, we can help you restart with a beginner-friendly class this week.
```

Email:

```text
Subject: Still interested in trying class?

Hi Maya,

If the original trial time did not work, we can help you choose a better beginner class.

The easiest next step is to reply with the day that works best: Monday, Tuesday, Wednesday, or Saturday.
```

### 10.8 Workflow 6: Staff alert sequence

Trigger examples:

```text
High-value lead booked
No-show without reply
Trial completed but not enrolled within 24 hours
Integration sync failed
Reply needs human answer
```

Owner alert tone should be blunt and useful:

```text
Enrollment opportunity at risk: Maya Thompson completed trial yesterday and has not enrolled. Call before 5 PM while interest is still fresh.
```

### 10.9 Workflow builder UI

The architecture mentions drag-and-drop. The perfect UI should support drag-and-drop later, but the onboarding path should use a simpler approval screen first.

Recommended layout:

```text
Your recommended enrollment automation

[1] Trial booked confirmation
Sends immediately after a prospect books.

[2] Trial reminders
Sends 24 hours, 3 hours, and 30 minutes before class.

[3] No-show recovery
Starts 15 minutes after a missed trial.

[4] Post-trial enrollment follow-up
Starts 1 hour after class if the student attended.

[5] Owner alerts
Notifies staff when human follow-up is needed.

[Customize Timing] [Preview Messages] [Activate Baseline]
```

### 10.10 Message customization

The owner should be able to customize:

- School display name.
- Reply-to phone.
- Reminder timing.
- Tone: direct, warm, parent-focused.
- Call-to-action words.
- Staff alert recipients.

The owner should not be encouraged to rewrite every message during onboarding. That increases abandonment.

Recommended prompt:

```text
You can edit message wording later. For now, confirm the baseline so MatBoss can begin protecting trial bookings immediately.
```

### 10.10.1 Brand-aware AI Copy Lab

Message preview should include a constrained Copy Lab. The owner can tune voice without rebuilding the workflow.

Inputs:

```text
School name
Primary discipline
Kids versus adult focus
Owner follow-up style
Website voice scan
Current message templates
Goal statement
```

Output modes:

```text
Recommended
More formal
More casual
Parent-focused
Adult BJJ direct
High-conversion focused
```

Example variants:

```text
Recommended:
Hi Maya, we missed you at Pacific Coast Jiu Jitsu today. No problem if something came up. Want us to hold a spot for another class this week?
```

```text
Parent-focused:
Hi, we missed Maya at kids' class today. We know family schedules get busy. Would you like us to move her trial to another beginner class this week?
```

```text
Adult BJJ direct:
We missed you on the mat today. Want to rebook your intro class for Wednesday or Thursday?
```

Copy Lab rules:

- The owner can choose a variant or edit a single headline line.
- Timing, compliance, quiet hours, opt-out behavior, and escalation logic stay locked unless explicitly opened.
- AI copy must preserve precise, calm MatBoss tone.
- Every generated message must be previewed before live use.
- The system must reject messages that remove required opt-out or consent language where required.

This addresses the owner's instinctive concern that automation will sound generic while keeping onboarding fast.

### 10.10.2 Ghost Trial sandbox test drive

Immediately after activating the baseline, MatBoss should offer:

```text
Test Your System
```

The test creates a synthetic lead and runs the configured workflow in compressed time. No real prospect is contacted.

Synthetic lead example:

```text
Student: Maya Thompson
Parent: Angela Thompson
Class: Kids BJJ beginner trial
Trial time: Tomorrow at 5:30 PM
Scenario: Books, receives reminders, misses class, receives no-show recovery, staff alert fires.
```

The UI should render a simulated phone and timeline:

```text
0 seconds: Trial booked confirmation sent
4 seconds: 24-hour reminder preview
8 seconds: 3-hour reminder preview
12 seconds: 30-minute reminder preview
16 seconds: No-show detected
20 seconds: Recovery SMS preview
24 seconds: Staff alert preview
```

The same content can be offered as a 60 to 90 second interactive walkthrough video for owners who prefer to watch rather than inspect each workflow step. The video should be generated from the configured workflow, not a generic marketing clip.

The Ghost Trial should expose:

- Message copy.
- Timing.
- Channel.
- Quiet-hour adjustment.
- Staff escalation.
- Stop conditions.
- Data needed for each action.

If the owner sees a mistake, they can fix it before live leads are touched.

The simulation should include a parent/student experience preview, not only owner operations. The owner should see what a parent receives, what reply options are obvious, and how rescheduling feels.

Parent-side preview questions:

- Is the message clear without staff context?
- Does the parent know how to confirm or reschedule?
- Is the tone appropriate for kids versus adults?
- Is the next step easy enough to answer from a phone?
- Does the message avoid making the parent feel blamed for missing class?

### 10.10.3 First Win injection

After workflow activation, MatBoss should force an early visible win within 24 to 72 hours.

First-win paths:

```text
If upcoming trials exist:
Prioritize the next upcoming trial and show "MatBoss just protected this trial with 3 reminders."
```

```text
If no upcoming trials exist:
Prompt the owner to manually add one upcoming trial or activate email forwarding.
```

```text
If historical no-shows exist:
Show a Shadow Sync opportunity and let the owner create a staff follow-up task.
```

```text
If no real data exists:
Run the Ghost Trial and send a sample recovery report to the owner's phone.
```

The dashboard should never sit idle after activation. It should show either a protected real trial, a simulation, or a clear next action to create the first protected opportunity.

### 10.11 Compliance requirements

SMS and email automation must respect:

- Consent requirements.
- Opt-out language.
- Quiet hours.
- Regional sending rules.
- Sender identity.
- Unsubscribe handling.

Every SMS workflow must stop if:

```text
Prospect replies STOP
Prospect is marked enrolled
Prospect is marked lost
Prospect asks not to be contacted
```

Quiet hours should default to the school's timezone.

Suggested default quiet hours:

```text
Do not send SMS before 8:00 AM or after 8:00 PM local school time.
```

If an automation event happens during quiet hours, queue it for the next allowed window unless the message is a transactional confirmation that the user explicitly requested.

### 10.12 Backend behavior

The Workflow Engine should:

- Parse automation config.
- Validate triggers and actions.
- Create workflow state records.
- Prevent duplicate messages.
- Respect quiet hours.
- Respect opt-outs.
- Pause workflows when integration health fails.
- Resume safely after sync recovery.
- Track every action outcome.
- Apply owner behavior calibration to cadence and tone.
- Apply traffic-aware timing rules where enough location data exists.
- Generate Ghost Trial simulations from the active workflow config.
- Create first-win events when a trial is protected, a message is sent, or a historical opportunity is surfaced.
- Feed the dashboard live activity stream.

The Schedule Service should:

- Create scheduled jobs.
- Execute jobs idempotently.
- Retry failed sends.
- Log delivery status.
- Escalate repeated failures.
- Avoid sending after lead status changes.

### 10.13 Database writes

The architecture lists:

```text
workflows table
INSERT: school_id, name, type, config_json, status

workflow_steps table
INSERT: workflow_id, step_order, action, timing, conditions
```

Recommended `workflows` record:

```text
workflow_id
school_id
name
type
preset_code
status
config_json
created_by_user_id
activated_at
paused_at
created_at
updated_at
```

Recommended `workflow_steps` record:

```text
workflow_step_id
workflow_id
step_order
trigger_type
action_type
channel
message_template
timing_offset_minutes
conditions_json
quiet_hours_behavior
status
created_at
updated_at
```

Recommended workflow run record:

```text
workflow_run_id
workflow_id
workflow_step_id
school_id
prospect_id
trial_id
scheduled_for
executed_at
status
channel
provider_message_id
error_code
error_message
created_at
updated_at
```

Recommended workflow simulation record:

```text
workflow_simulation_id
school_id
workflow_id
simulation_type
synthetic_prospect_json
scenario
status
events_json
owner_viewed_at
owner_approved_at
created_at
completed_at
```

Recommended first-win event record:

```text
first_win_event_id
school_id
user_id
event_type
trial_id
workflow_id
description
estimated_opportunity_cents
channel
sent_to_owner_at
created_at
```

### 10.14 Failure states

Missing phone/email:

```text
Some trial records do not have phone or email. MatBoss will automate the records it can contact and flag incomplete records for staff review.
```

SMS provider unavailable:

```text
SMS sending is delayed. MatBoss will retry and alert staff if a reminder cannot be sent before class.
```

Workflow conflict:

```text
This workflow overlaps with another active sequence. Review duplicate steps before activation.
```

Opt-out detected:

```text
This prospect opted out. MatBoss will not send additional automated messages.
```

### 10.15 Metrics

Track:

- Workflow preset viewed.
- Workflow preview opened.
- Message edited.
- AI Copy Lab opened.
- AI copy variant selected.
- Behavior calibration applied.
- Traffic-aware timing recommendation shown.
- Timing customized.
- Baseline activated.
- Ghost Trial started.
- Ghost Trial completed.
- First-win event created.
- Workflow activation failed.
- Number of active workflows.
- Scheduled jobs created.

Events:

```text
workflow_builder_started
workflow_preset_selected
workflow_message_previewed
ai_copy_lab_opened
ai_copy_variant_selected
behavior_calibration_applied
traffic_aware_timing_recommended
workflow_timing_changed
workflow_activated
ghost_trial_started
ghost_trial_completed
first_win_event_created
workflow_activation_failed
workflow_job_scheduled
```

### 10.16 Perfect example

Daniel reviews the baseline sequence and sees exactly when MatBoss will contact trial students. He does not rewrite messages. He confirms:

```text
24-hour reminder
3-hour reminder
30-minute reminder
15-minute no-show recovery
4-hour no-show follow-up
24-hour post-trial enrollment follow-up
```

MatBoss creates workflow and workflow step records, schedules jobs for upcoming trials, and marks automation as configured.

Then MatBoss runs a Ghost Trial. Daniel watches the configured sequence fire in compressed time, confirms the copy feels right for a BJJ school, and sees the first upcoming real trial marked:

```text
Protected trial: Sarah Kim, Thursday 6:00 PM
3 reminders scheduled
No-show recovery armed
Owner alert armed
```

## 11. Stage 7: Trial Config

### 11.1 Stage objective

Trial configuration converts general automation into the specific rules for the school.

The architecture lists:

- Trial duration.
- Auto-follow-up timing.
- Enrollment thresholds.

This stage should be short because most timing decisions should already be handled by the recommended workflow preset.

### 11.2 Configuration fields

Required:

```text
Trial type
Trial duration
Default trial class length
Follow-up start time after booking
No-show detection method
No-show recovery start delay
Enrollment threshold
Human escalation threshold
```

Recommended defaults:

```text
Trial type: Single intro class or 7-day trial depending on profile answer
No-show recovery start delay: 15 minutes after missed class
Second recovery attempt: 4 hours after missed class
Post-trial enrollment follow-up: 1 hour after completed class
Human escalation: no response after 2 automated attempts
```

### 11.3 Trial duration examples

Single intro class:

```text
Trial starts when the student attends the scheduled intro class.
Trial ends when the class is completed or missed.
Enrollment follow-up begins 1 hour after attended class.
No-show recovery begins 15 minutes after missed class.
```

7-day trial:

```text
Trial starts on first scheduled class.
Trial remains active for 7 days.
MatBoss follows up after first attendance, missed first class, and trial expiration.
Enrollment follow-up begins after first attendance and again near trial expiration.
```

14-day trial:

```text
Trial starts on first attendance or scheduled start date, depending on school preference.
MatBoss sends attendance nudges and enrollment prompts during the trial period.
```

### 11.4 Enrollment threshold

The architecture mentions `threshold_amt`. This can be interpreted as a threshold amount tied to recovered revenue or enrollment value.

Recommended configuration:

```text
Minimum estimated value for owner alert
```

Example:

```text
Alert owner personally when a trial opportunity is worth $1,500 or more in estimated lifetime value.
```

For most martial arts schools, all trial students may exceed the threshold. In that case, the threshold can default to:

```text
Alert owner for every trial no-show and every attended trial not enrolled within 24 hours.
```

### 11.5 No-show detection

No-show detection methods:

```text
Provider status says NO_SHOW
Attendance not marked by class end
Staff manually marks no-show
Calendar event ended without check-in
No source status available, require staff review
```

The perfect process should clearly state which method is active.

Example:

```text
MatBoss will detect no-shows when Zen Planner shows the trial appointment as missed. If the status is not updated within 30 minutes after class, MatBoss will ask staff to confirm.
```

### 11.6 Human escalation rules

Escalate to staff when:

- Prospect replies with a question.
- Prospect asks to reschedule but no times are available.
- Prospect misses a trial and ignores two messages.
- Prospect attends but does not enroll within 24 or 48 hours.
- Prospect has high estimated value.
- Integration data is unclear.
- Automation cannot send due to missing contact details.

Owner alert example:

```text
Human follow-up required: Jordan Lee replied "Can we come Thursday?" but no Thursday trial slot is mapped in MatBoss. Assign staff to respond.
```

### 11.7 Backend behavior

The Trial Config Service should:

- Store trial rules.
- Validate timing rules.
- Prevent impossible timing.
- Calculate triggers.
- Activate automation when config is complete.
- Recalculate pending jobs if config changes.
- Keep version history for config changes.

Impossible timing examples:

- 24-hour reminder when the trial starts in 2 hours.
- Follow-up after trial expiration when trial duration is missing.
- SMS send time inside quiet hours without queue behavior.

### 11.8 Database writes

The architecture lists:

```text
trial_config table
INSERT: school_id, duration_days, follow_up_hours, threshold_amt
```

Recommended expanded record:

```text
trial_config_id
school_id
trial_type
duration_days
default_class_length_minutes
reminder_offsets_json
no_show_detection_method
no_show_recovery_delay_minutes
post_trial_follow_up_delay_minutes
human_escalation_after_attempts
estimated_value_threshold_cents
quiet_hours_start
quiet_hours_end
timezone
status
created_at
updated_at
activated_at
```

### 11.9 Metrics

Track:

- Trial config started.
- Trial type selected.
- Defaults accepted.
- Defaults customized.
- Trial config activated.
- Activation blocked.

Events:

```text
trial_config_started
trial_type_selected
trial_config_defaults_accepted
trial_config_customized
trial_config_activated
trial_config_activation_failed
```

### 11.10 Perfect example

Daniel confirms:

```text
Trial type: 7-day trial
Trial duration: 7 days
No-show recovery: 15 minutes after missed first class
Post-trial enrollment follow-up: 1 hour after attended first class
Escalate to owner: after 2 ignored messages
Quiet hours: 8 PM to 8 AM Pacific Time
```

MatBoss activates the trial rules and schedules automation for upcoming trial bookings.

## 12. Stage 8: Dashboard Walkthrough

### 12.1 Stage objective

The dashboard walkthrough teaches the owner how to read MatBoss without forcing them to explore every feature.

The owner should leave this stage knowing:

- Which automations are active.
- How many trial opportunities MatBoss is monitoring.
- What baseline metrics matter.
- Where to see no-show recovery.
- What requires staff action.

### 12.2 Dashboard layout

The architecture lists:

- Metrics overview.
- Active automations.
- Recent conversions.
- Interactive tooltips.

Recommended first dashboard sections:

1. Enrollment Discipline Score.
2. Trial Funnel.
3. Active Automations.
4. No-Show Recovery.
5. Staff Actions Needed.
6. Revenue Recovered.
7. Integration Health.
8. Recent Activity.
9. Data Confidence.
10. Recovery Pulse.
11. Local Benchmark.
12. Time-to-Revenue Countdown.

### 12.3 Enrollment Discipline Score

This score should summarize whether the school has follow-up under control.

Inputs:

- Percent of trial bookings with reminders scheduled.
- Percent of no-shows contacted within target window.
- Percent of attended trials followed up within target window.
- Integration health.
- Unresolved staff actions.

Example:

```text
Enrollment Discipline Score: 82/100

Strong:
- 100 percent of upcoming trials have reminders scheduled.
- No-show recovery is active.

Needs attention:
- 3 trial records are missing phone numbers.
- 1 attended trial needs owner follow-up.
```

During the initial walkthrough, this score should compare against the onboarding baseline:

```text
Started onboarding: 34/100
Current score: 61/100
Next improvement: connect attendance status to increase no-show detection confidence.
```

This creates a clear sense of progress before revenue outcomes fully mature.

The score can include restrained gamification through operational milestones, not gimmicks:

```text
Leak Sealed: No-show recovery active
Data Upgrade: Phone coverage above 85 percent
Speed Win: No-show contact under 20 minutes
Local Edge: Contact speed ahead of San Diego benchmark
```

These badges should be earned from real system state and should always link to the behavior that produced them.

### 12.4 Trial Funnel

Core metrics:

```text
Trials booked
Trials confirmed
Trials attended
No-shows
No-shows recovered
Trials enrolled
Trial-to-enrollment conversion rate
```

If no data exists yet, show an empty state with baseline:

```text
Your automation is live. MatBoss will begin filling this funnel as new trial bookings sync from Zen Planner.
```

Do not show a blank dashboard that makes the product feel broken.

### 12.4.1 Forward-looking Recovery Pulse

The dashboard should include a Recovery Pulse even before confirmed revenue exists. It should use upcoming trial volume, historical or self-reported no-show rate, workflow adherence, contact-data quality, and conservative recovery assumptions.

Example:

```text
Recovery Pulse

9 upcoming trials monitored
Expected no-shows: 2 to 3
Conservative recovery target: 1 rebooked trial
Estimated recovered opportunity this month: $3,321 to $6,642
Confidence: Medium because 18 percent of leads are missing phone numbers
```

The label must be explicit:

```text
Projection, not guaranteed revenue.
```

The number should update as real events occur. A scheduled reminder increases confidence. A missing phone number reduces confidence. A rebooked no-show converts projected opportunity into observed recovered opportunity.

### 12.4.2 Time-to-Revenue Countdown

The dashboard should show an estimated time to first recovered enrollment opportunity:

```text
Estimated time to first recovered opportunity: 3.2 days
```

Inputs:

- Upcoming trial count.
- Trial dates.
- Current no-show estimate.
- Integration health.
- Data Confidence Score.
- Workflow active status.
- Historical Shadow Sync results.

If no upcoming trial exists, the countdown should become an action prompt:

```text
No countdown yet. Add one upcoming trial or turn on email forwarding so MatBoss can protect the next opportunity.
```

### 12.5 Active Automations

Show:

```text
Trial booked confirmation: Active
Trial reminder sequence: Active
No-show recovery: Active
Post-trial enrollment follow-up: Active
Owner alerts: Active
```

Each item should show:

- Trigger.
- Next scheduled run if applicable.
- Last successful run.
- Failure count.

The active automation card should also show the latest Ghost Trial and first-win state:

```text
Ghost Trial completed: Passed
First protected trial: Sarah Kim, Thursday 6:00 PM
Next scheduled message: 24-hour reminder tomorrow at 5:30 PM
```

### 12.6 No-Show Recovery

This should be a high-value dashboard card.

Example:

```text
No-show recovery this month

No-shows detected: 6
Contacted within 15 minutes: 5
Rebooked: 3
Still unresolved: 1
Estimated recovered opportunity: $9,963
```

The recovered opportunity is not the same as guaranteed revenue. The UI must label it carefully.

Good label:

```text
Estimated recovered opportunity
```

Avoid:

```text
Guaranteed revenue
```

### 12.6.1 Local peer benchmarking overlay

The dashboard should include an anonymized San Diego benchmark tile when enough aggregated data exists.

Benchmark examples:

```text
San Diego martial arts benchmark

Average trial show rate: 68%
Fast no-show contact benchmark: within 20 minutes
Average no-show rebooking rate: 31%
Top-quartile no-show rebooking rate: 44%
```

The school view should compare without shaming:

```text
Your no-show contact speed: 15 minutes
San Diego benchmark: 20 minutes
Status: Ahead of local average
```

Privacy rules:

- Use only aggregated, anonymized data.
- Do not reveal individual school names.
- Suppress benchmarks when sample size is too small.
- Label benchmarks by relevant cohort: discipline, city, trial volume, or software only when privacy thresholds are met.

The psychological goal is healthy competitive context:

```text
Here is what disciplined follow-up looks like for similar local schools.
```

### 12.7 Staff Actions Needed

This section prevents automation from hiding human work.

Examples:

```text
Call Maya Thompson
Attended trial yesterday. Not enrolled. High value opportunity.
```

```text
Review missing phone number
Lead imported from website form without contact phone.
```

```text
Reconnect Mindbody
Sync failed 3 times due to expired permission.
```

Staff actions should include auto-fix micro-flows when the issue is mechanical:

```text
No messages have gone out in 3 days.
Check 1: Quiet hours are blocking sends.
Check 2: Imported records are missing phone numbers.
Recommended fix: Enable email fallback for records without phone numbers.
```

The owner should be able to click:

```text
Fix this now
```

and land directly on the relevant field or fallback activation.

### 12.8 Integration Health

Show:

```text
Provider: Zen Planner
Status: Healthy
Last sync: 4 minutes ago
Records synced today: 12
Next sync: in 11 minutes
```

If unhealthy:

```text
Status: Needs attention
Issue: Permission expired
Action: Reconnect Zen Planner
```

### 12.8.1 Data Confidence dashboard card

The dashboard should make data quality visible:

```text
Data Confidence: 72%

Automation coverage:
- 82 percent of trials can receive SMS.
- 94 percent can receive email.
- 67 percent have reliable attendance status.

Highest-impact fix:
Require phone number on the trial request form.
```

This card should link to auto-fix flows:

- Fix field mapping.
- Turn on email fallback.
- Edit hosted form required fields.
- Ask staff to complete missing contacts.
- Reconnect provider permissions.

### 12.9 Interactive walkthrough

Use tooltips in a specific order:

1. "This is your Enrollment Discipline Score."
2. "This funnel shows where trial students are moving or leaking."
3. "These automations are currently active."
4. "This card shows no-show recovery results."
5. "This list shows where human follow-up is needed."
6. "This confirms your integration is healthy."
7. "This is your Data Confidence Score. It shows whether MatBoss has enough clean data to automate reliably."
8. "This is your Recovery Pulse. It estimates near-term recovered opportunity based on active trials."
9. "This benchmark compares your follow-up discipline against anonymized San Diego martial arts schools."
10. "This live feed shows the system working without you."

The walkthrough should take under two minutes.

### 12.9.1 Live activity feed and first-trial celebration

The dashboard should include a live activity feed that makes automation visible:

```text
Just now: Zen Planner synced 3 upcoming trials.
Just now: MatBoss scheduled 9 reminder messages.
2 minutes ago: Ghost Trial completed successfully.
5 minutes ago: Data Confidence improved from 72% to 81%.
Tomorrow 5:30 PM: Sarah Kim's trial is protected.
```

When MatBoss detects the first real trial booking, it should trigger a visible celebration:

```text
First trial detected

MatBoss is watching. Sarah Kim's Kids BJJ trial just came in for Thursday at 6:00 PM. The 24-hour reminder is queued.
```

This should also be available as email, SMS, or push if the owner opted in.

### 12.10 Backend behavior

The Analytics Aggregator should:

- Fetch trial metrics.
- Calculate rates.
- Calculate no-show recovery metrics.
- Calculate estimated opportunity.
- Format dashboard data.
- Cache results.
- Handle empty states.
- Separate confirmed revenue from estimated opportunity.
- Calculate Recovery Pulse projections.
- Calculate time-to-first-recovered-opportunity.
- Retrieve anonymized local benchmark cohorts.
- Retrieve Data Confidence snapshots.
- Feed live activity data to the dashboard.
- Surface auto-fix recommendations from warning metrics.

### 12.11 Database operations

The architecture references a `metrics view`:

```text
SELECT: show_rate, convert_rate, revenue_recovered, automations_active
```

Recommended dashboard view fields:

```text
school_id
period_start
period_end
trials_booked
trials_confirmed
trials_showed
trials_no_showed
no_shows_contacted
no_shows_rebooked
trials_enrolled
show_rate
no_show_rate
rebooking_rate
conversion_rate
estimated_recovered_opportunity_cents
confirmed_recovered_revenue_cents
admin_hours_saved_estimate
automations_active
staff_actions_open
integration_health_status
enrollment_discipline_score
data_confidence_score
recovery_pulse_low_cents
recovery_pulse_high_cents
time_to_first_recovered_opportunity_days
benchmark_show_rate
benchmark_no_show_rebooking_rate
first_win_event_count
calculated_at
```

### 12.12 Metrics

Track:

- Dashboard first viewed.
- Walkthrough started.
- Walkthrough completed.
- Tooltip skipped.
- Staff action clicked.
- Integration health clicked.
- Revenue card viewed.
- Recovery Pulse viewed.
- Data Confidence card viewed.
- Benchmark card viewed.
- Time-to-revenue countdown viewed.
- Live activity feed viewed.
- First trial detected alert shown.
- Auto-fix flow started.

Events:

```text
dashboard_first_viewed
dashboard_walkthrough_started
dashboard_walkthrough_completed
dashboard_tooltip_skipped
staff_action_opened
integration_health_opened
recovery_pulse_viewed
data_confidence_card_viewed
benchmark_card_viewed
time_to_revenue_countdown_viewed
live_activity_feed_viewed
first_trial_detected_alert_shown
dashboard_autofix_started
```

### 12.13 Perfect example

Daniel lands on the dashboard. It shows:

```text
Integration: Healthy
Upcoming trials monitored: 9
Active automations: 5
Trial reminders scheduled: 21
No-show recovery: Active
Enrollment Discipline Score: 61/100, up from 34/100
Data Confidence: 78%
Recovery Pulse: $3,321 to $6,642 projected recovered opportunity
Time to first recovered opportunity: 3.2 days
Dashboard data: Waiting for first new trial event
```

The walkthrough explains how the metrics will populate. Daniel knows the system is live even before the first recovered student appears.

## 13. Stage 9: Success

### 13.1 Stage objective

The success stage marks onboarding complete and gives the owner a clear next path.

This should not be a generic "You're done" page. It should confirm exactly what is live.

It should also create an immediate micro-success. The owner should leave with proof that the alerting path works, the first report can reach their phone, and MatBoss has a specific near-term recovery target.

### 13.2 Success page content

Header:

```text
Your MatBoss Enrollment Engine is active
```

Subheader:

```text
MatBoss is now monitoring trial bookings, sending reminders, recovering no-shows, and flagging enrollment follow-up opportunities for your school.
```

Activation checklist:

```text
Account verified
Billing active
School profile complete
Integration connected
Trial data synced
Reminder workflow active
No-show recovery active
Enrollment follow-up active
Dashboard ready
```

If integration fallback is active:

```text
Temporary intake path active
Assisted integration setup pending
```

Success should also show intelligent activation proof:

```text
Enrollment Discipline Score moved from 34 to 61
Data Confidence is 78%
Recovery Pulse projects $3,321 to $6,642 in recovered opportunity this month
Estimated time to first recovered opportunity: 3.2 days
First protected trial: Sarah Kim, Thursday 6:00 PM
Ghost Trial: Passed
Shadow Sync: 4 missed opportunities found in the last 14 days
```

### 13.3 Next steps

Recommended next actions:

```text
1. Watch your dashboard after the next trial class.
2. Respond quickly to staff action alerts.
3. Review your first 7-day Enrollment Discipline report.
4. Schedule assisted optimization if MatBoss flags missing data.
```

Support options:

```text
Book setup help
Contact support
Read integration guide
Preview active messages
Invite staff member
Send first Recovery Report to my phone
Share activation or refer another school
```

### 13.3.1 First 15-minute actionable win

The success page should include a primary post-setup action:

```text
Send my first Recovery Report to my phone now
```

If live data exists, the report should contain real setup proof:

```text
Pacific Coast Jiu Jitsu is live.
9 upcoming trials monitored.
21 reminders scheduled.
No-show recovery armed.
First protected trial: Sarah Kim, Thursday 6:00 PM.
```

If no live data exists, the report should be explicitly labeled as a sample:

```text
Sample Recovery Report
This is what MatBoss will send after your first protected trial event.
```

This verifies SMS/email owner alert delivery and creates a concrete "I saw it on my phone" moment.

### 13.3.2 Share and referral option

The success page can offer a low-pressure social proof or referral action:

```text
Know another San Diego martial arts owner who loses trial students to manual follow-up?
Send them the leakage calculator.
```

This should never block onboarding and should not feel like a gimmick. It belongs after activation proof, not before.

### 13.4 Confirmation email

Subject:

```text
Your MatBoss Enrollment Engine is active
```

Body:

```text
Your MatBoss onboarding is complete.

Active for Pacific Coast Jiu Jitsu:

- Trial booking confirmation
- Trial reminder sequence
- No-show recovery
- Post-trial enrollment follow-up
- Owner alerts
- Dashboard reporting

What to watch next:

After your next trial class, check the dashboard for reminders sent, no-show recovery, and enrollment follow-up actions.

If MatBoss flags a staff action, handle it quickly. Automation protects the follow-up window, but some high-value moments still need human contact.
```

The confirmation email should include the owner's own target and the approved Enrollment Story:

```text
Your 30-day target:
Recover 4 paid students this month.

Your enrollment reality:
At 28 trials per month and an estimated 30 percent no-show rate, your largest leak is delayed no-show follow-up. MatBoss is now protecting that window.

Recovery Pulse:
Based on 9 upcoming trials, MatBoss projects $3,321 to $6,642 in recovered opportunity this month.
```

### 13.5 Backend behavior

The Onboarding Webhook should:

- Mark account active.
- Set `onboarding_status = ONBOARDING_COMPLETE`.
- Set `onboarding_completed_at`.
- Send confirmation email.
- Create audit log event.
- Notify internal success/support channel if used.
- Schedule first 7-day report.
- Schedule first 30-day review.
- Trigger the first Recovery Report send option.
- Schedule Day 3, Day 7, Day 14, and Day 30 momentum messages.
- Create first-win tracking records.
- Trigger first-trial-detected notifications when the next trial syncs.
- Attach the approved Enrollment Story and owner goal to reporting context.

### 13.6 Database writes

The architecture lists:

```text
audit_log table
INSERT: user_id, action, timestamp, status = "ONBOARDING_COMPLETE"
```

Recommended audit log record:

```text
audit_log_id
user_id
school_id
action = ONBOARDING_COMPLETE
status = SUCCESS
metadata_json
created_at
ip_hash
actor_type = SYSTEM
```

Update user:

```text
users.onboarding_status = ONBOARDING_COMPLETE
users.onboarding_completed_at = current timestamp
```

Update school:

```text
schools.profile_status = ACTIVE
schools.activated_at = current timestamp
```

### 13.7 Metrics

Track:

- Onboarding completed.
- Success page viewed.
- Confirmation email sent.
- First support action clicked.
- First dashboard return.
- First 7-day report opened.
- First Recovery Report sent to phone.
- Share/referral action clicked.
- First-win event acknowledged.
- Momentum sequence scheduled.

Events:

```text
onboarding_completed
success_page_viewed
confirmation_email_sent
dashboard_returned_after_success
first_report_scheduled
first_recovery_report_sent
activation_share_clicked
first_win_acknowledged
momentum_sequence_scheduled
```

### 13.8 Perfect example

Daniel sees:

```text
Pacific Coast Jiu Jitsu is active.

9 upcoming trial classes are being monitored.
21 reminder messages are scheduled.
No-show recovery will start 15 minutes after a missed trial.
Your first Enrollment Discipline report will be ready in 7 days.
```

This confirms the system is not merely configured. It is operating.

## 14. Cross-Stage Data Model

The perfect onboarding process needs a coherent state model. Without this, frontend screens, backend services, Stripe webhooks, integrations, and workflow activation can disagree about account status.

### 14.1 User states

```text
PENDING_EMAIL_VERIFICATION
EMAIL_VERIFIED
ACCOUNT_SETUP_STARTED
ACCOUNT_SETUP_COMPLETE
SCHOOL_PROFILE_STARTED
SCHOOL_PROFILE_COMPLETE
INTEGRATION_STARTED
INTEGRATION_CONNECTED
INTEGRATION_FALLBACK_ACTIVE
AUTOMATION_CONFIGURED
TRIAL_CONFIG_ACTIVE
DASHBOARD_READY
ONBOARDING_COMPLETE
```

### 14.2 Subscription states

```text
NOT_STARTED
STARTED
PAYMENT_PENDING
PAYMENT_FAILED
ACTIVE
PAST_DUE
CANCELED
MANUAL_APPROVAL
```

### 14.3 Integration states

```text
NOT_STARTED
PROVIDER_SELECTED
AUTH_PENDING
TESTING
CONNECTED
CONNECTED_WITH_WARNINGS
FAILED
FALLBACK_ACTIVE
ASSISTED_SETUP_REQUIRED
DISABLED
```

### 14.4 Workflow states

```text
DRAFT
CONFIGURED
ACTIVE
PAUSED
ERROR
DISABLED
```

### 14.5 Trial states

```text
BOOKED
CONFIRMED
REMINDER_SENT
SHOWED
NO_SHOW
REBOOKED
ENROLLED
LOST
UNKNOWN
```

### 14.6 Onboarding progress calculation

Progress should not be a simple visual percentage based only on screen route. It should reflect durable backend state.

Example:

```text
Signup complete: users row exists
Email verified: users.email_verified_at exists
Billing active: subscription status is ACTIVE or approved equivalent
Profile complete: required school fields complete
Integration connected: integration status CONNECTED or fallback active
Automation active: at least one workflow status ACTIVE
Trial config active: trial_config status ACTIVE
Dashboard ready: metrics endpoint can load
Complete: audit log ONBOARDING_COMPLETE exists
```

### 14.7 Onboarding Intelligence Service

The Onboarding Intelligence Service is the cross-stage brain that prevents MatBoss from behaving like a rigid wizard.

It should continuously calculate:

```text
Selected playbook
Owner persona
Follow-up intensity
Activation complexity score
Activation risk score
Integration risk score
Data Confidence Score
Enrollment Discipline Score
Revenue Leakage Meter values
Recovery Pulse range
Time-to-first-recovered-opportunity
Recommended next best action
```

Inputs:

- Landing calculator data.
- Signup fields.
- Owner persona and staff model.
- Public Places lookup.
- Website scanner findings.
- School profile fields.
- Current software.
- Integration attempts.
- Sync results.
- Field mapping completeness.
- Workflow activation state.
- Shadow Sync results.
- Ghost Trial status.
- First-win events.
- Dashboard warning metrics.

Outputs:

- Which playbook to show.
- Which steps to shorten, skip, or expand.
- Which integration path to recommend.
- Whether to trigger concierge help.
- Whether to ask risk-based extra profile questions.
- Which copy variants to generate.
- Which dashboard auto-fix flow to show.
- Which momentum email to send.
- Which internal account alert to raise.

### 14.8 Smart pathing rules

Smart pathing should be deterministic enough to audit, even if AI helps with enrichment.

Examples:

```text
If provider is Zen Planner or Mindbody, provider detected from website, and owner has admin access:
Recommend direct integration first.
```

```text
If trial source is website email form and no structured provider is detected:
Recommend email-forwarding quick win first.
```

```text
If trial volume is 40+ per month:
Expand staff routing, segmentation, owner alert questions, higher-tier plan guidance, and multi-staff dashboard defaults.
```

```text
If trial volume is under 10 per month:
Keep profile short and prioritize first-win manual trial entry if no upcoming trials exist.
```

```text
If integration page dwell time exceeds 4 minutes without success:
Trigger friction intervention and offer assisted setup or fallback activation.
```

```text
If workflows are active but no message sends within 72 hours:
Trigger Activation Sentry auto-fix flow.
```

### 14.9 Activation Sentry states

Activation Sentry monitors accounts after initial setup so they do not silently sit in activation limbo.

States:

```text
HEALTHY
NO_TRIAL_SOURCE
SOURCE_CONNECTED_NO_TRIALS
WORKFLOWS_ACTIVE_NO_MESSAGES
INTEGRATION_UNHEALTHY
MISSING_CONTACT_DATA
QUIET_HOURS_BLOCKING
STAFF_ACTIONS_STALE
FIRST_WIN_PENDING
AUTO_FIX_IN_PROGRESS
ASSISTED_SETUP_REQUIRED
```

Each state should map to one direct action:

```text
NO_TRIAL_SOURCE -> activate email forwarding or hosted form
SOURCE_CONNECTED_NO_TRIALS -> add one manual upcoming trial or verify mapping
WORKFLOWS_ACTIVE_NO_MESSAGES -> check quiet hours and contact fields
INTEGRATION_UNHEALTHY -> reconnect provider or switch temporary intake
MISSING_CONTACT_DATA -> require phone on intake form or enable email fallback
FIRST_WIN_PENDING -> run Ghost Trial or protect next upcoming trial
```

## 15. Notifications and Messaging

The onboarding process should include system-generated emails and optional SMS updates for the owner.

### 15.1 Owner onboarding emails

Recommended emails:

1. Verification code.
2. Payment receipt or subscription active confirmation.
3. Profile incomplete reminder.
4. Integration connection confirmation.
5. Automation active confirmation.
6. Onboarding complete confirmation.
7. First 7-day report.
8. First 30-day review.
9. Stage-specific incomplete onboarding recovery.
10. First trial detected.
11. First protected trial.
12. Day 3 momentum check.
13. Day 14 optimization prompt.
14. First-win celebration.

### 15.2 Profile incomplete reminder

Send if the owner verifies email but does not complete profile within 2 hours.

Subject:

```text
Finish activating MatBoss for your school
```

Body:

```text
Your account is created, but MatBoss still needs your school profile before it can activate trial reminders and no-show recovery.

Continue setup:
[Resume Onboarding]
```

### 15.3 Integration incomplete reminder

Send if profile is complete but no integration or fallback is active within 12 hours.

Subject:

```text
Your trial recovery system needs an intake source
```

Body:

```text
MatBoss needs one source for trial bookings before automation can run.

You can connect your current software, forward booking emails, upload a CSV, or use a temporary MatBoss trial form.
```

### 15.4.1 Stage-specific incomplete onboarding recovery

Drop-off recovery should be based on the exact onboarding stage where the owner stopped, not a generic "finish setup" drip.

If the owner stops at email verification:

```text
Subject: Your MatBoss setup is waiting on email verification

Your account is created, but MatBoss cannot protect trial bookings until this email is verified. Your code expires after 30 minutes; send a new one to continue.
```

If the owner stops at school profile:

```text
Subject: Finish the diagnosis so MatBoss can build your recovery system

Your account is active. MatBoss still needs trial volume, current software, and follow-up rules before it can recommend the fastest setup path.
```

If the owner stops at integration:

```text
Subject: You do not have to connect Zen Planner today

You can turn on email forwarding or upload a CSV and get your first automation live in about 4 minutes. Full integration can happen later.
```

If the owner stops at automation:

```text
Subject: One click turns on the recommended trial recovery sequence

Your profile and trial source are ready. Activate the San Diego Trial Recovery Baseline to start protecting trial bookings.
```

If the owner stops after activation but before dashboard:

```text
Subject: Your automation is live. Watch the first protected trial.

MatBoss is active. Open the dashboard to see active workflows, Recovery Pulse, and your next scheduled trial reminder.
```

Each recovery message should include one direct resume link and the fastest viable alternative path.

### 15.4 Automation active email

Subject:

```text
Your trial follow-up automation is active
```

Body:

```text
MatBoss is now protecting your trial follow-up window.

Active workflows:
- Trial confirmation
- Trial reminders
- No-show recovery
- Post-trial enrollment follow-up
- Owner alerts

Next step: watch the dashboard after your next trial class.
```

### 15.5 First trial detected notification

The first real trial detected from an integration or fallback source is the true automation aha moment. MatBoss should mark it loudly.

Email subject:

```text
MatBoss is watching - your first trial just came in
```

Email body:

```text
MatBoss detected Sarah Kim's Kids BJJ trial for Thursday at 6:00 PM.

Automation activated:
- 24-hour reminder queued
- 3-hour reminder queued
- 30-minute reminder queued
- No-show recovery armed
- Owner alert armed
```

Optional SMS:

```text
MatBoss detected your first trial: Sarah Kim, Thu 6 PM. 3 reminders queued and no-show recovery armed.
```

This notification should be sent only once per school for the first real trial event, then future activity should appear in reports and the live feed.

### 15.6 Momentum Engine messages

Post-onboarding messages should continue the guided diagnostic tone after Stage 9.

Day 3 examples:

```text
MatBoss has protected 2 upcoming trials. Your first recovered opportunity is projected in 3.2 days based on this week's schedule.
```

```text
No trials have appeared yet. Add one upcoming trial manually or activate email forwarding so MatBoss can protect the next opportunity.
```

Day 7 example:

```text
Your Enrollment Discipline Score moved from 34 to 61. The next highest-ROI fix is requiring phone numbers on trial requests.
```

Day 14 example:

```text
Your no-show contact speed is ahead of the San Diego benchmark. The next optimization is post-trial enrollment follow-up within 1 hour of attendance.
```

Day 30 example:

```text
You said 4 new paid students would make MatBoss unquestionably worth it this month. MatBoss influenced 3 enrollment opportunities and recovered 2 no-shows. Here is the next 30-day optimization.
```

Each momentum message should include a one-click optimization:

```text
Apply recommended fix
```

or:

```text
Open dashboard action
```

## 16. Staff and Internal Operations

The perfect onboarding process should also help the MatBoss team know which accounts need human support.

### 16.1 Internal alerts

Alert the MatBoss team when:

- Payment succeeds but profile is incomplete after 24 hours.
- Integration fails more than twice.
- Owner chooses assisted setup.
- No trial records are found after integration.
- Account reaches onboarding complete.
- Account has no synced trial data after 7 days.
- First recovered no-show occurs.
- Activation risk score crosses the high-risk threshold.
- Integration page friction trigger fires.
- 48-hour activation guarantee is at risk.
- Workflows are active but no messages have sent after 72 hours.
- Data Confidence Score drops below an acceptable threshold.
- First-win event is still pending after 72 hours.

### 16.2 Internal account view

The internal view should show:

```text
Owner name
School name
Phone
Email
City
Current software
Trial volume
Subscription status
Onboarding status
Integration status
Active workflows
Last sync
Open support flags
Next recommended action
Activation risk score
Integration risk score
Data Confidence Score
Enrollment Discipline Score
Selected playbook
Owner goal
Recovery Pulse range
First-win status
Activation Sentry state
```

### 16.3 Support playbooks

Common playbooks:

- "Owner cannot find API key."
- "Mindbody connection succeeds but no trials appear."
- "Zen Planner data has no phone numbers."
- "School uses only website form emails."
- "Owner wants custom message copy."
- "Payment succeeded but subscription webhook delayed."
- "Owner wants staff member invited."

Each playbook should end with an account state update so the onboarding progress remains accurate.

### 16.4 Assisted setup ticket requirements

When assisted setup is triggered, the ticket should not be a blank support request. It should be a pre-built implementation packet.

Ticket fields:

```text
Ticket priority
Activation guarantee deadline
Owner name
Owner phone
Owner email
School name
School website
School location
Current software
Detected provider
Selected playbook
Trial volume
Revenue leakage estimate
Owner goal
Integration error history
Website scan findings
Field mapping status
Recommended fallback path
Suggested first action
Suggested owner or queue
```

Priority rules:

```text
High trial volume + failed integration -> high priority
Setup fee paid + guarantee deadline under 24 hours -> urgent
Manual school with no source active -> quick-win fallback priority
Data Confidence below 60% -> data repair priority
```

### 16.5 Activation Sentry operations

Activation Sentry should create internal and owner-facing work only when it can recommend a specific fix.

Examples:

```text
State: WORKFLOWS_ACTIVE_NO_MESSAGES
Owner micro-flow: Check quiet hours and field mapping.
Internal action: Review whether upcoming trials exist.
```

```text
State: MISSING_CONTACT_DATA
Owner micro-flow: Require phone on hosted form or enable email fallback.
Internal action: Review integration mapping for phone field.
```

```text
State: FIRST_WIN_PENDING
Owner micro-flow: Add one upcoming trial or run Ghost Trial.
Internal action: Confirm no source data is blocked.
```

The goal is to eliminate silent churn from accounts that technically completed onboarding but never saw the system work.

## 17. Error Recovery Philosophy

A perfect onboarding flow never says, "You cannot continue." It says, "Here is the next viable path."

### 17.1 Integration failure recovery

If provider connection fails:

```text
Option 1: Try again
Option 2: Use booking email forwarding
Option 3: Upload a CSV
Option 4: Use MatBoss trial form
Option 5: Book assisted setup
```

### 17.2 Payment failure recovery

If payment fails:

```text
Option 1: Try another card
Option 2: Use bank transfer if supported
Option 3: Contact support
Option 4: Resume setup later
```

### 17.3 Missing data recovery

If trial data lacks phone numbers:

```text
MatBoss will still import the records and flag missing contact fields.
```

If trial data lacks status:

```text
MatBoss can run reminders but may require staff confirmation for no-shows.
```

If class times are missing:

```text
MatBoss cannot schedule pre-class reminders until class time is mapped. Use owner alerts or intake form fallback.
```

### 17.4 Auto-fix micro-flows

Error recovery should not stop at passive warnings. When MatBoss detects a precise issue, the next owner session should open with a short fix flow.

Example: workflows active but no messages sent.

```text
We noticed no messages have gone out yet.

Check 1: No upcoming trials are synced.
Check 2: Two imported trials are missing phone numbers.

Fastest fix:
Turn on email forwarding or add one upcoming trial manually.
```

Example: integration unhealthy.

```text
Zen Planner has not synced in 12 hours.

Option 1: Reconnect Zen Planner.
Option 2: Turn on temporary email forwarding so new trials stay protected while this is fixed.
```

Example: quiet hours blocking sends.

```text
Three reminders were queued during quiet hours.

Recommended fix:
Send them at 8:00 AM school time, or move the reminder offset earlier.
```

Each micro-flow should have:

- One sentence naming the problem.
- One sentence explaining the consequence.
- One recommended fix.
- One alternate safe path.
- Direct links to the relevant field or activation path.

### 17.5 AI-assisted fallback parsing recovery

If email or CSV parsing confidence is low, MatBoss should not fail silently.

Instead:

```text
MatBoss found a trial request but needs confirmation before automation can send.

Student: Maya Thompson
Phone: 619-555-0100
Trial time: Tuesday 5:30 PM, needs confirmation
```

The owner or staff can confirm fields. Confirmed corrections should train provider-specific templates and improve future confidence.

## 18. Analytics and Success Metrics

### 18.1 Onboarding funnel metrics

Track completion rate for each stage:

```text
Landing CTA clicked
Leakage calculator completed
Playbook selected
Signup completed
Email verified
Billing completed
Profile completed
Enrollment Discipline Score generated
Data Confidence Score generated
Enrollment Story approved
Integration connected or fallback active
Shadow Sync completed
Workflow activated
Ghost Trial completed
First-win event created
Trial config active
Dashboard viewed
Onboarding completed
```

### 18.2 Time metrics

Track:

```text
Time to signup
Time to email verification
Time to payment
Time to profile completion
Time to public profile confirmation
Time to recommended route selection
Time to integration connected
Time to fallback activation
Time to automation active
Time to Ghost Trial completion
Time to first protected trial
Time to onboarding complete
Time to first synced trial
Time to first sent reminder
Time to first no-show recovery message
Time to first recovered no-show
Time to first enrollment influenced
Estimated time to first recovered opportunity
```

### 18.3 Activation metrics

Core activation definition:

```text
A school is activated when at least one trial source is connected or active, at least one trial workflow is active, and at least one upcoming or newly captured trial can receive automation.
```

Stronger activation definition:

```text
A school is meaningfully activated when MatBoss sends the first trial reminder or no-show recovery message.
```

Success definition:

```text
A school is successful when MatBoss influences at least one rebooking, enrollment follow-up, or recovered enrollment opportunity within the first 30 days.
```

### 18.4 Product metrics

Track:

- Show rate.
- No-show rate.
- No-show contact speed.
- No-show rebooking rate.
- Trial-to-enrollment conversion rate.
- Enrollment follow-up speed.
- Staff action completion rate.
- Admin hours saved estimate.
- Estimated recovered opportunity.
- Confirmed recovered revenue.
- Enrollment Discipline Score movement.
- Data Confidence Score movement.
- Recovery Pulse accuracy.
- Local benchmark position.
- Time-to-revenue estimate accuracy.
- Ghost Trial completion rate.
- Shadow Sync opportunity value.
- First-win completion rate.
- Auto-fix completion rate.
- Momentum email engagement.
- Owner goal progress.

### 18.5 Warning metrics

Flag accounts when:

- No integration or fallback after 24 hours.
- No synced trial records after 72 hours.
- Workflows active but no messages sent after 7 days.
- Integration unhealthy for more than 12 hours.
- Staff actions open for more than 48 hours.
- Payment active but onboarding incomplete after 72 hours.
- First-win event still pending after 72 hours.
- Data Confidence Score below 60%.
- Recovery Pulse confidence drops from high to low.
- Integration friction trigger fires but owner does not choose a path.
- 48-hour activation guarantee deadline is within 12 hours and no workflow is live.
- Stage-specific recovery sequence fails to re-engage the owner.

### 18.6 Intelligence metrics

Track whether the smart layer is actually improving onboarding:

```text
Calculator-to-signup conversion
Calculator-to-payment conversion
Playbook recommendation acceptance rate
Smart pathing time saved
Public profile prefill acceptance rate
Website scanner provider detection accuracy
Integration risk prediction accuracy
Fallback-as-fastest-path activation rate
Concierge trigger save rate
Shadow Sync to activation conversion
Ghost Trial to workflow approval conversion
AI Copy Lab variant acceptance rate
First trial detected notification open rate
First Recovery Report send rate
Momentum Engine retention impact
```

### 18.7 Benchmarking metrics

Benchmark data must be safe and useful.

Required aggregation rules:

```text
Minimum cohort size before displaying local benchmark
No individual school names
No exact competitor metrics
Suppress cohorts that can identify one school
Separate internal benchmark calculations from public dashboard display
```

Benchmark dimensions:

- Region.
- Discipline.
- Trial volume band.
- Software provider.
- Owner persona.
- School size if available.

## 19. Example End-to-End Owner Journey

### 19.1 Scenario

Owner:

```text
Daniel Reyes
```

School:

```text
Pacific Coast Jiu Jitsu
```

Location:

```text
San Diego, CA
```

Current software:

```text
Zen Planner
```

Monthly trials:

```text
28
```

Current issue:

```text
Trial students book online, but 30 percent miss the first class. Staff usually follow up one or two days later.
```

### 19.2 Signup

Before signup, Daniel uses the leakage calculator:

```text
28 monthly trials
70 percent show rate
$3,321 estimated student value
$6,642 to $9,963 projected recoverable opportunity
```

Daniel clicks:

```text
Start Enrollment System Setup
```

He enters account details and creates a user. The school name and trial volume are already pre-filled from the calculator. MatBoss detects a likely Zen Planner widget from the school website and assigns the "Full Software Integration" playbook. MatBoss sends a verification code.

### 19.3 Verification

Daniel enters the code. MatBoss verifies the account and advances him to account setup.

### 19.4 Payment

Daniel sees:

```text
$119 setup
$197 first month
$316 due today
```

He pays. Stripe confirms. MatBoss records the subscription.

### 19.5 School profile

Daniel enters:

```text
Pacific Coast Jiu Jitsu
Brazilian Jiu Jitsu
San Diego, CA
28 monthly trials
$179 average membership
7-day trial
Zen Planner
```

MatBoss calculates:

```text
If 8 trials no-show monthly and 3 are recovered, estimated opportunity can exceed $9,000 in student lifetime value depending on retention.
```

MatBoss also generates:

```text
Enrollment Discipline Score: 34/100
Data Confidence Score: 78%
Recommended integration path: Zen Planner direct connection
Estimated time to first recovered opportunity: 3.2 days
Goal: Recover 4 paid students this month
Enrollment Story: Approved
```

### 19.6 Integration

Daniel connects Zen Planner. MatBoss finds 9 upcoming trial classes and imports recent trial history.

MatBoss runs Shadow Sync:

```text
4 missed trials in the last 14 days
4 would have received same-day recovery
2 would have triggered owner escalation
Estimated missed opportunity: $6,642
```

### 19.7 Automation

Daniel accepts the "San Diego Trial Recovery Baseline" preset. MatBoss schedules reminders for upcoming trials.

Daniel opens Copy Lab, chooses the parent-focused BJJ variant for kids' trial reminders, and runs a Ghost Trial. The simulated timeline shows confirmation, reminders, no-show recovery, and owner alert in compressed time.

### 19.8 Trial config

Daniel confirms:

```text
7-day trial
No-show recovery starts 15 minutes after missed first class
Human escalation after 2 ignored messages
Quiet hours 8 PM to 8 AM Pacific Time
```

### 19.9 Dashboard

Daniel sees:

```text
9 upcoming trials monitored
21 reminders scheduled
5 workflows active
Integration healthy
Recovery Pulse: $3,321 to $6,642 projected recovered opportunity
First protected trial: Sarah Kim, Thursday 6:00 PM
First report in 7 days
```

### 19.10 Success

Daniel receives an onboarding complete email. The MatBoss team sees that Pacific Coast Jiu Jitsu is active and healthy.

He sends the first Recovery Report to his phone and receives confirmation that the next real trial is protected.

Daniel also clicks:

```text
Send my first Recovery Report to my phone now
```

He receives:

```text
MatBoss is live for Pacific Coast Jiu Jitsu. 9 upcoming trials monitored, 21 reminders scheduled, no-show recovery armed. First protected trial: Sarah Kim, Thu 6:00 PM.
```

## 20. Example Fallback Journey

### 20.1 Scenario

Owner:

```text
Samantha Lee
```

School:

```text
North Park Karate
```

Current process:

```text
Trial requests arrive through a website contact form and staff manually text parents.
```

Problem:

```text
No formal school software integration exists.
```

MatBoss assigns:

```text
Playbook: Email-Forwarding Quick Win
Integration risk: High for direct provider connection
Recommended path: Forward website form emails first
```

### 20.2 Integration fallback

Instead of blocking onboarding, MatBoss offers:

```text
Forward trial request emails to north-park-karate@intake.matboss.online
```

Samantha follows forwarding instructions. MatBoss parses a sample email and extracts:

```text
Parent name
Student name
Phone
Email
Preferred trial date
```

The parser shows confidence:

```text
Student name: 97 percent
Parent phone: 90 percent
Preferred trial date: 72 percent, needs confirmation
```

### 20.3 Automation activation

MatBoss activates:

- Trial request confirmation.
- Staff scheduling alert.
- Reminder after trial time is confirmed.
- No-show recovery after staff marks missed trial.

MatBoss then runs a Ghost Trial and sends a sample Recovery Report to Samantha's phone because no upcoming real trial is available yet.

This is not as automated as a full integration, but it gives the school immediate value and keeps onboarding successful.

### 20.4 Success state

Success page says:

```text
Temporary intake path active.
Email forwarding is connected.
Staff-assisted no-show detection is active.
Book assisted setup if you want MatBoss to connect a full booking system later.
```

## 21. UX Requirements

### 21.1 Progress indicator

Every onboarding screen should show:

```text
Step 4 of 9: School Profile
```

It should also show estimated time:

```text
About 4 minutes
```

### 21.2 Resume behavior

If the owner leaves onboarding and returns, MatBoss should resume exactly where they left off.

Resume logic should use backend state, not only local route state.

Example:

```text
Email verified, billing active, profile incomplete -> resume at School Profile.
```

### 21.3 Save states

Use clear save states:

```text
Saving...
Saved
Could not save
Retry
```

### 21.4 Mobile behavior

Many owners may complete setup from a phone. The onboarding must support:

- Mobile OTP entry.
- Mobile Stripe payment.
- Mobile-friendly provider instructions.
- Copyable forwarding email.
- Minimal typing.
- Large buttons.
- Sticky continue button.

### 21.5 Accessibility

Requirements:

- Proper labels for every input.
- Keyboard-friendly OTP entry.
- Visible focus states.
- Sufficient color contrast.
- Error messages tied to fields.
- Screen reader friendly progress updates.
- No critical information conveyed only by color.

## 22. API Surface Recommendation

The architecture names services rather than exact endpoints. A clean implementation could expose:

```text
POST /api/onboarding/leakage-diagnosis
POST /api/onboarding/playbook
POST /api/onboarding/signup
POST /api/onboarding/verify-email
POST /api/onboarding/resend-otp
GET /api/onboarding/status
GET /api/onboarding/intelligence
POST /api/onboarding/public-profile-lookup
POST /api/onboarding/website-scan
PATCH /api/onboarding/profile
POST /api/onboarding/enrollment-story
POST /api/onboarding/billing/start
POST /api/onboarding/integrations/recommend
POST /api/onboarding/integrations/start
POST /api/onboarding/integrations/test
POST /api/onboarding/integrations/sync
POST /api/onboarding/integrations/shadow-sync
PATCH /api/onboarding/integrations/mapping
POST /api/onboarding/integrations/assisted-setup
POST /api/onboarding/workflows/preset
POST /api/onboarding/workflows/copy-lab
PATCH /api/onboarding/workflows/:id
POST /api/onboarding/workflows/:id/activate
POST /api/onboarding/workflows/:id/ghost-trial
PATCH /api/onboarding/trial-config
GET /api/onboarding/dashboard
GET /api/onboarding/benchmarks
POST /api/onboarding/autofix
POST /api/onboarding/first-recovery-report
POST /api/onboarding/complete
```

Endpoint behavior should be idempotent where possible.

Example:

```text
POST /api/onboarding/complete
```

If onboarding is already complete, it should return the existing completion state rather than create duplicate audit logs.

Smart endpoints should also be idempotent where practical:

```text
POST /api/onboarding/integrations/shadow-sync
```

If a current Shadow Sync exists for the same integration and lookback window, return it instead of creating duplicate simulated opportunity reports.

```text
POST /api/onboarding/workflows/:id/ghost-trial
```

If the active workflow has not changed since the last simulation, return the latest Ghost Trial unless the owner explicitly requests a rerun.

```text
POST /api/onboarding/autofix
```

Should create or resume the active auto-fix flow for the current Activation Sentry state.

## 23. Database Tables Recommendation

The architecture references core tables. The perfect onboarding system likely needs these:

```text
users
otp_tokens
subscriptions
lead_diagnostics
onboarding_intelligence
onboarding_routes
website_scans
places_lookups
schools
school_staff
integrations
sync_logs
shadow_simulations
simulation_events
prospects
trials
workflows
workflow_steps
workflow_runs
workflow_simulations
trial_config
messages
message_events
staff_actions
data_quality_snapshots
benchmark_snapshots
first_win_events
activation_sentry_events
autofix_flows
momentum_messages
metrics_daily
audit_log
```

### 23.0 Smart onboarding tables

Recommended `lead_diagnostics` table:

```text
diagnostic_id
anonymous_session_id
user_id
school_id
school_name_input
monthly_trial_volume
show_rate_estimate
no_show_rate_estimate
estimated_student_value_cents
estimated_leakage_cents
estimated_recovery_low_cents
estimated_recovery_high_cents
selected_cta
converted_to_signup_at
created_at
```

Recommended `onboarding_intelligence` table:

```text
onboarding_intelligence_id
user_id
school_id
selected_playbook
owner_persona
follow_up_style_preference
complexity_score
activation_risk_score
integration_risk_score
data_confidence_score
enrollment_discipline_score
recovery_pulse_low_cents
recovery_pulse_high_cents
estimated_time_to_first_recovered_opportunity_days
recommended_next_action
created_at
updated_at
```

Recommended `onboarding_routes` table:

```text
onboarding_route_id
user_id
school_id
recommended_playbook
recommended_integration_path
route_reason
steps_skipped_json
steps_expanded_json
accepted_by_owner
overridden_by_owner
created_at
updated_at
```

Recommended `website_scans` table:

```text
website_scan_id
school_id
website_url
status
detected_phone
detected_address
detected_disciplines_json
detected_booking_provider
detected_provider_confidence
detected_widgets_json
raw_findings_summary
created_at
```

Recommended `places_lookups` table:

```text
places_lookup_id
user_id
school_id
query
matched_name
matched_address
matched_phone
matched_latitude
matched_longitude
matched_timezone
confidence_score
owner_confirmed
created_at
```

### 23.1 Prospects table

```text
prospect_id
school_id
external_id
first_name
last_name
student_name
parent_name
email
phone
age
source
status
opt_out_sms
opt_out_email
created_at
updated_at
```

### 23.2 Trials table

```text
trial_id
school_id
prospect_id
integration_id
external_id
scheduled_start_at
scheduled_end_at
class_name
trial_type
status
showed_at
no_showed_at
rebooked_at
enrolled_at
lost_at
created_at_source
updated_at_source
created_at
updated_at
```

### 23.3 Messages table

```text
message_id
school_id
prospect_id
trial_id
workflow_run_id
channel
recipient
body
status
provider
provider_message_id
sent_at
delivered_at
failed_at
error_code
error_message
created_at
```

### 23.4 Staff actions table

```text
staff_action_id
school_id
prospect_id
trial_id
assigned_user_id
action_type
priority
title
description
status
due_at
completed_at
created_at
updated_at
```

### 23.5 Intelligence and proof tables

Recommended `data_quality_snapshots` table:

```text
data_quality_snapshot_id
school_id
integration_id
data_confidence_score
percent_with_phone
percent_with_email
percent_with_class_time
percent_with_attendance_status
percent_duplicate
highest_impact_fix
created_at
```

Recommended `benchmark_snapshots` table:

```text
benchmark_snapshot_id
school_id
cohort_key
cohort_size
region
discipline
trial_volume_band
software_provider
benchmark_show_rate
benchmark_no_show_rebooking_rate
benchmark_contact_speed_minutes
display_allowed
created_at
```

Recommended `activation_sentry_events` table:

```text
activation_sentry_event_id
school_id
state
severity
detected_at
resolved_at
recommended_fix
owner_flow_started_at
internal_alert_sent_at
metadata_json
```

Recommended `autofix_flows` table:

```text
autofix_flow_id
school_id
activation_sentry_event_id
flow_type
status
recommended_fix
alternate_path
started_at
completed_at
dismissed_at
result_metadata_json
```

Recommended `first_win_events` table:

```text
first_win_event_id
school_id
user_id
event_type
trial_id
workflow_id
description
estimated_opportunity_cents
owner_notified_at
acknowledged_at
created_at
```

Recommended `momentum_messages` table:

```text
momentum_message_id
school_id
user_id
message_day
message_type
subject
body
recommended_action
sent_at
opened_at
clicked_at
created_at
```

## 24. Implementation Phases

### 24.1 Phase 1: Minimum lovable onboarding

Build:

- Live leakage calculator.
- Playbook selection.
- Signup.
- OTP email verification.
- Stripe account setup.
- Public profile lookup.
- School profile with auto-save.
- Revenue Leakage Meter.
- Preliminary Enrollment Discipline Score.
- Data Confidence Score.
- Owner goal capture.
- Manual integration fallback.
- Recommended workflow preset.
- Ghost Trial simulation.
- First Recovery Report sample.
- Basic trial config.
- Dashboard empty state with Recovery Pulse.
- Success page.

This phase proves the onboarding path even if deep integrations are not complete.

### 24.2 Phase 2: Real integration depth

Build:

- Website scanner.
- Predictive integration routing.
- Zen Planner connector.
- Mindbody connector.
- Integration health monitoring.
- Field mapping UI.
- Sync logs.
- Shadow Sync.
- AI-assisted email parser fallback.
- Assisted setup ticketing.
- Duplicate detection.
- Provider-specific setup guides.

### 24.3 Phase 3: Automation maturity

Build:

- Behavior-calibrated workflow defaults.
- Brand-aware AI Copy Lab.
- Traffic-aware timing recommendations.
- Workflow runs.
- Message delivery tracking.
- Staff actions.
- Opt-out handling.
- Quiet hours.
- Retry logic.
- Human escalation.
- First-win engine.
- First-trial-detected notification.

### 24.4 Phase 4: Analytics and proof

Build:

- Metrics view.
- Enrollment Discipline Score.
- Data Confidence Score.
- Recovery Pulse.
- Time-to-revenue countdown.
- Local peer benchmarking.
- Activation Sentry.
- Auto-fix micro-flows.
- Recovered opportunity calculation.
- First 7-day report.
- Day 3 and Day 14 Momentum Engine messages.
- First 30-day report.
- Cohort analysis by onboarding source.

### 24.5 Implementation priority

If engineering capacity requires sequencing, prioritize the enhancements in this order:

1. Leakage Calculator, because it creates the highest conversion lift and seeds personalization data.
2. Smart Pathing and Onboarding Intelligence, because they reduce wasted steps and power later routing.
3. AI Enrollment Story, early Enrollment Discipline Score, and Revenue Leakage Meter, because they turn profile setup into diagnosis.
4. Activation Guarantee, predictive integration routing, and assisted setup triggers, because integration is the highest drop-off risk.
5. Ghost Trial, Shadow Sync, First Win Engine, and Live Activity Feed, because they close the trust gap before live revenue appears.
6. Momentum Engine, benchmarking, and auto-fix flows, because they protect retention after Stage 9.

## 25. Acceptance Criteria

### 25.1 Signup acceptance

Signup is complete when:

- User can create an account.
- Password is hashed.
- Duplicate email is handled.
- OTP is generated.
- User status is pending verification.
- Leakage calculator inputs carry forward when present.
- Playbook and persona choices are stored when present.
- Public school lookup can prefill confirmable profile data.

### 25.2 Verification acceptance

Email verification is complete when:

- OTP email sends.
- OTP expires after 30 minutes.
- Incorrect attempts are limited.
- Correct OTP verifies email.
- User status advances.

### 25.3 Billing acceptance

Account setup is complete when:

- Stripe customer is created.
- Initial payment succeeds.
- Subscription record is stored.
- Webhook updates status.
- User can recover from payment failure.

### 25.4 Profile acceptance

School profile is complete when:

- Required school fields are stored.
- Timezone is explicit.
- Current software is stored.
- Trial volume and economics are stored.
- Auto-save works.
- Website scan and Places lookup suggestions can be confirmed or rejected.
- Revenue Leakage Meter updates from trial volume and economics.
- Preliminary Enrollment Discipline Score is generated.
- Data Confidence Score is generated.
- Owner goal statement and numeric target are stored.
- AI Enrollment Story is generated and approved or skipped.
- Risk-based questioning expands only when needed.

### 25.5 Integration acceptance

Integration is complete when:

- Provider or fallback is selected.
- Credentials are encrypted if used.
- Connection test runs.
- Sync log is created.
- Trial source is active.
- Recommended integration path is shown before manual selection.
- Fallbacks can be presented as recommended activation paths.
- Friction trigger fires after repeated failure or excessive dwell time.
- Assisted setup ticket contains collected setup context.
- Shadow Sync can analyze recent data when available.
- AI parser confidence is stored for email fallback.

### 25.6 Automation acceptance

Automation is complete when:

- Recommended preset can be activated.
- Workflow and step records are created.
- Scheduled jobs are created.
- Quiet hours and opt-outs are respected.
- Staff alerts can be generated.
- Behavior calibration affects cadence, tone, or escalation.
- AI Copy Lab can generate and apply approved variants.
- Traffic-aware timing recommendations can be shown when sufficient data exists.
- Ghost Trial simulation can run without contacting real prospects.
- First-win path is created after activation.

### 25.7 Trial config acceptance

Trial config is complete when:

- Trial duration is stored.
- Reminder offsets are stored.
- No-show detection method is set.
- Human escalation rules are set.
- Config activation updates account status.

### 25.8 Dashboard acceptance

Dashboard is ready when:

- Metrics endpoint loads.
- Empty state is useful.
- Active automations are visible.
- Integration health is visible.
- Walkthrough can be completed.
- Recovery Pulse is visible and labeled as a projection.
- Data Confidence Score is visible.
- Time-to-revenue countdown is visible or replaced by a clear action prompt.
- Local benchmark appears only when aggregation rules allow it.
- Live activity feed shows setup, sync, workflow, and first-win events.
- Auto-fix micro-flows can open from dashboard warnings.

### 25.9 Success acceptance

Onboarding is complete when:

- Account status is active.
- Audit log has `ONBOARDING_COMPLETE`.
- Confirmation email sends.
- First report is scheduled.
- Owner has clear next actions.
- First Recovery Report can be sent to the owner phone or email.
- Momentum sequence is scheduled.
- Owner goal and Enrollment Story are attached to future reports.
- First-trial-detected notification is armed.
- Activation Sentry begins monitoring post-setup health.

### 25.10 Smart layer acceptance

The hyper-smart onboarding layer is acceptable only when:

- Calculator values are reused in at least three later places: profile, dashboard, and success/reporting.
- Smart pathing can recommend direct integration, email forwarding, hosted form, spreadsheet/CSV, or assisted setup.
- Integration risk score changes the recommended path in at least one non-ideal setup.
- Data Confidence Score identifies at least missing phone, missing email, missing class time, and unreliable status cases.
- Shadow Sync never contacts historical leads without explicit owner action.
- Ghost Trial never contacts real prospects.
- Benchmark display suppresses cohorts below the privacy threshold.
- Recovery Pulse distinguishes projected opportunity from confirmed revenue.
- Stage-specific recovery messages are tied to exact `onboarding_status`.
- Activation Sentry creates a specific recommended fix, not only a warning.

## 26. The Perfect Final Experience

The perfect onboarding experience for MatBoss should feel like this:

1. The owner arrives because they understand trial no-shows and weak follow-up are costing money.
2. The owner calculates their own leakage and sees a specific revenue-at-stake number before signup.
3. Signup reassures them this system is for martial arts schools and does not replace their current software.
4. Email verification is fast.
5. Billing is transparent.
6. The school profile feels like a diagnosis, not busywork, because it pre-fills public data and produces scores, projections, and an Enrollment Story.
7. Integration connects to the current trial source or routes to the fastest activation path with fallbacks framed as intentional playbooks.
8. Shadow Sync shows what MatBoss would have done with recent missed opportunities.
9. MatBoss recommends a complete baseline automation instead of making the owner build from zero.
10. Copy Lab adapts messages to the school voice while preserving compliance and timing.
11. Ghost Trial proves the workflow before real prospects receive messages.
12. Trial rules are confirmed in plain English.
13. The dashboard shows what is live, what is monitored, what needs attention, how the school compares locally, and what value is projected next.
14. The success page confirms activation, sends the first Recovery Report, arms first-trial notifications, and schedules momentum reviews.

The final owner thought should be:

```text
My trial follow-up system is now handled.
```

The final MatBoss system state should be:

```text
Verified owner
Active subscription
Complete school profile
Owner goal captured
Approved Enrollment Story
Enrollment Discipline Score generated
Data Confidence Score generated
Connected trial source or fallback
Shadow Sync completed where data exists
Active workflow preset
Ghost Trial completed
First-win path created
Active trial configuration
Dashboard ready
Recovery Pulse visible
Activation Sentry monitoring
Audit log completed
First report scheduled
Momentum sequence scheduled
```

That is the standard for perfect onboarding.
