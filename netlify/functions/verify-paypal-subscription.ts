import './envLoader';
import type { Context } from '@netlify/functions';
import { PAYPAL_MARKETS, paypalConfig, paypalFailure, paypalJson } from './lib/paypal';
import { checkoutPublicState, ensurePayPalTables, getPayPalCheckout, syncPayPalCheckout, tokenMatches, validCheckoutCredentials } from './lib/paypal-store';

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!validCheckoutCredentials(body?.checkoutId, body?.checkoutToken)) return paypalJson(400, { error: 'Invalid checkout details.' });
  try {
    await ensurePayPalTables();
    const checkout = await getPayPalCheckout(body.checkoutId);
    if (!checkout || !tokenMatches(checkout, body.checkoutToken)) return paypalJson(403, { error: 'This checkout could not be verified.' });
    const config = paypalConfig();
    return paypalJson(200, {
      ...checkoutPublicState(await syncPayPalCheckout(checkout)),
      clientId: config.clientId, currency: PAYPAL_MARKETS[checkout.market].currency, mode: config.mode,
    });
  } catch (error) { return paypalFailure(error); }
};
