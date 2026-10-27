# Dedicated PayPal card checkout

`/paypal` (USD) and `/uk-paypal` (GBP) sell the MatBoss subscription through a **credit/debit card form processed by PayPal**. There is no Stripe on these pages and no PayPal button or PayPal login: the buyer types their card into PayPal's hosted card fields (Advanced Credit and Debit Card Payments). Card numbers go straight to PayPal's iframes and never touch MatBoss servers.

| Route | Currency | First month | One-time setup | Charged today | Renewal |
| --- | --- | --- | --- | --- | --- |
| `/paypal` | USD | $197 | $119 | $316 | $197/month |
| `/uk-paypal` | GBP | £197 | £119 | £316 | £197/month |

## How the subscription works

PayPal's Subscriptions API only accepts cards through a PayPal-hosted approval flow, so it is not used. Instead:

1. The first charge ($316/£316) is a PayPal order paid with the card fields, with `store_in_vault: ON_SUCCESS`. PayPal saves the card to its vault only if the charge succeeds. 3-D Secure runs when the bank requires it (`SCA_WHEN_REQUIRED`), which covers UK/PSD2 cards.
2. `paypal_checkouts` holds the subscription: status, vault ID, card brand/last four, `cycles_paid` and `next_billing_time` (the payment date plus one calendar month per paid cycle).
3. `paypal-renewals` is a Netlify scheduled function that runs hourly. It charges $197/£197 to the saved card as a merchant-initiated recurring payment (`stored_credential`: MERCHANT / RECURRING / SUBSEQUENT). Each charge is recorded in `paypal_charges`.
4. When a renewal is declined, the subscription becomes `PAST_DUE` and is retried every 3 days. After 3 declines in a row it becomes `SUSPENDED`. Provider outages retry an hour later with the same PayPal request ID, so they never count as declines and never double-charge.
5. To cancel, set `status = 'CANCELLED'` on the customer's `paypal_checkouts` row; renewals stop immediately. There is no self-service cancel button yet.

Statuses: `OPEN` (awaiting card) → `CAPTURING` → `ACTIVE` | `PENDING` (payment settling) | `DECLINED` (card refused; buyer can retry). `ACTIVE` → `PAST_DUE` → `SUSPENDED`. `CANCELLED` is set manually. `PAST_DUE` still counts as an active membership on the dashboard.

## Configuration

This integration is **Live-only**. The server rejects sandbox mode and sends PayPal API requests only to `https://api-m.paypal.com`.

- `PAYPAL_MODE`: must be `live`.
- `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET`: Live REST app credentials.
- `PAYPAL_WEBHOOK_ID`: the webhook registration used to verify incoming signatures.
- `PAYPAL_SITE_URL`: public site origin (used to build the webhook URL).
- Existing database and account email configuration is also required.

The PayPal business account must have **Advanced Credit and Debit Card Payments** approved, with card vaulting (save payment methods) enabled on the REST app. Without it, PayPal reports the card fields as ineligible. The page then shows "The secure card form could not load" and logs a console warning naming the missing capability.

`npm run paypal:setup` reads the Live credentials from the ignored `env.txt`. It registers the webhook for `PAYMENT.CAPTURE.COMPLETED/DENIED/PENDING/REFUNDED/REVERSED` and `CUSTOMER.DISPUTE.CREATED/UPDATED/RESOLVED` (disputes alert the admin's phone), or updates the event list on an existing registration, and saves the IDs to `env.txt` and `.env`. It does not copy variables to Netlify or deploy. The old `PAYPAL_PRODUCT_ID` and `PAYPAL_*_PLAN_ID` variables are no longer used.

## Checkout and recovery

1. The academy form uses the existing account/OTP endpoint. Existing account owners must enter their current password.
2. `create-paypal-subscription` checks account ownership and opens a checkout row. No money moves at this step.
3. Each checkout has a random ID and a separate secret capability. Only the capability's hash is stored in PostgreSQL. The browser keeps the capability in session storage so a reload resumes the same checkout. It never stores the account password.
4. `paypal-card-order` (`create`) opens a PayPal order for the server's own amount; browser-supplied amounts are ignored. `paypal-card-order` (`capture`) accepts only the latest order of the owning checkout. It claims the row (`CAPTURING`) so two tabs cannot charge twice, checks the 3-D Secure outcome, then captures. The capture must match the amount, currency and checkout before onboarding is granted.
5. A lost capture response is reconciled by `verify-paypal-subscription`, which reads the order back from PayPal instead of charging again. Pending captures are polled until they settle.
6. Signed webhooks re-read the capture from PayPal before applying it, so redelivered or stale events cannot apply an outdated status. Invalid signatures are rejected. Provider failures return HTTP 503 so delivery is retried.
7. Declines, pending captures, refunds, reversals, declined renewals, suspensions and disputes each raise one admin alert. They are keyed by capture and status, or by dispute, so redelivery never repeats one. See `guides/NOTIFICATION_ENGINE.md`.

## Verification

- `npm run test:paypal`: 16 handler regressions with in-memory PostgreSQL and controlled PayPal responses. They cover both currencies, server-owned pricing, card vaulting, declines and retry, 3-D Secure failure, stale/foreign orders, double capture, lost responses, pending payments, amount mismatch, monthly renewals, decline → suspend, outage retries, webhooks, and dashboard membership.
- `npm run test:checkout`: 19 existing signup and Stripe recovery regressions.
- `npm run build` succeeds. The `/paypal` bundle contains PayPal card fields only, with no Stripe code and no PayPal button.

No live card payment has been made. A real low-risk live purchase (then a refund) is still required to prove the account's card and vault eligibility end to end.
