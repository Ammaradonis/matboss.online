import { useEffect, useMemo, useRef, useState } from 'react';
import { formatAcademyTimestamp, useAcademyClock, minutesToHuman } from './academyClock';

type Operator = 'owner' | 'front-desk' | 'matboss';

interface PhoneTask {
  id: string;
  name: string;
  description: string;
  // minutes per day under each scenario
  minutes: { owner: number; frontDesk: number; matboss: number };
  icon: string;
}

const TASKS: PhoneTask[] = [
  { id: 'schedule',  name: '“What’s your schedule?” calls',      description: 'Times, age groups, where to park',          minutes: { owner: 35, frontDesk: 45, matboss: 2 }, icon: '📞' },
  { id: 'callbacks', name: 'Returning yesterday’s voicemails',   description: 'Phone tag with parents who already moved on', minutes: { owner: 30, frontDesk: 25, matboss: 0 }, icon: '🔁' },
  { id: 'pricing',   name: 'Explaining programs and pricing',    description: 'The same answers on every call',             minutes: { owner: 25, frontDesk: 30, matboss: 2 }, icon: '💬' },
  { id: 'booking',   name: 'Booking trials by phone',            description: 'Checking the calendar mid-call',             minutes: { owner: 20, frontDesk: 25, matboss: 1 }, icon: '🗓️' },
  { id: 'mat',       name: 'Stepping off the mat to answer',     description: 'Class stops. Focus breaks.',                 minutes: { owner: 20, frontDesk: 0,  matboss: 0 }, icon: '🥋' },
  { id: 'reminders', name: 'Reminder and confirmation calls',    description: 'Day-before calls to trial families',         minutes: { owner: 15, frontDesk: 20, matboss: 0 }, icon: '⏰' },
  { id: 'noshows',   name: 'Chasing no-shows',                   description: '“Are you still coming tonight?”',            minutes: { owner: 15, frontDesk: 15, matboss: 1 }, icon: '👻' },
  { id: 'notes',     name: 'Passing call notes to coaches',      description: 'Who called, what they wanted, call back when', minutes: { owner: 10, frontDesk: 15, matboss: 0 }, icon: '📝' },
];

const RELIEF = [
  { title: 'From chaos', text: 'Stop running off the mat to answer the phone.' },
  { title: 'From lost revenue', text: 'Capture every inquiry you already pay to generate.' },
  { title: 'From staffing gaps', text: 'No sick days. No call-outs. No turnover.' },
  { title: 'From bottlenecks', text: 'Handle a busy enrollment month without hiring.' },
  { title: 'From stress', text: 'Know every caller got an answer, even while you teach.' },
];

const LIVE_FEED_EVENTS = [
  { channel: 'CALL', text: 'Answered → “Classes for a 5-year-old?” → kids trial booked, Thu 5 PM', color: '#22c55e' },
  { channel: 'CALL', text: 'Answered → schedule question → handled from the class calendar', color: '#60a5fa' },
  { channel: 'CALL', text: 'After-hours call → adult BJJ trial booked, Tue 6:30 PM', color: '#22c55e' },
  { channel: 'CALL', text: 'Pricing question → answered exactly as configured', color: '#60a5fa' },
  { channel: 'HANDOFF', text: 'Parent asked for a coach → summary sent to Coach Carlos', color: '#d4a017' },
  { channel: 'SMS', text: 'Confirmation sent → trial family, Saturday 10 AM', color: '#c084fc' },
  { channel: 'SMS', text: 'Reminder sent → tonight’s 6:30 PM Fundamentals trial', color: '#c084fc' },
  { channel: 'CALL', text: 'Member asked about open mat → answered, no voicemail', color: '#60a5fa' },
  { channel: 'SMS', text: 'No-show follow-up → rebooked for Thursday', color: '#f97316' },
  { channel: 'CALL', text: 'Answered during class → Muay Thai trial booked', color: '#22c55e' },
];

export default function AdminHoursSavedDashboard() {
  const clock = useAcademyClock(30000);
  const [operator, setOperator] = useState<Operator>('owner');
  const [ownerRate, setOwnerRate] = useState(75);
  const [deskRate, setDeskRate] = useState(25);
  const [feedItems, setFeedItems] = useState<{ id: number; channel: string; text: string; color: string; time: string }[]>([]);
  const feedIdRef = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [animatedHours, setAnimatedHours] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) setRevealed(true); },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!revealed) return;
    const addEvent = () => {
      const ev = LIVE_FEED_EVENTS[Math.floor(Math.random() * LIVE_FEED_EVENTS.length)];
      setFeedItems((prev) => [{ id: feedIdRef.current++, ...ev, time: formatAcademyTimestamp() }, ...prev].slice(0, 10));
    };
    addEvent();
    const iv = setInterval(addEvent, 1800);
    return () => clearInterval(iv);
  }, [revealed]);

  // "MatBoss covers what they miss" is compared against the owner doing it all.
  const baseline: 'owner' | 'frontDesk' = operator === 'front-desk' ? 'frontDesk' : 'owner';
  const hourlyRate = baseline === 'owner' ? ownerRate : deskRate;
  const setHourlyRate = baseline === 'owner' ? setOwnerRate : setDeskRate;

  const totalManualDay = useMemo(() => TASKS.reduce((sum, t) => sum + t.minutes[baseline], 0), [baseline]);
  const totalMbDay = TASKS.reduce((sum, t) => sum + t.minutes.matboss, 0);
  const savedHoursDay = (totalManualDay - totalMbDay) / 60;
  const savedHoursWeek = savedHoursDay * 6;
  const savedHoursYear = savedHoursWeek * 52;
  const savedDollarsYear = Math.round(savedHoursYear * hourlyRate);
  const classesPerMonth = Math.round((savedHoursWeek * 52) / 12);

  useEffect(() => {
    if (!revealed) return;
    const start = animatedHours;
    const delta = savedHoursWeek - start;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setAnimatedHours(start + delta * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedHoursWeek, revealed]);

  return (
    <section ref={ref} className="my-24 scroll-mt-32" id="demo-front-desk">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-dojo-red/40 to-dojo-red/60" />
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest whitespace-nowrap">
          Leak #3 · Front-Desk Overload · 05 / 06
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-dojo-red/40 to-dojo-red/60" />
      </div>

      <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
        THE PHONE KEEPS PULLING YOU OFF THE MAT
      </h2>
      <p className="mt-3 text-dojo-red font-mono text-xs uppercase tracking-[0.25em]">
        Your instructors are doing receptionist work right now.
      </p>
      <p className="mt-4 text-gray-400 max-w-2xl leading-relaxed">
        Someone at your academy answers the same “what's your schedule?” question forty times a week. Maybe it's your front desk. Maybe it's you, between rounds. Here's where those hours go, what they're worth, and what's left once the repetitive calls are handled for you. <em className="text-white not-italic">Keep your front desk. Let MatBoss handle the calls they miss.</em>
      </p>

      <div className="mt-8 rounded-2xl border border-dojo-red/20 bg-dojo-dark/80 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-white/5 bg-black/40 px-6 py-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-dojo-red animate-pulse" />
            <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">
              Phone-time audit · typical academy week
            </span>
          </div>
          <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest flex items-center gap-3 flex-wrap">
            <span>6-day week · 52 weeks/year</span>
            <span className="text-gray-700">·</span>
            <span>Your academy <span className="text-dojo-gold">{clock.clockShort}</span></span>
          </div>
        </div>

        <div className="flex flex-wrap border-b border-white/5">
          <OperatorButton active={operator === 'owner'} onClick={() => setOperator('owner')} label="👤 I answer the phone" />
          <OperatorButton active={operator === 'front-desk'} onClick={() => setOperator('front-desk')} label="🏢 My front desk answers" />
          <OperatorButton active={operator === 'matboss'} onClick={() => setOperator('matboss')} label="⚡ MatBoss covers the rest" highlight />
        </div>

        <div className="px-6 py-4 border-b border-white/5 bg-black/20 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="phone-hour-value" className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
              {baseline === 'owner' ? 'An hour of your time is worth' : 'Front desk cost per hour'}
            </label>
            <div className="flex items-center gap-2">
              <span className="font-heading text-xl text-dojo-gold">$</span>
              <input
                id="phone-hour-value"
                type="number"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(Math.max(0, Number(e.target.value)))}
                className="w-20 rounded bg-dojo-carbon border border-white/10 px-2 py-1 text-sm text-white focus:outline-none focus:border-dojo-gold"
              />
              <span className="text-xs text-gray-500">/hour</span>
            </div>
          </div>
          <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
            Now: <span className="text-white">
              {operator === 'owner' ? 'You answer between classes' : operator === 'front-desk' ? 'Your desk answers, and still misses calls' : 'MatBoss answers what nobody can grab'}
            </span>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-0">
          <div className="p-6 border-r border-white/5">
            <div className="flex items-center justify-between mb-4">
              <div className="text-[10px] font-mono text-dojo-red uppercase tracking-widest">✕ The phone today</div>
              <div className="text-[10px] font-mono text-gray-500">{baseline === 'owner' ? 'Your time' : 'Front desk time'}</div>
            </div>
            <div className="space-y-2">
              {TASKS.map((task) => (
                <TaskRow key={task.id} task={task} minutes={task.minutes[baseline]} isManual />
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-dojo-red/20 flex items-center justify-between">
              <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">Per day</span>
              <span className="font-heading text-2xl text-dojo-red" style={{ textShadow: '0 0 15px rgba(220,38,38,0.5)' }}>
                {Math.floor(totalManualDay / 60)}h {totalManualDay % 60}m
              </span>
            </div>
          </div>

          <div className="p-6 bg-gradient-to-br from-green-500/5 via-transparent to-dojo-gold/5">
            <div className="flex items-center justify-between mb-4">
              <div className="text-[10px] font-mono text-green-400 uppercase tracking-widest">✓ With MatBoss answering</div>
              <div className="text-[10px] font-mono text-gray-500">What's left for people</div>
            </div>
            <div className="space-y-2">
              {TASKS.map((task) => (
                <TaskRow key={task.id} task={task} minutes={task.minutes.matboss} isManual={false} />
              ))}
            </div>
            <div className="mt-4 pt-4 border-t border-green-500/20 flex items-center justify-between">
              <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">Per day</span>
              <span className="font-heading text-2xl text-green-400" style={{ textShadow: '0 0 15px rgba(34,197,94,0.5)' }}>
                {Math.floor(totalMbDay / 60)}h {totalMbDay % 60}m
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-8 bg-gradient-to-r from-dojo-red/5 via-dojo-gold/5 to-dojo-red/5 border-t border-white/5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <BigStat label="Hours back per day" value={savedHoursDay.toFixed(1)} suffix="h" color="#d4a017" />
            <BigStat label="Hours back per week" value={animatedHours.toFixed(1)} suffix="h" color="#d4a017" big />
            <BigStat label="Hours back per year" value={Math.round(savedHoursYear).toLocaleString()} suffix="h" color="#d4a017" />
            <BigStat label="Worth per year" value={`$${savedDollarsYear.toLocaleString()}`} suffix="" color="#22c55e" big />
          </div>
          <div className="mt-6 text-center">
            <div className="inline-block px-4 py-2 rounded-full bg-black/40 border border-dojo-gold/20">
              <span className="text-[10px] font-mono text-gray-500 uppercase tracking-widest">
                That's roughly <span className="text-dojo-gold">{classesPerMonth} hours a month</span> back on the mat, teaching instead of answering.
              </span>
            </div>
          </div>
        </div>

        <div className="px-6 py-6 border-t border-white/5">
          <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-3">What owners describe after the phone stops running their day</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {RELIEF.map((r) => (
              <div key={r.title} className="rounded-lg border border-white/5 bg-black/30 p-3">
                <div className="text-[9px] font-mono text-dojo-gold uppercase tracking-widest mb-1">Relief {r.title.toLowerCase()}</div>
                <div className="text-xs text-gray-300 leading-relaxed">{r.text}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-white/5 bg-black/40">
          <div className="px-6 py-3 border-b border-white/5 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[10px] font-mono text-green-400 uppercase tracking-widest">
                Calls handled while you coach · simulated feed
              </span>
            </div>
            <span className="text-[9px] font-mono text-gray-600">
              {feedItems.length} events · {clock.frontDeskOpen ? 'front desk open' : `front desk closed · ${minutesToHuman(clock.minutesUntilFrontDeskOpen)} until reopen`}
            </span>
          </div>
          <div className="p-4 font-mono text-[11px] space-y-1 max-h-48 overflow-y-auto">
            {feedItems.length === 0 ? (
              <div className="text-gray-700">$ waiting for the phone to ring...</div>
            ) : (
              feedItems.map((item) => (
                <div key={item.id} className="flex items-center gap-3 py-1 animate-[slideUp_0.5s_ease-out]">
                  <span className="text-gray-600 whitespace-nowrap">[{item.time}]</span>
                  <span className="px-1.5 py-0.5 rounded text-[8px] uppercase tracking-widest border" style={{ color: item.color, borderColor: `${item.color}40` }}>
                    {item.channel}
                  </span>
                  <span className="text-gray-300">{item.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function OperatorButton({ active, onClick, label, highlight = false }: {
  active: boolean; onClick: () => void; label: string; highlight?: boolean;
}) {
  const activeColor = highlight ? 'border-dojo-gold text-dojo-gold bg-dojo-gold/10' : 'border-dojo-red text-dojo-red bg-dojo-red/10';
  return (
    <button
      onClick={onClick}
      className={`flex-1 min-w-[180px] py-4 px-6 text-[11px] font-mono uppercase tracking-widest transition-all border-b-2 ${
        active ? activeColor : 'text-gray-600 hover:text-gray-400 border-transparent'
      }`}
    >
      {label}
    </button>
  );
}

function TaskRow({ task, minutes, isManual }: { task: PhoneTask; minutes: number; isManual: boolean }) {
  const color = isManual ? '#dc2626' : '#22c55e';
  const pct = Math.min(100, (minutes / 45) * 100);
  return (
    <div className="rounded-lg bg-black/30 border border-white/5 p-3 hover:border-white/10 transition-all">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-base">{task.icon}</span>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-white font-semibold truncate">{task.name}</div>
            <div className="text-[9px] text-gray-600 truncate">{task.description}</div>
          </div>
        </div>
        <div className="font-mono text-xs ml-2" style={{ color }}>
          {minutes === 0 ? '0m ⚡' : `${minutes}m`}
        </div>
      </div>
      <div className="h-0.5 bg-dojo-carbon rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(pct, minutes > 0 ? 4 : 0)}%`, background: color }} />
      </div>
    </div>
  );
}

function BigStat({ label, value, suffix, color, big = false }: {
  label: string; value: string; suffix: string; color: string; big?: boolean;
}) {
  return (
    <div className="text-center">
      <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-2">{label}</div>
      <div className={`font-heading ${big ? 'text-4xl md:text-5xl' : 'text-3xl'}`} style={{ color, textShadow: `0 0 18px ${color}50` }}>
        {value}{suffix && <span className="text-2xl ml-1">{suffix}</span>}
      </div>
    </div>
  );
}
