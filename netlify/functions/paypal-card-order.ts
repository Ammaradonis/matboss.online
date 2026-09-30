import './envLoader';
import type { Context } from '@netlify/functions';
import pool from './db';
import {
  authenticationAllowed, initialOrderBody, isCardDecline, PAYPAL_MARKETS, paypalConfig, paypalFailure, paypalJson, paypalRequest,
} from './lib/paypal';
import {
  checkoutPublicState, ensurePayPalTables, getPayPalCheckout, PAID_STATUSES, recordInitialOrder, syncPayPalCheckout,
  tokenMatches, validCheckoutCredentials, validOrderId, type PayPalCheckout,
} from './lib/paypal-store';

const DECLINED = 'Your card was declined. Check the card details or use a different card.';
const PAYABLE = ['OPEN', 'DECLINED', 'CREATING', 'APPROVAL_PENDING'];

// Card checkout for the initial setup fee + first month, driven by PayPal's
// hosted card fields: action "create" opens a PayPal order for the server's
// own amount, action "capture" charges the card the buyer entered.
export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const body = await req.json().catch(() => null);
  if (!validCheckoutCredentials(body?.checkoutId, body?.checkoutToken)) return paypalJson(400, { error: 'Invalid checkout details.' });
  try {
    const config = paypalConfig();
    await ensurePayPalTables();
    let checkout = await getPayPalCheckout(body.checkoutId);
    if (!checkout || !tokenMatches(checkout, body.checkoutToken)) return paypalJson(403, { error: 'This checkout could not be verified.' });
    const state = (row: PayPalCheckout) => paypalJson(200, {
      ...checkoutPublicState(row), clientId: config.clientId, currency: PAYPAL_MARKETS[row.market].currency, mode: config.mode,
    });

    if (body.action === 'create') {
      checkout = await syncPayPalCheckout(checkout);
      if (!PAYABLE.includes(checkout.status)) return paypalJson(409, { error: 'This checkout is already paid or still processing.' });
      const order = await paypalRequest('/v2/checkout/orders', { method: 'POST', body: initialOrderBody(checkout.checkout_id, checkout.market) });
      if (!validOrderId(order.id)) throw new Error('Invalid order response');
      const saved = await pool.query(`UPDATE paypal_checkouts SET order_id = $2, updated_at = NOW()
        WHERE checkout_id = $1 AND status = ANY($3) RETURNING checkout_id`, [checkout.checkout_id, order.id, PAYABLE]);
      if (!saved.rowCount) return paypalJson(409, { error: 'This checkout is already paid or still processing.' });
      return paypalJson(200, { orderId: order.id });
    }

    if (body.action === 'capture') {
      if (!validOrderId(body.orderId)) return paypalJson(400, { error: 'Invalid checkout details.' });
      if (PAID_STATUSES.includes(checkout.status) || checkout.status === 'PENDING') return state(checkout);
      // Claim the capture so two tabs cannot charge the same checkout twice;
      // only the most recently created order for this checkout is accepted.
      const claimed = await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts SET status = 'CAPTURING', updated_at = NOW()
        WHERE checkout_id = $1 AND order_id = $2 AND status = ANY($3) RETURNING *`, [checkout.checkout_id, body.orderId, PAYABLE]);
      if (!claimed.rows[0]) return state(await syncPayPalCheckout(checkout));
      checkout = claimed.rows[0];
      const release = async (status: string) => {
        await pool.query(`UPDATE paypal_checkouts SET status = $2, updated_at = NOW() WHERE checkout_id = $1 AND status = 'CAPTURING'`,
          [checkout!.checkout_id, status]);
      };

      let order = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(body.orderId)}`);
      if (order.status !== 'COMPLETED') {
        if (!authenticationAllowed(order)) {
          await release('DECLINED');
          return paypalJson(402, { error: 'Your bank could not verify this card. Try again or use a different card.' });
        }
        try {
          order = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(body.orderId)}/capture`, { method: 'POST', requestId: `capture-${body.orderId}` });
        } catch (error) {
          if (isCardDecline(error)) { await release('DECLINED'); return paypalJson(402, { error: DECLINED }); }
          throw error;
        }
      }
      const result = await recordInitialOrder(checkout, order);
      if (result.status === 'DECLINED') return paypalJson(402, { error: DECLINED });
      return state(result);
    }
    return paypalJson(400, { error: 'Invalid checkout request.' });
  } catch (error) { return paypalFailure(error); }
};
