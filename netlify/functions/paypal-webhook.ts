import './envLoader';
import type { Context } from '@netlify/functions';
import { paypalFailure, paypalJson, paypalRequest } from './lib/paypal';
import { alertPayPalDispute, applyCaptureUpdate, ensurePayPalTables } from './lib/paypal-store';

// PAYMENT.CAPTURE.REFUNDED carries the refund; its "up" link names the capture.
function captureIdFromEvent(event: any): string | null {
  if (event.event_type === 'PAYMENT.CAPTURE.REFUNDED') {
    const up = Array.isArray(event.resource.links) ? event.resource.links.find((link: any) => link?.rel === 'up')?.href : undefined;
    return typeof up === 'string' ? up.match(/\/captures\/([A-Z0-9]+)$/)?.[1] ?? null : null;
  }
  return event.event_type.startsWith('PAYMENT.CAPTURE.') ? event.resource.id : null;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') return paypalJson(405, { error: 'Method not allowed' });
  const event = await req.json().catch(() => null);
  if (!event?.id || typeof event?.event_type !== 'string' || !event?.resource) return paypalJson(400, { error: 'Invalid webhook event.' });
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
    if (event.event_type.startsWith('CUSTOMER.DISPUTE.')) {
      await alertPayPalDispute(event);
      return paypalJson(200, { received: true });
    }
    const captureId = captureIdFromEvent(event);
    if (typeof captureId !== 'string' || !/^[A-Z0-9]{10,40}$/.test(captureId)) return paypalJson(200, { received: true });
    await ensurePayPalTables();
    // Read the capture's current state rather than trusting the event, so
    // redelivered or out-of-order events cannot apply a stale status.
    const capture = await paypalRequest(`/v2/payments/captures/${encodeURIComponent(captureId)}`);
    await applyCaptureUpdate(captureId, String(capture.status));
    return paypalJson(200, { received: true });
  } catch (error) { return paypalFailure(error); }
};
