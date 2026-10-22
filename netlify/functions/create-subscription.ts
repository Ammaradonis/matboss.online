import './envLoader';
import type { Context } from '@netlify/functions';
import Stripe from 'stripe';
import pool from './db';
import { createPaymentLink } from './lib/payment-links';

const headers = { 'Content-Type': 'application/json' };

type CheckoutPlanKey = 'us' | 'uk' | 'au' | 'ca' | 'eu';

interface CheckoutPlan {
  key: CheckoutPlanKey;
  market: string;
  currency: 'usd' | 'gbp' | 'aud' | 'cad' | 'eur';
  setupFee: number;
  firstMonth: number;
  monthlyPriceEnv: 'STRIPE_MONTHLY_PRICE_ID' | 'STRIPE_UK_MONTHLY_PRICE_ID' | 'STRIPE_AU_MONTHLY_PRICE_ID' | 'STRIPE_CA_MONTHLY_PRICE_ID' | 'STRIPE_EU_MONTHLY_PRICE_ID';
  description: string;
  paymentMethodOptions: Stripe.PaymentIntentCreateParams.PaymentMethodOptions;
}

const CARD_REUSABLE_OPTIONS = {
  card: {
    setup_future_usage: 'off_session',
  },
  paypal: {
    setup_future_usage: 'off_session',
  },
  link: {
    setup_future_usage: 'off_session',
  },
  amazon_pay: {
    setup_future_usage: 'off_session',
  },
} satisfies Stripe.PaymentIntentCreateParams.PaymentMethodOptions;

const CHECKOUT_PLANS: Record<CheckoutPlanKey, CheckoutPlan> = {
  us: {
    key: 'us',
    market: 'us',
    currency: 'usd',
    setupFee: 11900,
    firstMonth: 19700,
    monthlyPriceEnv: 'STRIPE_MONTHLY_PRICE_ID',
    description: 'MatBoss Enrollment Engine - Setup ($119) + First Month ($197)',
    paymentMethodOptions: {
      ...CARD_REUSABLE_OPTIONS,
      us_bank_account: {
        setup_future_usage: 'off_session',
        transaction_purpose: 'services',
        verification_method: 'automatic',
      },
    },
  },
  uk: {
    key: 'uk',
    market: 'uk',
    currency: 'gbp',
    setupFee: 11900,
    firstMonth: 19700,
    monthlyPriceEnv: 'STRIPE_UK_MONTHLY_PRICE_ID',
    description: 'MatBoss Enrollment Engine UK - Setup (£119) + First Month (£197)',
    paymentMethodOptions: CARD_REUSABLE_OPTIONS,
  },
  au: {
    key: 'au',
    market: 'au',
    currency: 'aud',
    setupFee: 26800,
    firstMonth: 27800,
    monthlyPriceEnv: 'STRIPE_AU_MONTHLY_PRICE_ID',
    description: 'MatBoss Enrollment Engine AU - Setup (A$268) + First Month (A$278)',
    paymentMethodOptions: CARD_REUSABLE_OPTIONS,
  },
  ca: {
    key: 'ca',
    market: 'ca',
    currency: 'cad',
    setupFee: 16600,
    firstMonth: 27500,
    monthlyPriceEnv: 'STRIPE_CA_MONTHLY_PRICE_ID',
    description: 'MatBoss Enrollment Engine CA - Setup (C$166) + First Month (C$275)',
    paymentMethodOptions: CARD_REUSABLE_OPTIONS,
  },
  eu: {
    key: 'eu',
    market: 'eu',
    currency: 'eur',
    setupFee: 11900,
    firstMonth: 19700,
    monthlyPriceEnv: 'STRIPE_EU_MONTHLY_PRICE_ID',
    description: 'MatBoss Enrollment Engine EU - Setup (€119) + First Month (€197)',
    paymentMethodOptions: CARD_REUSABLE_OPTIONS,
  },
};

function resolveCheckoutPlan(value: unknown): CheckoutPlan | null {
  if (value === undefined || value === null || value === '' || value === 'us') {
    return CHECKOUT_PLANS.us;
  }
  if (value === 'uk') {
    return CHECKOUT_PLANS.uk;
  }
  if (value === 'au') {
    return CHECKOUT_PLANS.au;
  }
  if (value === 'ca') {
    return CHECKOUT_PLANS.ca;
  }
  if (value === 'eu') {
    return CHECKOUT_PLANS.eu;
  }
  return null;
}

export default async (req: Request, _context: Context) => {
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers },
    );
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    console.error('Missing env vars - STRIPE_SECRET_KEY');
    return new Response(
      JSON.stringify({ error: 'Payment service is not configured. (Missing STRIPE_SECRET_KEY)' }),
      { status: 500, headers },
    );
  }

  const stripe = new Stripe(secretKey, { apiVersion: '2026-03-25.dahlia' });

  try {
    const body = await req.json();
    const {
      school_name,
      owner_name,
      email,
      phone,
      num_students,
      current_software,
      monthly_trial_volume,
      no_show_rate,
      student_value,
      student_lifetime_months,
      plan: requestedPlan,
    } = body;

    if (!school_name || !owner_name || !email || !phone || !num_students || !current_software) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers },
      );
    }

    const plan = resolveCheckoutPlan(requestedPlan);
    if (!plan) {
      return new Response(
        JSON.stringify({ error: 'Unsupported checkout plan.' }),
        { status: 400, headers },
      );
    }

    const priceId = process.env[plan.monthlyPriceEnv];
    if (!priceId) {
      console.error('Missing env vars -', plan.monthlyPriceEnv);
      return new Response(
        JSON.stringify({ error: `Payment service is not configured. (Missing ${plan.monthlyPriceEnv})` }),
        { status: 500, headers },
      );
    }

    const total = plan.setupFee + plan.firstMonth;

    // 1. Create a Stripe Customer (needed later for the subscription)
    const customer = await stripe.customers.create({
      name: owner_name,
      email,
      phone,
      metadata: {
        school_name,
        num_students: String(num_students),
        current_software,
        monthly_trial_volume: String(monthly_trial_volume || ''),
        no_show_rate: String(no_show_rate || ''),
        student_value: String(student_value || ''),
        student_lifetime_months: String(student_lifetime_months || ''),
        checkout_plan: plan.key,
        market: plan.market,
      },
    });

    // 2. Create a PaymentIntent using automatic_payment_methods so Stripe
    //    dynamically shows every eligible method enabled in the Dashboard.
    //    setup_future_usage is set per-method (not top-level) so Stripe does
    //    not filter out methods whose saving it can't verify upfront.
    //    The webhook attaches the payment method to the customer regardless.
    //    Enabled methods in the Dashboard: Cards, Amazon Pay, Apple Pay,
    //    Google Pay, Link, PayPal, ACH Direct Debit. Apple Pay and Google
    //    Pay tokenize as card payment methods and inherit card.setup_future_usage.
    const paymentIntent = await stripe.paymentIntents.create({
      amount: total,
      currency: plan.currency,
      customer: customer.id,
      automatic_payment_methods: { enabled: true },
      payment_method_options: plan.paymentMethodOptions,
      metadata: {
        school_name,
        owner_name,
        email,
        phone,
        num_students: String(num_students),
        current_software,
        monthly_trial_volume: String(monthly_trial_volume || ''),
        no_show_rate: String(no_show_rate || ''),
        student_value: String(student_value || ''),
        student_lifetime_months: String(student_lifetime_months || ''),
        price_id: priceId,           // webhook reads this to create the subscription
        setup_fee: String(plan.setupFee),
        first_month: String(plan.firstMonth),
        currency: plan.currency,
        checkout_plan: plan.key,
        market: plan.market,
      },
      receipt_email: email,
      description: plan.description,
    });

    // The payment form is about to render, which is the moment a shareable
    // payment link makes sense: the account exists and is verified, so the
    // recipient only ever enters payment details. A failure here must never
    // block the buyer's own checkout.
    let paymentLink: { url: string; expiresAt: string } | null = null;
    try {
      const account = (await pool.query<{ user_id: string; email_verified_at: Date | null }>(
        'SELECT user_id, email_verified_at FROM users WHERE email = $1',
        [String(email).trim().toLowerCase()],
      )).rows[0];

      if (account?.email_verified_at) {
        paymentLink = await createPaymentLink(req, {
          provider: 'stripe',
          plan: plan.key,
          userId: account.user_id,
          stripePaymentIntentId: paymentIntent.id,
          profile: {
            school_name: String(school_name).trim(),
            owner_name: String(owner_name).trim(),
            email: String(email).trim().toLowerCase(),
            phone: String(phone).trim(),
            num_students: String(num_students).trim(),
            current_software: String(current_software).trim(),
            monthly_trial_volume: String(monthly_trial_volume || '').trim(),
            no_show_rate: String(no_show_rate || '').trim(),
            student_value: String(student_value || '').trim(),
            student_lifetime_months: String(student_lifetime_months || '').trim(),
          },
        });
      }
    } catch (error: any) {
      console.error('Payment link creation failed:', error?.message || 'unknown error');
    }

    return new Response(
      JSON.stringify({
        clientSecret: paymentIntent.client_secret,
        ...(paymentLink ? { paymentLink } : {}),
      }),
      { status: 200, headers },
    );
  } catch (err: any) {
    console.error('Payment setup failed:', err.message, err.stack);
    return new Response(
      JSON.stringify({ error: err.message || 'Payment setup failed. Please try again.' }),
      { status: 500, headers },
    );
  }
};
