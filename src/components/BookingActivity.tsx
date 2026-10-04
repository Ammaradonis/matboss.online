import type { BookingActivityFeed } from '../lib/bookingProof';
import { timeAgo } from '../lib/bookingProof';

export { timeAgo };

// Standard style. Only server-confirmed reservations generate activity. No random visitors or invented identities.
export default function BookingActivity({ activity }: { activity: BookingActivityFeed | null }) {
  const messages: string[] = [];
  if (activity && activity.schools_last_week > 0) messages.push(`${activity.schools_last_week} ${activity.schools_last_week === 1 ? 'school booked a call' : 'schools booked calls'} in the last 7 days`);
  if (activity && activity.calls_next_12_hours > 0) messages.push(`${activity.calls_next_12_hours} ${activity.calls_next_12_hours === 1 ? 'call with Ammar' : 'calls with Ammar'} scheduled in the next 12 hours`);
  if (activity?.latest_booking_at) messages.push(`Latest call booked ${timeAgo(activity.latest_booking_at)}`);
  if (!messages.length) return null;
  return <aside aria-label="Recent booking activity" className="mb-4 space-y-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-4">
    <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Confirmed booking activity</p>
    {messages.map(message => <p key={message} className="text-xs text-gray-300">{message}</p>)}
  </aside>;
}
