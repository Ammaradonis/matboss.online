import './envLoader';
import type { Context } from '@netlify/functions';
import Stripe from 'stripe';
import { notifyAdmin, paymentAlert, paymentIssueAlert } from './lib/admin-alerts';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2026-03-25.dahlia' });
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET!;
const SUCCESS_WEBHOOK_URL = process.env.PAYMENT_SUCCESSFUL_MAKE_WEBHOOK;
const FAILURE_WEBHOOK_URL = process.env.PAYMENT_FAILED_MAKE_WEBHOOK;
const DEFAULT_BANK_TRANSFER_DAYS_UNTIL_DUE = 7;

const headers = { 'Content-Type': 'application/json' };

function getPaymentMethodLabel(pm: Stripe.PaymentMethod | null | undefined): string {
  if (!pm) return 'Unknown';

  if (pm.type === 'card' && pm.card) {
    const wallet = pm.card.wallet?.type;
    if (wallet) {
      const walletLabels: Record<string, string> = {
        apple_pay: 'Apple Pay',
        google_pay: 'Google Pay',
        samsung_pay: 'Samsung Pay',
        link: 'Link',
      };
      return walletLabels[wallet] || wallet;
    }
    const brand = pm.card.brand || 'Unknown';
    const brandLabels: Record<string, string> = {
      visa: 'Visa card',
      mastercard: 'Mastercard card',
      amex: 'AMEX card',
      diners: 'Diners Club card',
      discover: 'Discover card',
      jcb: 'JCB card',
      unionpay: 'UnionPay card',
    };
    return brandLabels[brand] || `${brand} card`;
  }

  const typeLabels: Record<string, string> = {
    venmo: 'Venmo',
    paypal: 'PayPal',
    klarna: 'Klarna',
    revolut_pay: 'Revolut Pay',
    us_bank_account: 'ACH Direct Debit',
    customer_balance: 'Bank Transfer',
    link: 'Link',
    affirm: 'Affirm',
    afterpay_clearpay: 'Afterpay',
    cashapp: 'Cash App Pay',
  };
  return typeLabels[pm.type] || pm.type;
}

function getPaymentMethodLabelForMetadata(
  pm: Stripe.PaymentMethod | null | undefined,
  meta: Stripe.Metadata,
): string {
  if (pm) {
    return getPaymentMethodLabel(pm);
  }
  if (meta.recurring_payment_method === 'customer_balance' || meta.initial_payment_method === 'bank_transfer') {
    return 'Bank Transfer';
  }
  return 'Unknown';
}

async function resolvePaymentMethod(
  pi: Stripe.PaymentIntent,
  failed: boolean,
): Promise<Stripe.PaymentMethod | null> {
  if (failed && pi.last_payment_error?.payment_method) {
    return pi.last_payment_error.payment_method as Stripe.PaymentMethod;
  }
  if (pi.payment_method) {
    try {
      const pmId = typeof pi.payment_method === 'string'
        ? pi.payment_method
        : pi.payment_method.id;
      return await stripe.paymentMethods.retrieve(pmId);
    } catch {
      return null;
    }
  }
  return null;
}

async function forwardToMakeWebhook(
  url: string,
  payload: Record<string, string>,
): Promise<void> {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error(`Make.com webhook returned ${res.status}: ${await res.text()}`);
    }
  } catch (err: any) {
    console.error('Make.com webhook forward failed:', err.message);
  }
}

async function ensurePaymentMethodAttached(
  customerId: string,
  paymentMethodId: string,
  idempotencyKey: string,
): Promise<void> {
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
  const attachedCustomerId = typeof paymentMethod.customer === 'string'
    ? paymentMethod.customer
    : paymentMethod.customer?.id;

  if (!attachedCustomerId) {
    await stripe.paymentMethods.attach(
      paymentMethodId,
      { customer: customerId },
      { idempotencyKey },
    );
    return;
  }

  if (attachedCustomerId !== customerId) {
    throw new Error(
      `Payment method ${paymentMethodId} belongs to customer ${attachedCustomerId}, expected ${customerId}`,
    );
  }
}

// Subscriptions in any of these statuses block re-onboarding the same customer.
// Canceled/incomplete_expired subs are ignored so a churned customer can rejoin.
const ACTIVE_SUB_STATUSES: Stripe.Subscription.Status[] = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'incomplete',
  'paused',
];

async function findBlockingSubscription(customerId: string): Promise<Stripe.Subscription | null> {
  for (const status of ACTIVE_SUB_STATUSES) {
    const result = await stripe.subscriptions.list({ customer: customerId, status, limit: 1 });
    if (result.data.length > 0) {
      return result.data[0];
    }
  }
  return null;
}

function getSubscriptionMetadata(meta: Stripe.Metadata): Record<string, string> {
  return {
    school_name: meta.school_name || '',
    owner_name: meta.owner_name || '',
    email: meta.email || '',
    phone: meta.phone || '',
    num_students: meta.num_students || '',
    current_software: meta.current_software || '',
    monthly_trial_volume: meta.monthly_trial_volume || '',
    no_show_rate: meta.no_show_rate || '',
    student_value: meta.student_value || '',
    student_lifetime_months: meta.student_lifetime_months || '',
    currency: meta.currency || '',
    checkout_plan: meta.checkout_plan || '',
    market: meta.market || '',
  };
}

function formatMinorCurrency(amountMinor: string | undefined, currency: string | undefined): string {
  const parsed = Number.parseInt(amountMinor || '', 10);
  const normalizedCurrency = (currency || 'usd').toUpperCase();
  if (!Number.isFinite(parsed)) {
    if (normalizedCurrency === 'GBP') return '£197';
    if (normalizedCurrency === 'AUD') return 'A$278';
    if (normalizedCurrency === 'CAD') return 'C$275';
    if (normalizedCurrency === 'EUR') return '€197';
    return '$197';
  }

  try {
    const locale = normalizedCurrency === 'EUR' ? 'fr-FR' : (normalizedCurrency === 'GBP' ? 'en-GB' : 'en-US');
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: normalizedCurrency,
      maximumFractionDigits: 0,
    }).format(parsed / 100);
  } catch {
    return `${normalizedCurrency} ${(parsed / 100).toFixed(0)}`;
  }
}

function getBankTransferDaysUntilDue(meta: Stripe.Metadata): number {
  const parsed = Number.parseInt(meta.invoice_days_until_due || '', 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return DEFAULT_BANK_TRANSFER_DAYS_UNTIL_DUE;
}

function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacySubscription = (invoice as Stripe.Invoice & {
    subscription?: string | Stripe.Subscription;
  }).subscription;

  const subscription = legacySubscription
    ?? invoice.parent?.subscription_details?.subscription
    ?? null;

  if (!subscription) return null;
  return typeof subscription === 'string' ? subscription : subscription.id;
}

// Problem alerts (failed charges, refunds, disputes, cancellations) are keyed by
// the Stripe event id, so a redelivered event alerts once.
function issueAlert(event: Stripe.Event, issue: Omit<Parameters<typeof paymentIssueAlert>[0], 'key' | 'provider'>) {
  return notifyAdmin(paymentIssueAlert({ ...issue, key: `stripe:${event.id}`, provider: 'stripe' }));
}

/** The current state of a PaymentIntent; events can arrive out of order. Null when it cannot be read. */
async function currentPaymentIntent(id: string): Promise<Stripe.PaymentIntent | null> {
  try {
    return await stripe.paymentIntents.retrieve(id);
  } catch {
    return null;
  }
}

/** The checkout metadata (school, owner) behind a charge, from its PaymentIntent. */
async function chargeMetadata(paymentIntent: string | Stripe.PaymentIntent | null | undefined): Promise<Stripe.Metadata> {
  if (!paymentIntent) return {};
  if (typeof paymentIntent !== 'string') return paymentIntent.metadata ?? {};
  return (await currentPaymentIntent(paymentIntent))?.metadata ?? {};
}

function getInvoicePaymentIntentId(invoice: Stripe.Invoice): string | null {
  const legacyPaymentIntent = (invoice as Stripe.Invoice & {
    payment_intent?: string | Stripe.PaymentIntent;
  }).payment_intent;

  const paymentIntent = legacyPaymentIntent
    ?? invoice.payments?.data.find((payment) => payment.payment.type === 'payment_intent')?.payment.payment_intent
    ?? null;

  if (!paymentIntent) return null;
  return typeof paymentIntent === 'string' ? paymentIntent : paymentIntent.id;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers },
    );
  }

  const body = await req.text();
  const sig = req.headers.get('stripe-signature');

  if (!sig) {
    return new Response(
      JSON.stringify({ error: 'Missing stripe-signature header' }),
      { status: 400, headers },
    );
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, sig, WEBHOOK_SECRET);
  } catch (err: any) {
    console.error('Webhook signature verification failed:', err.message);
    return new Response(
      JSON.stringify({ error: 'Webhook signature verification failed' }),
      { status: 400, headers },
    );
  }

  switch (event.type) {
    case 'payment_intent.requires_action': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const meta = pi.metadata;
      const isBankTransfer = meta.initial_payment_method === 'bank_transfer'
        || pi.next_action?.type === 'display_bank_transfer_instructions';

      if (!isBankTransfer || !meta.school_name) {
        console.log(`PI ${pi.id} requires action`);
        break;
      }

      const instructions = (pi.next_action as any)?.display_bank_transfer_instructions;
      console.log(
        `Bank transfer instructions issued: ${pi.id} — ${meta.school_name} (${meta.email}) — amount remaining $${((instructions?.amount_remaining ?? pi.amount) / 100).toFixed(2)}`,
      );
      await issueAlert(event, {
        title: 'Awaiting bank transfer', severity: 'normal', status: 'requires_action', reference: pi.id,
        detail: 'Bank transfer instructions were issued; the payment completes when the money arrives.',
        owner_name: meta.owner_name, school_name: meta.school_name,
        amountMinor: instructions?.amount_remaining ?? pi.amount, currency: pi.currency,
      });
      break;
    }

    case 'payment_intent.partially_funded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const meta = pi.metadata;

      if (meta.initial_payment_method !== 'bank_transfer' || !meta.school_name) {
        console.log(`PI ${pi.id} partially funded`);
        break;
      }

      const amountReceived = typeof pi.amount_received === 'number' ? pi.amount_received : 0;
      const amountRemaining = Math.max(pi.amount - amountReceived, 0);
      console.log(
        `Bank transfer partially funded: ${pi.id} — ${meta.school_name} (${meta.email}) — received $${(amountReceived / 100).toFixed(2)}, remaining $${(amountRemaining / 100).toFixed(2)}`,
      );
      await issueAlert(event, {
        title: 'Bank transfer partly received', severity: 'normal', status: 'partially_funded', reference: pi.id,
        detail: `Still due: ${(amountRemaining / 100).toFixed(2)} ${pi.currency.toUpperCase()}.`,
        owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: amountReceived, currency: pi.currency,
      });
      break;
    }

    case 'payment_intent.processing': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const meta = pi.metadata;

      if (!meta.school_name) {
        console.log(`PI ${pi.id} entered processing without metadata, skipping`);
        break;
      }

      console.log(
        `Payment processing: ${pi.id} — ${meta.school_name} (${meta.email}) — waiting on bank settlement`,
      );
      await issueAlert(event, {
        title: 'Payment processing', severity: 'low', status: 'processing', reference: pi.id,
        detail: 'Waiting for the bank to settle it; another alert follows when it succeeds or fails.',
        owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: pi.amount, currency: pi.currency,
      });
      break;
    }

    // ── Subscription invoice paid (initial + every recurring charge) ──
    case 'invoice.paid': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = getInvoiceSubscriptionId(invoice);

      if (!subId) {
        console.log(`invoice.paid ${invoice.id} — not a subscription invoice, skipping`);
        break;
      }

      const subscription = await stripe.subscriptions.retrieve(subId);
      const meta = subscription.metadata;

      console.log(
        `Subscription invoice paid: ${invoice.id} (sub ${subId}) — ${meta.school_name} (${meta.email}) — $${(invoice.amount_paid / 100).toFixed(2)}`,
      );

      let pm: Stripe.PaymentMethod | null = null;
      const piId = getInvoicePaymentIntentId(invoice);
      if (piId) {
        const pi = await stripe.paymentIntents.retrieve(piId);
        pm = await resolvePaymentMethod(pi, false);
      }

      // The first invoice covers the prepaid trial month and is $0; alert on real charges.
      if (invoice.amount_paid > 0) {
        await notifyAdmin(paymentAlert({
          key: `stripe:${invoice.id}`,
          owner_name: meta.owner_name,
          school_name: meta.school_name,
          amountMinor: invoice.amount_paid,
          currency: invoice.currency,
          method: getPaymentMethodLabelForMetadata(pm, meta),
          renewal: invoice.billing_reason === 'subscription_cycle',
        }));
      }

      if (SUCCESS_WEBHOOK_URL) {
        await forwardToMakeWebhook(SUCCESS_WEBHOOK_URL, {
          school_name: meta.school_name || '',
          owner_name: meta.owner_name || '',
          email: meta.email || '',
          phone: meta.phone || '',
          current_students: meta.num_students || '',
          current_software: meta.current_software || '',
          payment_method: getPaymentMethodLabelForMetadata(pm, meta),
          amount: String((invoice.amount_paid / 100).toFixed(2)),
          status: 'success',
        });
      }
      break;
    }

    // ── Subscription invoice payment failed (recurring charge declined, etc.) ──
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = getInvoiceSubscriptionId(invoice);

      if (!subId) {
        console.log(`invoice.payment_failed ${invoice.id} — not a subscription invoice, skipping`);
        break;
      }

      const subscription = await stripe.subscriptions.retrieve(subId);
      const meta = subscription.metadata;

      console.error(
        `Subscription invoice failed: ${invoice.id} (sub ${subId}) — ${meta.school_name} (${meta.email})`,
      );

      let pm: Stripe.PaymentMethod | null = null;
      const piId = getInvoicePaymentIntentId(invoice);
      if (piId) {
        const pi = await stripe.paymentIntents.retrieve(piId);
        pm = await resolvePaymentMethod(pi, true);
      }

      await issueAlert(event, {
        title: 'Renewal payment failed', severity: 'high', status: 'invoice_payment_failed', reference: invoice.id ?? subId,
        detail: `Stripe retries the card on its schedule${invoice.next_payment_attempt ? `; next attempt ${new Date(invoice.next_payment_attempt * 1000).toISOString().slice(0, 10)}` : ''}.`,
        owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: invoice.amount_due, currency: invoice.currency,
      });

      if (FAILURE_WEBHOOK_URL) {
        await forwardToMakeWebhook(FAILURE_WEBHOOK_URL, {
          school_name: meta.school_name || '',
          owner_name: meta.owner_name || '',
          email: meta.email || '',
          phone: meta.phone || '',
          current_students: meta.num_students || '',
          current_software: meta.current_software || '',
          payment_method: getPaymentMethodLabelForMetadata(pm, meta),
          amount: String((invoice.amount_due / 100).toFixed(2)),
          status: 'failure',
        });
      }
      break;
    }

    // ── First payment succeeded — create the recurring subscription ──
    case 'payment_intent.succeeded': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const meta = pi.metadata;

      if (!meta.school_name) {
        console.log(`PI ${pi.id} succeeded — no metadata, skipping`);
        break;
      }

      console.log(`Payment succeeded: ${pi.id} — ${meta.school_name} (${meta.email})`);

      const pm = await resolvePaymentMethod(pi, false);

      await notifyAdmin(paymentAlert({
        key: `stripe:${pi.id}`,
        owner_name: meta.owner_name,
        school_name: meta.school_name,
        amountMinor: pi.amount_received || pi.amount,
        currency: pi.currency,
        method: getPaymentMethodLabelForMetadata(pm, meta),
      }));

      // ── Create the monthly subscription if this PI has a price_id ──
      if (meta.price_id) {
        try {
          if (!pi.customer) {
            throw new Error(`PI ${pi.id} has no customer for recurring billing`);
          }
          const customerId = typeof pi.customer === 'string' ? pi.customer : pi.customer.id;
          const isBankTransferFlow = meta.initial_payment_method === 'bank_transfer';
          const pmId = typeof pi.payment_method === 'string'
            ? pi.payment_method
            : pi.payment_method?.id;
          // Keep the request identical across retries using the same idempotency
          // key, and count the prepaid month from the successful payment event.
          const trialEnd = event.created + 30 * 24 * 60 * 60;

          // Guard: skip if customer already has a billable subscription (webhook retry).
          // Idempotency keys below provide a second layer: if Stripe redelivers this
          // event between the list-check and the create, the keyed create returns the
          // original subscription rather than making a duplicate.
          const blocking = await findBlockingSubscription(customerId);
          if (blocking) {
            console.log(`Customer ${customerId} already has subscription ${blocking.id} (status=${blocking.status}), skipping`);
          } else if (isBankTransferFlow) {
            const daysUntilDue = getBankTransferDaysUntilDue(meta);
            const subscription = await stripe.subscriptions.create({
              customer: customerId,
              items: [{ price: meta.price_id }],
              collection_method: 'send_invoice',
              days_until_due: daysUntilDue,
              payment_settings: {
                payment_method_types: ['customer_balance'],
              },
              trial_end: trialEnd,
              metadata: {
                ...getSubscriptionMetadata(meta),
                recurring_payment_method: 'customer_balance',
                initial_payment_method: 'bank_transfer',
              },
            }, {
              idempotencyKey: `sub-from-pi-${pi.id}`,
            });
            console.log(
              `Bank transfer subscription created: ${subscription.id} for ${meta.school_name} — monthly invoices start ${new Date(trialEnd * 1000).toISOString()} with ${daysUntilDue} day payment terms`,
            );
          } else if (pmId) {
            // setup_future_usage already saves eligible methods; only attach if Stripe has not done so yet
            await ensurePaymentMethodAttached(customerId, pmId, `pm-attach-${pi.id}`);
            await stripe.customers.update(customerId, {
              invoice_settings: { default_payment_method: pmId },
            }, {
              idempotencyKey: `cus-default-pm-${pi.id}`,
            });

            // The first month was already paid by this PaymentIntent.
            const subscription = await stripe.subscriptions.create({
              customer: customerId,
              items: [{ price: meta.price_id }],
              default_payment_method: pmId,
              trial_end: trialEnd,
              metadata: getSubscriptionMetadata(meta),
            }, {
              idempotencyKey: `sub-from-pi-${pi.id}`,
            });
            console.log(`Subscription created: ${subscription.id} for ${meta.school_name} — bills ${formatMinorCurrency(meta.first_month, meta.currency)}/mo starting ${new Date(trialEnd * 1000).toISOString()}`);
          } else {
            throw new Error(`PI ${pi.id} has no reusable payment method for recurring billing`);
          }
        } catch (subErr: any) {
          console.error('Subscription creation failed after payment:', subErr.message);
          // The charge succeeded, but recurring setup did not. Let Stripe retry
          // and do not signal successful onboarding to downstream automation yet.
          return new Response(
            JSON.stringify({ error: 'Subscription setup failed. Please retry this event.' }),
            { status: 500, headers },
          );
        }
      }

      if (SUCCESS_WEBHOOK_URL) {
        await forwardToMakeWebhook(SUCCESS_WEBHOOK_URL, {
          school_name: meta.school_name || '',
          owner_name: meta.owner_name || '',
          email: meta.email || '',
          phone: meta.phone || '',
          current_students: meta.num_students || '',
          current_software: meta.current_software || '',
          currency: meta.currency || '',
          checkout_plan: meta.checkout_plan || '',
          market: meta.market || '',
          monthly_amount: formatMinorCurrency(meta.first_month, meta.currency),
          payment_method: getPaymentMethodLabelForMetadata(pm, meta),
          status: 'success',
        });
      }
      break;
    }

    // ── First payment failed ──
    case 'payment_intent.payment_failed': {
      const pi = event.data.object as Stripe.PaymentIntent;
      const meta = pi.metadata;

      if (!meta.school_name) {
        console.log(`PI ${pi.id} failed — no metadata, skipping`);
        break;
      }

      console.error(
        `Payment failed: ${pi.id} — ${meta.school_name} (${meta.email}) — ${pi.last_payment_error?.message}`,
      );

      const pm = await resolvePaymentMethod(pi, true);

      // A failed attempt reported after the payment went through (out of order) is no longer news.
      if ((await currentPaymentIntent(pi.id))?.status !== 'succeeded') {
        await issueAlert(event, {
          title: 'Payment failed', severity: 'high', status: 'payment_failed', reference: pi.id,
          detail: [getPaymentMethodLabelForMetadata(pm, meta), pi.last_payment_error?.message].filter(Boolean).join(': '),
          owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: pi.amount, currency: pi.currency,
        });
      }

      if (FAILURE_WEBHOOK_URL) {
        await forwardToMakeWebhook(FAILURE_WEBHOOK_URL, {
          school_name: meta.school_name || '',
          owner_name: meta.owner_name || '',
          email: meta.email || '',
          phone: meta.phone || '',
          current_students: meta.num_students || '',
          current_software: meta.current_software || '',
          currency: meta.currency || '',
          checkout_plan: meta.checkout_plan || '',
          market: meta.market || '',
          monthly_amount: formatMinorCurrency(meta.first_month, meta.currency),
          payment_method: getPaymentMethodLabelForMetadata(pm, meta),
          status: 'failure',
        });
      }
      break;
    }

    // ── Subscription canceled (manual cancel, dunning failure, or end-of-cycle) ──
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription;
      const meta = sub.metadata;

      if (!meta.school_name) {
        console.log(`Subscription ${sub.id} deleted — no metadata, skipping`);
        break;
      }

      console.log(
        `Subscription canceled: ${sub.id} — ${meta.school_name} (${meta.email}) — reason=${sub.cancellation_details?.reason ?? 'unknown'}`,
      );

      await issueAlert(event, {
        title: 'Subscription cancelled', severity: 'high', status: 'canceled', reference: sub.id,
        detail: `Reason: ${(sub.cancellation_details?.reason ?? 'not given').replace(/_/g, ' ')}.`,
        owner_name: meta.owner_name, school_name: meta.school_name,
      });

      if (FAILURE_WEBHOOK_URL) {
        await forwardToMakeWebhook(FAILURE_WEBHOOK_URL, {
          school_name: meta.school_name || '',
          owner_name: meta.owner_name || '',
          email: meta.email || '',
          phone: meta.phone || '',
          current_students: meta.num_students || '',
          current_software: meta.current_software || '',
          payment_method: getPaymentMethodLabelForMetadata(null, meta),
          status: 'canceled',
        });
      }
      break;
    }

    // ── Subscription status change (past_due, paused, resumed, etc.) ──
    // Only forward when the status itself changed; ignore noisy field updates.
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const previous = event.data.previous_attributes as Partial<Stripe.Subscription> | undefined;

      if (!previous || previous.status === undefined || previous.status === sub.status) {
        break;
      }

      const meta = sub.metadata;
      if (!meta.school_name) break;

      console.log(
        `Subscription status: ${sub.id} — ${meta.school_name} — ${previous.status} → ${sub.status}`,
      );
      const late = sub.status === 'past_due' || sub.status === 'unpaid';
      await issueAlert(event, {
        title: late ? 'Subscription past due' : `Subscription ${sub.status.replace(/_/g, ' ')}`,
        severity: late ? 'high' : 'low', status: sub.status, reference: sub.id,
        detail: `Was ${String(previous.status).replace(/_/g, ' ')}.`,
        owner_name: meta.owner_name, school_name: meta.school_name,
      });
      break;
    }

    // ── Refunds (full or partial), issued from the Stripe Dashboard or the API ──
    case 'charge.refunded': {
      const charge = event.data.object as Stripe.Charge;
      const meta = { ...(await chargeMetadata(charge.payment_intent)), ...charge.metadata };
      const full = charge.amount_refunded >= charge.amount;
      await issueAlert(event, {
        title: full ? 'Refund issued' : 'Partial refund issued', severity: 'normal', status: full ? 'refunded' : 'partially_refunded',
        reference: typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.id,
        detail: full ? 'The whole payment was refunded.' : `${(charge.amount_refunded / 100).toFixed(2)} of ${(charge.amount / 100).toFixed(2)} ${charge.currency.toUpperCase()} refunded.`,
        owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: charge.amount_refunded, currency: charge.currency,
      });
      break;
    }

    // ── Disputes and chargebacks ──
    case 'charge.dispute.created':
    case 'charge.dispute.closed': {
      const dispute = event.data.object as Stripe.Dispute;
      const meta = await chargeMetadata(dispute.payment_intent);
      const opened = event.type === 'charge.dispute.created';
      const respondBy = dispute.evidence_details?.due_by ? new Date(dispute.evidence_details.due_by * 1000).toISOString().slice(0, 10) : null;
      await issueAlert(event, {
        title: opened ? 'Chargeback opened' : `Dispute closed: ${dispute.status.replace(/_/g, ' ')}`,
        severity: opened ? 'critical' : 'normal', status: dispute.status, reference: dispute.id,
        detail: opened
          ? `Reason: ${dispute.reason.replace(/_/g, ' ')}.${respondBy ? ` Respond in the Stripe Dashboard by ${respondBy}.` : ''}`
          : `Reason: ${dispute.reason.replace(/_/g, ' ')}.`,
        owner_name: meta.owner_name, school_name: meta.school_name, amountMinor: dispute.amount, currency: dispute.currency,
      });
      break;
    }

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  return new Response(JSON.stringify({ received: true }), { status: 200, headers });
};
