import { useEffect, useState } from 'react';

interface Activity { schools_last_week: number; calls_next_12_hours: number; latest_booking_at: string | null }

export function timeAgo(value: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

// Only server-confirmed reservations generate activity. No random visitors or invented identities.
export default function BookingActivity() {
  const [activity, setActivity] = useState<Activity | null>(null);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const res = await fetch('/.netlify/functions/booking-activity', { cache: 'no-store', signal: controller.signal });
        const data = res.ok ? await res.json() : null;
        if (active) setActivity(data);
      } catch { if (active) setActivity(null); }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, []);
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
