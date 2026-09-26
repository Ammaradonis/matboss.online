import './envLoader';
import type { Context } from '@netlify/functions';
import pool from './db';
import { verifyPassword } from './lib/password';
import { PAYPAL_MARKETS, paypalConfig, paypalFailure, paypalJson, paypalPlanId, paypalRequest, paypalSiteOrigin, resolvePayPalMarket, validatePayPalPlan } from './lib/paypal';
import { checkoutPublicState, ensurePayPalTables, getPayPalCheckout, hashCheckoutToken, syncPayPalCheckout, tokenMatches, validCheckoutCredentials } from './lib/paypal-store';

const requiredFields = ['school_name', 'owner_name', 'email', 'phone', 'num_students', 'current_software'] as const;
const optionalFields = ['monthly_trial_volume', 'no_show_rate', 'student_value', 'student_lifetime_months'] as const;

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  const market = resolvePayPalMarket(body?.plan);
  if (!market || !validCheckoutCredentials(body?.checkoutId, body?.checkoutToken)) return paypalJson(400, { error: 'Invalid PayPal checkout request.' });
  try {
    const config = paypalConfig();
    const planId = paypalPlanId(market);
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
      if (!account.email_verified_at && account.status !== 'email_delivery_failed') return paypalJson(403, { error: 'Verify your email before continuing to PayPal.' });
      const existing = (await pool.query(`SELECT checkout_id FROM paypal_checkouts WHERE user_id = $1 AND market = $2 AND status = 'ACTIVE' LIMIT 1`, [account.user_id, market])).rows[0];
      if (existing) return paypalJson(409, { error: 'You already have an active PayPal subscription for this plan.' });

      // Verify server configuration before creating a subscription; prices and
      // plan IDs are never supplied or overridden by the browser.
      validatePayPalPlan(await paypalRequest(`/v1/billing/plans/${planId}`), market);
      await pool.query(`INSERT INTO paypal_checkouts (checkout_id, token_hash, user_id, market, plan_id, profile)
        VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (checkout_id) DO NOTHING`,
      [body.checkoutId, hashCheckoutToken(body.checkoutToken), account.user_id, market, planId, JSON.stringify(profile)]);
      checkout = await getPayPalCheckout(body.checkoutId);
      if (!checkout || !tokenMatches(checkout, body.checkoutToken) || checkout.market !== market) return paypalJson(403, { error: 'This checkout could not be verified.' });
    }

    if (!checkout.subscription_id) {
      // The provider stores request IDs for 72h; never retry an unrecorded
      // creation outside that window and risk creating a second subscription.
      if (Date.now() - new Date(checkout.created_at).getTime() > 48 * 3600000) return paypalJson(409, { error: 'This checkout attempt has expired. Please contact support before starting another.' });
      const page = `${paypalSiteOrigin()}${PAYPAL_MARKETS[market].path}`;
      const subscription = await paypalRequest('/v1/billing/subscriptions', {
        method: 'POST', requestId: checkout.checkout_id,
        body: {
          plan_id: checkout.plan_id, custom_id: checkout.checkout_id,
          application_context: {
            brand_name: 'MatBoss', locale: PAYPAL_MARKETS[market].locale,
            shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW',
            return_url: `${page}?paypal_return=1&checkout_id=${checkout.checkout_id}`,
            cancel_url: `${page}?paypal_cancel=1&checkout_id=${checkout.checkout_id}`,
          },
        },
      });
      if (typeof subscription.id !== 'string' || !/^I-[A-Z0-9]+$/.test(subscription.id)) throw new Error('Invalid subscription response');
      await pool.query(`UPDATE paypal_checkouts SET subscription_id = $2, status = $3, updated_at = NOW() WHERE checkout_id = $1`, [checkout.checkout_id, subscription.id, subscription.status]);
      checkout = (await getPayPalCheckout(checkout.checkout_id))!;
    } else {
      checkout = await syncPayPalCheckout(checkout);
    }
    return paypalJson(200, { ...checkoutPublicState(checkout), clientId: config.clientId, currency: PAYPAL_MARKETS[market].currency, mode: config.mode });
  } catch (error) { return paypalFailure(error); }
};
