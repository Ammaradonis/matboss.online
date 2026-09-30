import './envLoader';
import type { Config } from '@netlify/functions';
import pool from './db';
import { chargeRenewal, ensurePayPalTables, PAID_STATUSES, type PayPalCheckout } from './lib/paypal-store';

// Hourly: charge the saved card for every card subscription whose monthly
// renewal (or retry after a decline) is due. Scheduled functions have a short
// execution limit, so each run handles a bounded batch; the rest wait an hour.
const BATCH = 10;
const TIME_BUDGET_MS = 20000;

export default async () => {
  const started = Date.now();
  const summary = { paid: 0, declined: 0, retry: 0 };
  try {
    await ensurePayPalTables();
    const due = await pool.query<{ checkout_id: string }>(`SELECT checkout_id FROM paypal_checkouts
      WHERE status = ANY($1) AND paid_at IS NOT NULL AND COALESCE(retry_at, next_billing_time) <= NOW()
      ORDER BY COALESCE(retry_at, next_billing_time) LIMIT $2`, [PAID_STATUSES, BATCH]);
    for (const { checkout_id } of due.rows) {
      if (Date.now() - started > TIME_BUDGET_MS) break;
      // The lock keeps overlapping runs from charging the same renewal.
      const claimed = await pool.query<PayPalCheckout>(`UPDATE paypal_checkouts SET renewal_lock = NOW()
        WHERE checkout_id = $1 AND status = ANY($2) AND COALESCE(retry_at, next_billing_time) <= NOW()
          AND (renewal_lock IS NULL OR renewal_lock < NOW() - INTERVAL '10 minutes') RETURNING *`, [checkout_id, PAID_STATUSES]);
      if (!claimed.rows[0]) continue;
      summary[await chargeRenewal(claimed.rows[0])]++;
    }
  } catch (error) {
    console.error('PayPal renewals run failed', error instanceof Error ? error.name : 'SERVICE_ERROR');
  }
  console.log('PayPal renewals', JSON.stringify(summary));
  return new Response(null, { status: 204 });
};

export const config: Config = { schedule: '@hourly' };
