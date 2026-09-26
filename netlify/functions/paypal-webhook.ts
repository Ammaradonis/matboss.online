import './envLoader';
import type { Context } from '@netlify/functions';
import pool from './db';
import { paypalFailure, paypalJson, paypalRequest } from './lib/paypal';
import { ensurePayPalTables, syncPayPalCheckout, type PayPalCheckout } from './lib/paypal-store';

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const event = await req.json().catch(() => null);
  if (!event?.id || !event?.event_type || !event?.resource) return paypalJson(400, { error: 'Invalid webhook event.' });
  const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
  if (!webhookId) return paypalJson(503, { error: 'Webhook is not configured.' });
  const fields = ['auth_algo', 'cert_url', 'transmission_id', 'transmission_sig', 'transmission_time'] as const;
  const signature: Record<string, string> = {};
  for (const field of fields) {
    const value = req.headers.get(`paypal-${field.replaceAll('_', '-')}`);
    if (!value) return paypalJson(400, { error: 'Missing webhook signature.' });
    signature[field] = value;
  }
  try {
    const verification = await paypalRequest('/v1/notifications/verify-webhook-signature', {
      method: 'POST', body: { ...signature, webhook_id: webhookId, webhook_event: event },
    });
    if (verification.verification_status !== 'SUCCESS') return paypalJson(400, { error: 'Invalid webhook signature.' });
    const subscriptionId = event.event_type.startsWith('BILLING.SUBSCRIPTION.') ? event.resource.id : event.resource.billing_agreement_id;
    if (typeof subscriptionId !== 'string' || !/^I-[A-Z0-9]+$/.test(subscriptionId)) return paypalJson(200, { received: true });
    await ensurePayPalTables();
    const checkout = (await pool.query<PayPalCheckout>('SELECT * FROM paypal_checkouts WHERE subscription_id = $1', [subscriptionId])).rows[0];
    if (checkout) await syncPayPalCheckout(checkout);
    // Sync fetches current PayPal state, so redelivery and out-of-order events
    // cannot overwrite it with a stale status supplied in the webhook payload.
    return paypalJson(200, { received: true });
  } catch (error) { return paypalFailure(error); }
};
