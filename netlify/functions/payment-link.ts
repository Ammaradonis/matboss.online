import './envLoader';
import type { Context } from '@netlify/functions';
import Stripe from 'stripe';
import { PAYPAL_MARKETS, paypalConfig, PayPalError } from './lib/paypal';
import { checkoutPublicState, ensurePayPalTables, getPayPalCheckout, syncPayPalCheckout } from './lib/paypal-store';
import {
  expirePaymentLink, getPaymentLink, markPaymentLinkPaid, paymentLinkExpired, PAYMENT_LINK_PATH_PREFIX,
  revokePaymentLink, validPaymentLinkToken, type PaymentLinkRow,
} from './lib/payment-links';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const json = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers });

// Everything the recipient needs is already saved on the link: the academy
// details, the price snapshot, and the payment intent opened by the account
// owner. The link never carries credentials and never opens a second charge.
function savedDetails(link: PaymentLinkRow) {
  return {
    provider: link.provider,
    plan: link.plan,
    profile: link.profile,
    amount: link.amount,
    expiresAt: new Date(link.expires_at).toISOString(),
  };
}

function paid(link: PaymentLinkRow) {
  return json(200, {
    status: 'paid',
    ...savedDetails(link),
    ...(link.paid_at ? { paidAt: new Date(link.paid_at).toISOString() } : {}),
  });
}

function processing(link: PaymentLinkRow) {
  return json(200, { status: 'processing', ...savedDetails(link) });
}

async function resolveStripeLink(link: PaymentLinkRow, token: string) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return json(503, { error: 'Payment is temporarily unavailable. Please try again in a moment.' });
  if (!link.stripe_payment_intent_id) return json(409, { error: 'This payment link is no longer available.' });

  const stripe = new Stripe(secretKey, { apiVersion: '2026-03-25.dahlia' });
  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe.paymentIntents.retrieve(link.stripe_payment_intent_id);
  } catch {
    return json(409, { error: 'This payment link is no longer available.' });
  }

  if (intent.status === 'succeeded') {
    return paid((await markPaymentLinkPaid(link.link_id)) || link);
  }
  if (intent.status === 'processing') return processing(link);
  if (intent.status === 'canceled') {
    await revokePaymentLink(link.link_id);
    return json(409, { error: 'This payment link was canceled. Ask the school owner to send a new one.' });
  }
  if (!intent.client_secret) return json(409, { error: 'This payment link is no longer available.' });

  return json(200, {
    status: 'open',
    ...savedDetails(link),
    clientSecret: intent.client_secret,
    returnPath: `${PAYMENT_LINK_PATH_PREFIX}/${token}`,
  });
}

async function resolvePayPalLink(link: PaymentLinkRow) {
  if (!link.paypal_checkout_id) return json(409, { error: 'This payment link is no longer available.' });

  await ensurePayPalTables();
  const stored = await getPayPalCheckout(link.paypal_checkout_id);
  if (!stored) return json(409, { error: 'This payment link is no longer available.' });

  const checkout = await syncPayPalCheckout(stored);
  const state = checkoutPublicState(checkout);
  if (state.status === 'succeeded') {
    return paid((await markPaymentLinkPaid(link.link_id)) || link);
  }
  if (state.status === 'processing') return processing(link);
  if (state.status === 'stopped') {
    await revokePaymentLink(link.link_id);
    return json(409, { error: 'This subscription is canceled or suspended. Contact MatBoss support.' });
  }

  const config = paypalConfig();
  return json(200, {
    status: 'open',
    ...savedDetails(link),
    paypal: {
      checkoutId: checkout.checkout_id,
      clientId: config.clientId,
      currency: PAYPAL_MARKETS[checkout.market].currency,
      mode: config.mode,
    },
  });
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'GET') return json(405, { error: 'Method not allowed' });

  const token = new URL(req.url).searchParams.get('token') || '';
  if (!validPaymentLinkToken(token)) return json(404, { error: 'This payment link is not valid.' });

  try {
    const link = await getPaymentLink(token);
    if (!link) return json(404, { error: 'This payment link is not valid.' });
    if (link.status === 'PAID') return paid(link);
    if (link.status === 'REVOKED') {
      return json(410, { error: 'This payment link was replaced by a newer one. Ask the school owner for the latest link.' });
    }
    if (link.status === 'EXPIRED' || paymentLinkExpired(link)) {
      await expirePaymentLink(link.link_id);
      return json(410, { error: 'This payment link has expired. Ask the school owner to send a new one.' });
    }

    return link.provider === 'stripe' ? await resolveStripeLink(link, token) : await resolvePayPalLink(link);
  } catch (error) {
    // Only safe classifications are logged; no raw exception dumps with PII.
    console.error('Payment link resolution failed', error instanceof PayPalError ? error.code : 'SERVICE_ERROR');
    return json(503, { error: 'This payment link could not be loaded. Please try again in a moment.' });
  }
};
