import './envLoader';
import type { Config } from '@netlify/functions';
import { hasDatabaseConfig } from './lib/database';
import { runEngine } from './lib/notify-engine';

// Every 5 minutes: the notification engine's scheduled work (see lib/notify-engine):
// held and retried alerts, escalations, holiday / call / watch-window reminders,
// the daily digest and the website monitors. Runs with nothing due skip without
// touching the database.
export default async () => {
  if (!hasDatabaseConfig()) return new Response(null, { status: 204 });
  const result = await runEngine(new Date());
  if (!result.skipped) console.log('Notification engine', JSON.stringify(result));
  return new Response(null, { status: 204 });
};

export const config: Config = { schedule: '*/5 * * * *' };
