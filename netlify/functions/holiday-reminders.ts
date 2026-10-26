import './envLoader';
import type { Config } from '@netlify/functions';
import { sendDueHolidayReminders } from './lib/vienna-holidays';

// Hourly: pushes the Vienna holiday reminders that are due (see lib/vienna-holidays).
// Most runs find nothing due and never touch the database.
export default async () => {
  console.log('Holiday reminders', JSON.stringify(await sendDueHolidayReminders(new Date())));
  return new Response(null, { status: 204 });
};

export const config: Config = { schedule: '@hourly' };
