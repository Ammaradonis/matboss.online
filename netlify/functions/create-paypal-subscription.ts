import './envLoader';
import type { Context } from '@netlify/functions';
import pool from './db';
import { verifyPassword } from './lib/password';
import { PAYPAL_MARKETS, paypalConfig, paypalFailure, paypalJson, resolvePayPalMarket } from './lib/paypal';
import { createPaymentLink } from './lib/payment-links';
import { checkoutPublicState, ensurePayPalTables, getPayPalCheckout, hashCheckoutToken, syncPayPalCheckout, tokenMatches, validCheckoutCredentials } from './lib/paypal-store';

const requiredFields = ['school_name', 'owner_name', 'email', 'phone', 'num_students', 'current_software'] as const;
const optionalFields = ['monthly_trial_volume', 'no_show_rate', 'student_value', 'student_lifetime_months'] as const;

// Opens a card subscription checkout for a verified account. No money moves
// here: the card is charged by paypal-card-order once the buyer submits it.
export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  const market = resolvePayPalMarket(body?.plan);
  if (!market || !validCheckoutCredentials(body?.checkoutId, body?.checkoutToken)) return paypalJson(400, { error: 'Invalid checkout request.' });
  try {
    const config = paypalConfig();
    await ensurePayPalTables();
    let checkout = await getPayPalCheckout(body.checkoutId);
    if (checkout && (!tokenMatches(checkout, body.checkoutToken) || checkout.market !== market)) return paypalJson(403, { error: 'This checkout could not be verified.' });

    if (!checkout) {
      const profile: Record<string, string> = {};
      for (const name of [...requiredFields, ...optionalFields]) {
        profile[name] = typeof body[name] === 'string' ? body[name].trim() : '';
        if (profile[name].length > 250) return paypalJson(400, { error: 'An account detail is too long.' });
      }
      profile.email = profile.email.toLowerCase();
      if (requiredFields.some(name => !profile[name]) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email)
        || !/^\d+$/.test(profile.num_students)) return paypalJson(400, { error: 'Complete the required academy details.' });
      if (typeof body.password !== 'string' || body.password.length > 256) return paypalJson(401, { error: 'Enter your account password to continue.' });
      const account = (await pool.query('SELECT user_id, password_hash, email_verified_at, status FROM users WHERE email = $1', [profile.email])).rows[0];
      if (!account || !verifyPassword(body.password, account.password_hash)) return paypalJson(401, { error: 'Enter your current account password to continue.' });
      if (!account.email_verified_at && account.status !== 'email_delivery_failed') return paypalJson(403, { error: 'Verify your email before continuing to payment.' });
      const existing = (await pool.query(`SELECT checkout_id FROM paypal_checkouts
        WHERE user_id = $1 AND market = $2 AND status IN ('ACTIVE', 'PAST_DUE', 'PENDING', 'CAPTURING') LIMIT 1`, [account.user_id, market])).rows[0];
      if (existing) return paypalJson(409, { error: 'You already have an active subscription for this plan.' });

      await pool.query(`INSERT INTO paypal_checkouts (checkout_id, token_hash, user_id, market, profile, status)
        VALUES ($1, $2, $3, $4, $5, 'OPEN') ON CONFLICT (checkout_id) DO NOTHING`,
      [body.checkoutId, hashCheckoutToken(body.checkoutToken), account.user_id, market, JSON.stringify(profile)]);
      checkout = await getPayPalCheckout(body.checkoutId);
      if (!checkout || !tokenMatches(checkout, body.checkoutToken) || checkout.market !== market) return paypalJson(403, { error: 'This checkout could not be verified.' });
    } else {
      checkout = await syncPayPalCheckout(checkout);
    }
    // The card form is about to render for a verified account, so sharing the
    // payment is now a matter of sending the link. A link failure must never
    // block the buyer's own checkout, and a settled or unverified checkout gets
    // no new link.
    const publicState = checkoutPublicState(checkout);
    let paymentLink: { url: string; expiresAt: string } | null = null;
    if (publicState.status === 'payment_required') {
      try {
        const verified = (await pool.query('SELECT email_verified_at FROM users WHERE user_id = $1', [checkout.user_id])).rows[0];
        if (verified?.email_verified_at) {
          paymentLink = await createPaymentLink(req, {
            provider: 'paypal',
            plan: market,
            userId: checkout.user_id,
            paypalCheckoutId: checkout.checkout_id,
            profile: checkout.profile,
          });
        }
      } catch (error: any) {
        console.error('PayPal payment link creation failed:', error?.message || 'unknown error');
      }
    }
    return paypalJson(200, {
      ...publicState, clientId: config.clientId, currency: PAYPAL_MARKETS[market].currency, mode: config.mode,
      ...(paymentLink ? { paymentLink } : {}),
    });
  } catch (error) { return paypalFailure(error); }
};
