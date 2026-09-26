# Pricing and Stripe verification

Verified on 2026-09-25 using the `stripe-best-practices` skill, source review, Chromium desktop/mobile checks, isolated handler tests, and Stripe test-mode API calls.

**Result: card payment setup and subscription creation work in test mode. The account password-overwrite and lost subscription-retry defects have now been fixed locally. The remaining findings, including the missing UK URL and hidden US return form, are unchanged. These changes have not been deployed.**

## Follow-up fixes

- Signup now inserts with `ON CONFLICT DO NOTHING`, so an existing account's password and profile cannot be overwritten. Repeat signup and OTP resend require the current password before granting checkout access or issuing a code. New signup and OTP verification continue to work. Password hashing and verification are shared with the login/change-password handler.
- Subscription setup failures now return HTTP 500 and stop before success automation runs. Retries retain the existing idempotency keys and use the successful event's timestamp for the prepaid 30-day period, keeping the subscription parameters identical across deliveries. Missing customer/payment-method data also fails explicitly.
- `npm run test:checkout` passes 19 regression tests using in-memory PostgreSQL and isolated Stripe/email/HTTP adapters. Coverage includes verified and pending accounts, concurrent signups, login compatibility, resends, missing credentials, each subscription setup failure stage, retry parameter stability, and a lost API response after subscription creation.
- The changed server functions pass a separate strict TypeScript check. No production database, payment, or email mutation was used for these regression tests.

## Page results

| URL | Result |
| --- | --- |
| `/pricing` | Renders the US pricing page and checkout on the deployed site and locally. Form validation and payment-state transitions pass with mocked payment widgets and account endpoints. |
| `/pricing-uk` | **Fails:** HTTP 200 serves the SPA shell, but React renders an empty root. No route or redirect exists for this URL. Confirmed locally and on the deployed site at desktop and mobile widths. |
| `/uk-pricing` | This is the implemented UK URL. The form renders and the local checkout flow sends `plan: "uk"`. |
| `/checkout` | This is the US Stripe return URL. Its normal form remains at CSS opacity 0 on desktop and mobile. Payment success/processing panels have their own visible class, but the normal/retry form does not. |

## Findings from the initial audit

1. **Fixed locally: signup could overwrite an existing account's password without verifying ownership.**
   The original `netlify/functions/account.ts` updated `password_hash` on an email conflict, then returned `status: "verified"` for an already verified account. Both pricing forms call this endpoint. The original isolated test reproduced the bypass without touching real user accounts. The follow-up regression tests now verify that a conflicting signup preserves the entire existing account, rejects a replacement password, and still accepts its original password at login.

2. **Critical: Stripe secret credentials are present in tracked files and Git history.**
   `env.txt` contains a live restricted key and test secret keys; `scripts/create-stripe-price.cjs` also contained a hardcoded test secret. The helper now reads `STRIPE_SECRET_KEY` and fails when it is absent. `env.txt` had concurrent user edits during verification and was left intact. Rotate the exposed credentials, remove sensitive values from tracked configuration, and review access to repository history. Removing the helper's literal does not revoke the key or remove it from history. [Stripe key security guidance](https://docs.stripe.com/keys-best-practices).

3. **High: `/pricing-uk` is an empty page.**
   `src/App.tsx:28` only registers `/uk-pricing`. Add an alias or redirect that preserves Stripe return query parameters, or use the existing canonical URL consistently.

4. **High: the US payment return/retry form is invisible.**
   `src/components/pricing/SectionCheckout.tsx:749` renders a `.reveal` wrapper. `src/pages/CheckoutPage.tsx` does not register the IntersectionObserver used by the pricing pages to add `.visible`. A fresh visit to `/checkout` leaves the form at opacity 0. Confirmed on both localhost and `https://matboss.online` at 1440px and 390px widths. Ensure the checkout form is visible independently of a parent page's scroll animation.

5. **Fixed locally: subscription failures were acknowledged as successful webhook deliveries.**
   The original `netlify/functions/stripe-webhook.ts` caught a subscription-creation failure, logged it, and returned HTTP 200 with zero subscriptions created. It now returns 500 before success automation and can recover on redelivery. Tests cover failures while listing subscriptions, retrieving/attaching the payment method, updating the customer, and creating the subscription. The billing date is stable across retries, and an already-created subscription is reused if its API response was lost. [Stripe webhook delivery and retry behavior](https://docs.stripe.com/webhooks#automatic-retries).

6. **Medium: checkout creation does not reuse an existing attempt.**
   `netlify/functions/create-subscription.ts:177` and line 202 create a new Customer and PaymentIntent on every request, without idempotency keys. Repeating the same request in the isolated test created two customers and two intents. The frontend persists form details but not the current intent across an ordinary reload. A reload/network retry can therefore create another attempt; paying both can produce separate subscriptions because the webhook guard is scoped to each customer. Use a server-controlled checkout attempt identifier and recover the corresponding intent/customer.

7. **Medium: invalid payment-return secrets leave no in-page recovery path.**
   `src/components/pricing/SectionCheckout.tsx:353` initializes the intent secret from the query string, and line 649 locks the form whenever that secret is present. Retrieval errors do not clear it or expose a restart action. A browser test with a simulated invalid-secret response confirmed disabled account fields and no account/checkout restart button. Allow a safe restart after an invalid, inaccessible, or canceled attempt.

## Successful checks

| Check | Evidence |
| --- | --- |
| Production build | `npm run build` passes. Nonblocking warnings concern bundle size and old Browserslist data. The build's TypeScript configuration covers `src`; it is not a full Netlify-function type check. |
| Configured recurring prices | Read directly from Stripe using the local test key: active monthly prices of 19700 USD and 19700 GBP, interval count 1. |
| Initial card payments | The actual `create-subscription` handler created test PaymentIntents for 31600 USD and 31600 GBP. Both succeeded when confirmed with Stripe's `pm_card_visa` test method. |
| Recurring setup | The actual local webhook handler created a subscription for each successful test payment, with the matching 19700 monthly price, saved/default payment method, and a 30-day trial representing the prepaid first month. |
| Duplicate webhook handling | Delivering the same locally signed event twice left exactly one subscription per test customer. |
| Request validation | Isolated checks reject GET requests, missing required fields, unsupported plans, and missing UK price configuration. |
| Webhook signature checks | Missing/invalid signatures are rejected; locally generated valid signatures are accepted. |
| Browser checkout | US desktop and UK mobile flows pass required-field validation, terms gating, simulated signup/OTP verification, correct plan payload, displayed card errors, and successful navigation to onboarding. |
| Return status handling | Simulated succeeded, processing, and requires-payment-method results render the appropriate states on both pricing components. Processing does not immediately grant successful onboarding. |

The initial total is $119 setup + $197 first month = **$316** for US, and £119 + £197 = **£316** for UK. Recurring billing is configured at **$197/month** or **£197/month**. Following the retry fix, renewal begins 30 days after the successful payment event's timestamp; an actual future renewal charge was not exercised.

## Scope and limitations

- The deployed bundle uses a live publishable key. Production checks were navigation/rendering and a read-only endpoint check; no production payment or account signup was submitted.
- Actual payment/subscription verification used the existing local **test** key. The test payments were refunded and both temporary customers were deleted, which also cancels their subscriptions. Stripe retains test transaction history. No live funds moved. [Stripe testing guidance](https://docs.stripe.com/testing).
- The test account's webhook endpoint list was empty. Events were signed and delivered directly to the local handler. This verifies handler behavior, not Stripe-to-Netlify delivery or production webhook configuration.
- Browser payment widgets and account endpoints were mocked. Actual OTP email delivery, production database behavior, browser card tokenization, 3DS challenges, and wallet/ACH settlement were not verified end to end.
- The test PaymentIntents reported eligible methods `card`, `link`, and `amazon_pay` for USD, plus `klarna` for GBP. Only card was charged in this verification. The page's advertised wallet/bank methods are not all established as working by these results, and live eligibility can differ.
- The initial audit only corrected the price helper's hardcoded secret. The authorized follow-up also fixes signup ownership verification and subscription failure retries. None of these changes have been deployed.

Historical audit harnesses are retained under the ignored `.netlify/pricing-verification/` directory. The original `backend.mjs` reproduces the old defects and has been superseded by the maintained `npm run test:checkout` regression suite. The browser harness uses the installed Playwright dependency from the neighboring workspace and a Vite server on port 4179. The Stripe harness performs test-mode mutations and cleans up its own objects; it must not be used with live credentials.
