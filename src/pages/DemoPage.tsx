import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import Footer from '../components/Footer';
import MissedCallSimulator from '../components/demos/MissedCallSimulator';
import EnrollmentLeakCalculator from '../components/demos/EnrollmentLeakCalculator';
import CompetitiveGapAudit from '../components/demos/CompetitiveGapAudit';
import LiveBookingBot from '../components/demos/LiveBookingBot';
import AdminHoursSavedDashboard from '../components/demos/AdminHoursSavedDashboard';
import TrialConversionSequence from '../components/demos/TrialConversionSequence';
import UltimateBookingSystemDemo from '../components/demos/UltimateBookingSystemDemo';

const PROGRAMS = [
  'Brazilian Jiu-Jitsu (BJJ)',
  'Muay Thai / Kickboxing',
  'Mixed Martial Arts (MMA)',
  'Karate',
  'Judo',
  'Wrestling',
  'Kids Martial Arts',
];

const TRIAL_TIMES = (() => {
  const slots: { value: string; label: string }[] = [];
  for (let h = 6; h <= 23; h++) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const period = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      const label = `${hour12}:${String(m).padStart(2, '0')} ${period}`;
      slots.push({ value, label });
    }
  }
  return slots;
})();

const MIN_LEAD_HOURS = 25;

function buildMakeTimestamp(dateStr: string, timeStr: string) {
  return new Date(`${dateStr}T${timeStr}:00`).toISOString();
}

function buildHumanDateTime(dateStr: string, timeStr: string) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = timeStr.split(':').map(Number);
  const datePart = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(y, mo - 1, d));
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const timePart = mi === 0 ? `${hour12} ${period}` : `${hour12}:${String(mi).padStart(2, '0')} ${period}`;
  return `${datePart} at ${timePart}`;
}

function getMinimumBookingTime() {
  const target = new Date(Date.now() + MIN_LEAD_HOURS * 60 * 60 * 1000);
  const get = (value: number) => String(value).padStart(2, '0');
  return {
    minDate: `${target.getFullYear()}-${get(target.getMonth() + 1)}-${get(target.getDate())}`,
    minTime: `${get(target.getHours())}:${get(target.getMinutes())}`,
  };
}

type Status = 'idle' | 'submitting' | 'success' | 'error';

export default function DemoPage() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const [form, setForm] = useState({
    trainer_name: '',
    school_name: '',
    student_name: '',
    role: '',
    email: '',
    phone: '',
    program: '',
    trial_date: '',
    trial_time: '',
  });
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const { minDate, minTime } = useMemo(getMinimumBookingTime, []);

  const availableTimes = useMemo(() => {
    if (form.trial_date && form.trial_date === minDate) {
      return TRIAL_TIMES.filter(t => t.value >= minTime);
    }
    return TRIAL_TIMES;
  }, [form.trial_date, minDate, minTime]);

  useEffect(() => {
    if (
      form.trial_date === minDate &&
      form.trial_time &&
      form.trial_time < minTime
    ) {
      setForm(prev => ({ ...prev, trial_time: '' }));
    }
  }, [form.trial_date, form.trial_time, minDate, minTime]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (
      form.trial_date < minDate ||
      (form.trial_date === minDate && form.trial_time < minTime)
    ) {
      setStatus('error');
      setErrorMsg('Please choose a time at least 25 hours from now.');
      return;
    }

    setStatus('submitting');
    setErrorMsg('');

    const payload = {
      trainer_name: form.trainer_name,
      school_name: form.school_name,
      student_name: form.student_name,
      role: form.role,
      email: form.email,
      phone: form.phone,
      program: form.program,
      trial_date: form.trial_date,
      trial_time: form.trial_time,
      Make_timestamp: buildMakeTimestamp(form.trial_date, form.trial_time),
      'date-time': buildHumanDateTime(form.trial_date, form.trial_time),
    };

    try {
      const res = await fetch('https://hook.eu1.make.com/yuamuo4cnbguxlh51ri2bsbmo0n1egu6', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      setStatus('success');
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }

  const inputClass =
    'w-full rounded bg-dojo-carbon border border-white/10 px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-dojo-red transition-colors';
  const labelClass = 'block text-xs font-semibold uppercase tracking-widest text-gray-500 mb-1';

  return (
    <div className="min-h-screen bg-dojo-black text-gray-300">
      <SEO
        title="Free Demo | MatBoss — Stop Losing Trial Students to Missed Calls"
        description="See how MatBoss helps martial arts schools answer every inquiry, book more trials, and follow up without adding front-desk work."
        canonical="/demo"
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: 'Free Demo', url: '/demo' },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          '@id': 'https://matboss.online/demo',
          name: 'Free Demo | MatBoss Official Website',
          description: 'Request a free demo of MatBoss enrollment automation for martial arts schools.',
          url: 'https://matboss.online/demo',
          inLanguage: 'en-US',
          isPartOf: { '@id': 'https://matboss.online/#website' },
          about: { '@id': 'https://matboss.online/#organization' },
          breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://matboss.online' },
              { '@type': 'ListItem', position: 2, name: 'Free Demo', item: 'https://matboss.online/demo' },
            ],
          },
          dateModified: '2026-09-10',
          publisher: { '@id': 'https://matboss.online/#organization' },
          author: { '@id': 'https://matboss.online/#founder' },
          keywords: 'MatBoss demo, martial arts missed calls, trial booking automation, BJJ academy enrollment, dojo lead follow-up',
        }}
      />

      <div className="max-w-lg mx-auto px-4 pt-16 md:pt-24 pb-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-white transition-colors mb-12">
          &larr; Back to Home
        </Link>

        <h1 className="font-heading text-3xl md:text-4xl text-white tracking-wider mb-2">
          STOP LOSING THE CALLS YOU ALREADY EARNED
        </h1>
        <p className="text-gray-500 text-sm mb-10">
          See how your academy can turn after-hours inquiries and missed calls into booked trials—without pulling coaches off the mat.
        </p>

        {status === 'success' ? (
          <div className="rounded border border-dojo-red/30 bg-dojo-red/10 px-6 py-8 text-center">
            <p className="text-white font-semibold text-lg mb-2">Demo request received.</p>
            <p className="text-gray-400 text-sm">We'll be in touch shortly to schedule your session.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="trainer_name" className={labelClass}>Trainer Name</label>
              <input
                id="trainer_name"
                name="trainer_name"
                type="text"
                required
                placeholder="Your name"
                value={form.trainer_name}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="school_name" className={labelClass}>School Name</label>
              <input
                id="school_name"
                name="school_name"
                type="text"
                required
                placeholder="Your school or academy name"
                value={form.school_name}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="student_name" className={labelClass}>Student Name</label>
              <input
                id="student_name"
                name="student_name"
                type="text"
                required
                placeholder="A sample student name for the demo"
                value={form.student_name}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="role" className={labelClass}>Are You a Parent or an Adult?</label>
              <select
                id="role"
                name="role"
                required
                value={form.role}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="" disabled>Select one</option>
                <option value="Adult Student">Adult Student</option>
                <option value="Parent of a Student">Parent of a Student</option>
              </select>
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>Email</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                placeholder="you@yourdojo.com"
                value={form.email}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="phone" className={labelClass}>Phone</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                placeholder="(555) 000-0000"
                value={form.phone}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="program" className={labelClass}>Program</label>
              <select
                id="program"
                name="program"
                required
                value={form.program}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="" disabled>Select a program</option>
                {PROGRAMS.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="trial_date" className={labelClass}>Trial Date</label>
              <input
                id="trial_date"
                name="trial_date"
                type="date"
                required
                min={minDate}
                value={form.trial_date}
                onChange={handleChange}
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Please schedule at least 25 hours ahead.
              </p>
            </div>

            <div>
              <label htmlFor="trial_time" className={labelClass}>Trial Time</label>
              <select
                id="trial_time"
                name="trial_time"
                required
                disabled={!form.trial_date}
                value={form.trial_time}
                onChange={handleChange}
                className={inputClass}
              >
                <option value="" disabled>
                  {form.trial_date ? 'Select a start time' : 'Pick a trial date first'}
                </option>
                {availableTimes.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {status === 'error' && (
              <p className="text-dojo-red text-sm">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={status === 'submitting'}
              className="w-full rounded bg-dojo-red px-6 py-4 text-sm font-semibold uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {status === 'submitting' ? 'Sending…' : 'Map My Lead Response'}
            </button>
          </form>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* ULTIMATE BOOKING SYSTEM DEMO — Admin + Schedule, browser-only */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <UltimateBookingSystemDemo />

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* THE FOUR LEAKS — one call, from the first ring to the first class */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <DemoShowcaseIntro />

      <div className="max-w-6xl mx-auto px-4 pb-24">
        <MissedCallSimulator />
        <EnrollmentLeakCalculator />
        <CompetitiveGapAudit />
        <LiveBookingBot />
        <AdminHoursSavedDashboard />
        <TrialConversionSequence />

        <StraightAnswers />
        <BeltPathCta />
      </div>

      <Footer />
    </div>
  );
}

const LEAKS = [
  { n: 1, title: 'Missed during class', question: 'How many calls go unanswered while you teach?', target: 'demo-missed-calls' },
  { n: 2, title: 'Slow callback', question: 'How long before a new lead hears back?', target: 'demo-response-race' },
  { n: 3, title: 'Front desk buried', question: 'How much instructor time goes to basic questions?', target: 'demo-front-desk' },
  { n: 4, title: 'Trial no-show', question: 'How many booked trials never walk in?', target: 'demo-trial-sequence' },
];

const MODULES = [
  { id: 'demo-missed-calls', label: '01 · Run a night of classes', color: 'dojo-red' },
  { id: 'demo-missed-call-math', label: '02 · Price a missed call', color: 'dojo-gold' },
  { id: 'demo-response-race', label: '03 · Race five schools', color: 'dojo-red' },
  { id: 'demo-booking-bot', label: '04 · Talk to the front desk', color: 'dojo-gold' },
  { id: 'demo-front-desk', label: '05 · Get off the phone', color: 'dojo-red' },
  { id: 'demo-trial-sequence', label: '06 · Get them through the door', color: 'dojo-gold' },
];

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function DemoShowcaseIntro() {
  return (
    <div className="relative mt-12 mb-4 py-16 border-y border-dojo-red/10 overflow-hidden">
      <style>{`
        @keyframes leakDrip { 0% { transform: translateY(0); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(16px); opacity: 0; } }
        .leak-drip { animation: leakDrip 1.8s ease-in infinite; }
        @media (prefers-reduced-motion: reduce) { .leak-drip { animation: none; opacity: 0.6; } }
      `}</style>

      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-dojo-red/5 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-dojo-gold/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 text-center">
        <div className="inline-flex items-center gap-3 mb-6">
          <div className="h-px w-12 bg-dojo-red/50" />
          <span className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em]">
            ◆ The problem isn't getting leads ◆
          </span>
          <div className="h-px w-12 bg-dojo-red/50" />
        </div>

        <h2 className="font-heading text-4xl md:text-6xl text-white tracking-wide leading-tight mb-4">
          YOU DON'T HAVE A LEAD PROBLEM.
          <br />
          <span className="text-dojo-red">YOU HAVE A RESPONSE PROBLEM.</span>
        </h2>
        <p className="text-gray-400 max-w-2xl mx-auto leading-relaxed mb-2">
          Most schools spend thousands on ads, then send the calls those ads create to voicemail while class is running. Parents don't leave messages. They call the next school.
        </p>
        <p className="text-gray-500 text-sm max-w-2xl mx-auto leading-relaxed">
          Your coaching already converts. The leak is everything between the first ring and the first class. Follow one call through the four places it slips away, and see what changes when every inquiry gets answered.
        </p>

        {/* Leak map */}
        <div className="mt-12 flex flex-col lg:flex-row items-stretch text-left">
          <PipeEnd icon="☎" title="The phone rings" sub="Ads, referrals, Google, word of mouth" />
          {LEAKS.map((leak) => (
            <div key={leak.n} className="flex flex-col lg:flex-row items-stretch flex-1 min-w-0">
              <PipeSegment />
              <LeakNode leak={leak} />
            </div>
          ))}
          <div className="flex flex-col lg:flex-row items-stretch">
            <PipeSegment />
            <PipeEnd icon="🥋" title="On the mat" sub="A new student in your next class" gold />
          </div>
        </div>
        <p className="mt-4 text-[11px] font-mono text-gray-600 uppercase tracking-widest">
          Every red drip is a paying student slipping through. Click a leak to watch it happen.
        </p>

        <div className="mt-10 flex flex-wrap justify-center gap-3 max-w-3xl mx-auto">
          {MODULES.map((chip) => (
            <a
              key={chip.id}
              href={`#${chip.id}`}
              onClick={(e) => {
                e.preventDefault();
                scrollToId(chip.id);
              }}
              className={`text-[10px] font-mono uppercase tracking-widest px-3 py-2 rounded-full border transition-all hover:scale-105 ${
                chip.color === 'dojo-red'
                  ? 'border-dojo-red/30 text-dojo-red hover:bg-dojo-red/10 hover:border-dojo-red/60'
                  : 'border-dojo-gold/30 text-dojo-gold hover:bg-dojo-gold/10 hover:border-dojo-gold/60'
              }`}
            >
              {chip.label}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

function PipeSegment() {
  return (
    <div className="flex items-center justify-center h-5 lg:h-auto lg:w-5 shrink-0" aria-hidden>
      <div className="w-1 h-full lg:w-full lg:h-1 rounded-full bg-gradient-to-b lg:bg-gradient-to-r from-dojo-gold/60 to-dojo-gold/20" />
    </div>
  );
}

function PipeEnd({ icon, title, sub, gold = false }: { icon: string; title: string; sub: string; gold?: boolean }) {
  return (
    <div className={`lg:w-36 shrink-0 rounded-xl border p-3 ${gold ? 'border-dojo-gold/40 bg-dojo-gold/5' : 'border-white/10 bg-black/30'}`}>
      <div className="text-xl">{icon}</div>
      <div className={`mt-1 text-sm font-semibold ${gold ? 'text-dojo-gold' : 'text-white'}`}>{title}</div>
      <div className="mt-1 text-[11px] text-gray-500 leading-snug">{sub}</div>
    </div>
  );
}

function LeakNode({ leak }: { leak: typeof LEAKS[number] }) {
  return (
    <button
      onClick={() => scrollToId(leak.target)}
      className="relative flex-1 min-w-0 rounded-xl border border-dojo-red/25 bg-dojo-red/5 p-3 pb-8 text-left hover:border-dojo-red/60 hover:bg-dojo-red/10 transition-colors"
    >
      <div className="text-[9px] font-mono text-dojo-red uppercase tracking-widest">Leak #{leak.n}</div>
      <div className="mt-1 text-sm font-semibold text-white leading-tight">{leak.title}</div>
      <div className="mt-1 text-[11px] text-gray-500 leading-snug">{leak.question}</div>
      <div className="absolute bottom-3 left-3 flex gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="leak-drip block w-1.5 h-1.5 rounded-full bg-dojo-red"
            style={{ animationDelay: `${i * 0.6 + leak.n * 0.2}s` }}
          />
        ))}
      </div>
    </button>
  );
}

const OBJECTIONS = [
  {
    ask: 'AI seems risky.',
    answer: "It's only risky if it performs poorly. That's why the agent is built around your exact call flow, programs, schedule, and trial offer before it ever touches a live lead.",
  },
  {
    ask: 'What if it says something wrong?',
    answer: "That's a configuration problem, not an AI problem. You decide exactly how it handles memberships, schedules, pricing, and trial bookings. Anything outside those lines goes to a coach, with the whole conversation attached.",
  },
  {
    ask: "I've never used AI.",
    answer: "Most owners haven't. You don't need to learn AI. You need more calls answered. If you can read a text message, you can run this.",
  },
  {
    ask: 'We already have voicemail.',
    answer: 'When a parent calls about classes for their kid, do they leave a voicemail, or do they call the next school? Voicemail records the lead. It doesn’t keep it.',
  },
  {
    ask: "We'll just hire a receptionist.",
    answer: "Hire one if you need one. But a receptionist can't take two calls at once, can't pick up at 9 PM, and still gets sick. MatBoss answers the calls your people can't get to.",
  },
  {
    ask: 'Will this replace my front desk?',
    answer: 'No. Keep your front desk. Keep doing exactly what works. MatBoss plugs into what you already have and catches the calls that slip through.',
  },
  {
    ask: "I'll think about it.",
    answer: "That's fair. While you do, check one number: how many calls did you miss last week?",
  },
];

const SETUP_COMMITMENTS = [
  'Built around your call flow before it answers a single live lead',
  'Scripts for your programs: kids, adults, BJJ, Muay Thai, karate',
  'Every call reviewed during the first month',
  'Booking rates tuned every month after that',
];

function StraightAnswers() {
  const [active, setActive] = useState(0);
  const current = OBJECTIONS[active];

  return (
    <section className="my-24 scroll-mt-32" id="demo-straight-answers">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/20 to-white/30" />
        <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest whitespace-nowrap">
          Straight answers
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/20 to-white/30" />
      </div>

      <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
        WHAT OWNERS ASK BEFORE THEY START
      </h2>
      <p className="mt-3 text-dojo-gold font-mono text-xs uppercase tracking-[0.25em]">
        The question isn't whether it's AI. It's whether every lead gets answered.
      </p>
      <p className="mt-4 text-gray-400 max-w-2xl leading-relaxed">
        Most owners are skeptical at first. Good. These are the questions we hear most, answered the way we'd answer them across your front desk.
      </p>

      <div className="mt-8 rounded-2xl border border-white/10 bg-dojo-dark/80 backdrop-blur-sm overflow-hidden grid lg:grid-cols-5">
        <div className="lg:col-span-2 p-4 border-b lg:border-b-0 lg:border-r border-white/5 space-y-1">
          {OBJECTIONS.map((o, i) => (
            <button
              key={o.ask}
              onClick={() => setActive(i)}
              aria-pressed={active === i}
              className={`w-full text-left flex items-center gap-3 rounded-lg px-3 py-2.5 border transition-all ${
                active === i ? 'border-dojo-red/40 bg-dojo-red/10' : 'border-transparent hover:bg-white/5'
              }`}
            >
              <span className={`text-[9px] font-mono uppercase tracking-widest whitespace-nowrap ${active === i ? 'text-dojo-red' : 'text-gray-600'}`}>
                Round {i + 1}
              </span>
              <span className={`text-sm ${active === i ? 'text-white' : 'text-gray-400'}`}>“{o.ask}”</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 p-6 md:p-8 flex flex-col justify-between gap-8">
          <div>
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-3">Owner says</div>
            <div className="inline-block rounded-2xl rounded-bl-md bg-dojo-carbon border border-white/10 px-4 py-3 text-white">
              “{current.ask}”
            </div>
            <div className="mt-6 text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-3">Straight answer</div>
            <p key={active} className="text-lg md:text-xl text-white leading-relaxed animate-fade-in">
              {current.answer}
            </p>
          </div>

          <div className="rounded-xl border border-dojo-gold/20 bg-dojo-gold/5 p-4">
            <div className="text-[10px] font-mono text-dojo-gold uppercase tracking-widest mb-3">How every setup starts</div>
            <ul className="grid sm:grid-cols-2 gap-2">
              {SETUP_COMMITMENTS.map((item) => (
                <li key={item} className="flex items-start gap-2 text-xs text-gray-300 leading-relaxed">
                  <span className="text-dojo-gold mt-0.5">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

const BELTS = [
  { rank: 'White belt', skill: 'Every call answered', color: '#f5f5f4', tip: '#111111' },
  { rank: 'Blue belt', skill: 'Leads qualified on the call', color: '#2563eb', tip: '#111111' },
  { rank: 'Purple belt', skill: 'Follow-up on autopilot', color: '#7c3aed', tip: '#111111' },
  { rank: 'Brown belt', skill: 'Retention on autopilot', color: '#78350f', tip: '#111111' },
  { rank: 'Black belt', skill: 'A fully automated enrollment system', color: '#0a0a0a', tip: '#dc2626' },
];

function BeltPathCta() {
  const [rank, setRank] = useState(0);
  const belt = BELTS[rank];

  return (
    <div className="my-24 text-center">
      <div className="inline-block px-6 py-3 rounded-full border border-dojo-red/30 bg-dojo-red/5 mb-6">
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-[0.3em]">
          ◆ Every academy starts at white belt ◆
        </span>
      </div>
      <h2 className="font-heading text-4xl md:text-6xl text-white tracking-wide mb-4">
        IMAGINE FINISHING CLASS
        <br />
        <span className="text-dojo-red">AND SEEING THREE TRIALS BOOKED.</span>
      </h2>
      <p className="text-gray-400 max-w-2xl mx-auto mb-10 leading-relaxed">
        Picture two schools six months from now. Same ad budget. Same coaching. One still depends on whoever is free to grab the phone. The other answers every call, books the trial, and follows up. Which one fills its classes?
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 max-w-4xl mx-auto">
        {BELTS.map((b, i) => (
          <button
            key={b.rank}
            onClick={() => setRank(i)}
            aria-pressed={rank === i}
            className={`rounded-xl border p-3 text-left transition-all ${rank === i ? 'border-dojo-gold/60 bg-dojo-gold/5' : 'border-white/5 hover:border-white/15'}`}
          >
            <div className="flex h-3 rounded-sm overflow-hidden border border-white/20" aria-hidden>
              <div className="flex-1" style={{ background: b.color }} />
              <div className="w-1/5" style={{ background: b.tip }} />
            </div>
            <div className={`mt-2 text-[10px] font-mono uppercase tracking-widest ${rank === i ? 'text-dojo-gold' : 'text-gray-500'}`}>
              {b.rank}
            </div>
            <div className="mt-0.5 text-xs text-white leading-snug">{b.skill}</div>
          </button>
        ))}
      </div>
      <p key={rank} className="mt-4 text-sm text-gray-500 animate-fade-in">
        {rank === 0
          ? 'You start here: every call answered and trials booked while you teach.'
          : `${belt.rank}: ${belt.skill.toLowerCase()}. Earned one stripe at a time, on top of the belt before it.`}
      </p>

      <p className="text-gray-400 max-w-xl mx-auto mt-10 mb-8 leading-relaxed">
        Tell us how many calls you missed last week, or send your missed-call report. We'll map where students leak between the first ring and the first class. We plug into what you already have, so your front desk stays and the leaks go.
      </p>
      <button
        onClick={() => {
          const form = document.querySelector('form');
          form?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        className="inline-block px-8 py-4 rounded bg-dojo-red text-white text-sm font-semibold uppercase tracking-widest hover:opacity-90 transition-opacity"
        style={{ boxShadow: '0 0 25px rgba(220,38,38,0.5), 0 0 60px rgba(220,38,38,0.2)' }}
      >
        ↑ Map My Lead Response
      </button>
    </div>
  );
}
