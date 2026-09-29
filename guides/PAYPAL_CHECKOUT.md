# Dedicated PayPal checkout

`/paypal` reproduces the US pricing content and academy form with PayPal subscription checkout. `/uk-paypal` reproduces the UK checkout in GBP. Existing Stripe checkout routes retain their payment processor; no PayPal fallback was added to them.

| Route | Currency | First month | One-time setup | Initial total | Renewal |
| --- | --- | --- | --- | --- | --- |
| `/paypal` | USD | $197 | $119 | $316 | $197/month |
| `/uk-paypal` | GBP | £197 | £119 | £316 | £197/month |

The integration uses PayPal subscription plans with a [one-time setup fee](https://developer.paypal.com/subscriptions/one-time-fee) and an [infinite monthly billing cycle](https://developer.paypal.com/subscriptions/billing-cycle). PayPal can report setup and subscription payments separately, so the page waits for both to settle before continuing to onboarding.

## Configuration

This integration is **Live-only**. The server rejects sandbox mode and sends PayPal API requests only to `https://api-m.paypal.com`. Use Live app credentials and Live product, plan, and webhook IDs. Sandbox resource IDs are not interchangeable with Live IDs.

Server configuration names are documented in `.env.example`:

- `PAYPAL_MODE`: must be `live`; sandbox mode is rejected.
- `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`: credentials for that environment.
- `PAYPAL_PRODUCT_ID`, `PAYPAL_US_PLAN_ID`, `PAYPAL_UK_PLAN_ID`: resources in the same PayPal environment.
- `PAYPAL_WEBHOOK_ID`: the registration used to verify incoming signatures.
- `PAYPAL_SITE_URL`: public site origin used for approval return and cancellation URLs.
- Existing database and account email configuration is also required.

The public client ID is sent to the browser only to initialize the official PayPal SDK. The client secret and OAuth access tokens remain on the server. Never add the secret to a `VITE_` variable.

Add the Live `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` to the ignored local `env.txt` using the canonical secret key spelling. `npm run paypal:setup` reads those credentials, creates missing Live resources, verifies both configured plans against the displayed amounts, registers the Live webhook, and saves the resulting IDs to `env.txt` and `.env`. It prints status messages only. It never calls the sandbox API.

Deploy the application and functions together, with the matching Live server variables configured in Netlify. The webhook endpoint is `/.netlify/functions/paypal-webhook`. Local setup writes only to `env.txt` and `.env`; it does not copy variables to Netlify or deploy the application. Environment changes take effect after a deploy. Register the Live webhook against the deployed endpoint before accepting subscriptions.

## Checkout and recovery

1. The academy form uses the existing account/OTP endpoint. Existing account owners must enter their current password; signup cannot replace it.
2. `create-paypal-subscription` validates account ownership and the server-configured plan. Browser-supplied prices or plan IDs cannot change billing.
3. Each checkout has a random ID and a separate secret capability. Only the capability hash is stored in PostgreSQL. The browser stores the capability in session storage to resume the same subscription after a reload; it never stores the account password.
4. The official PayPal subscription button opens the approval flow for the server-created subscription. Approval alone does not grant payment success.
5. `verify-paypal-subscription` retrieves the subscription and completed transactions from PayPal, verifies its plan and checkout association, and requires the full initial total in the correct currency. Only then does the page seed the existing onboarding flow.
6. Signed webhooks refresh the durable subscription state for account membership. Invalid signatures are rejected. Provider failures return HTTP 503 so delivery can be retried. Current provider state is read rather than trusting an event's possibly stale status.

Creation retries use the same PayPal request ID. If a creation response was lost, retrying reuses the subscription; attempts with no recorded subscription stop after 48 hours to stay within PayPal's idempotency retention window. Closing PayPal leaves the checkout available to reopen. Pending payments can be checked without creating another subscription.

Checkout state lives in the new `paypal_checkouts` table, created on first use after account setup. The account dashboard recognizes active paid PayPal subscriptions. A canceled PayPal subscription does not hide an active Stripe membership.

## Verification

The checks below distinguish the earlier sandbox browser checks from the current Live setup. Live credentials and resources were configured on 2026-09-29; no live buyer approval or payment settlement has been performed.

Verified locally on 2026-09-26:

- `npm run test:paypal`: 15 handler regressions with in-memory PostgreSQL and controlled PayPal responses, covering both currencies, ownership, pricing, retries, settlement, signatures, stale events, and dashboard membership.
- `npm run test:checkout`: 19 existing signup and Stripe recovery regressions.
- Production frontend build and a separate strict TypeScript check for the changed functions.
- Chromium desktop USD and mobile GBP flows: validation, OTP, SDK-load retry, cancellation, mismatched approval rejection, pending payments, refresh recovery, and server-confirmed onboarding. These use controlled SDK/payment responses; they do not establish real payment settlement.
- Real sandbox REST API: both configured plans validated; subscriptions created, retried without duplication, and verified as awaiting approval. These checks used an isolated local database and made no production account changes.
- Real PayPal SDK: USD and GBP subscription buttons rendered on desktop/mobile and opened the PayPal sandbox approval page. No buyer login or approval was performed.
- Live setup on 2026-09-29: OAuth/catalog access succeeded, both Live plans and prices were verified, and the Live webhook was registered. Live server variables were synchronized to Netlify production; the secret remains redacted by Netlify.
- Production deploy on 2026-09-29: commit `d80de40` reached Netlify's `ready` state. `npm run build` succeeded for this change.

Sandbox buyer approval and settlement have not been completed. A buyer approval test is still required before declaring the integration verified end to end. No live PayPal payment was made.
