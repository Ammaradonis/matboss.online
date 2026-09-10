import { useEffect, useRef, useState } from 'react';
import { useAcademyClock } from './academyClock';

type Mode = 'voicemail' | 'matboss';
type Caller = 'PARENT' | 'ADULT' | 'MEMBER';
type CallStatus = 'waiting' | 'ringing' | 'resolved';

interface EveningCall {
  id: number;
  minute: number; // minutes after the class block starts
  caller: Caller;
  ask: string;
  voicemail: { outcome: string; lost: boolean };
  matboss: { outcome: string; booked: boolean };
}

// One evening, six calls — the same calls in both runs, so the only variable is who answers.
const EVENING: EveningCall[] = [
  {
    id: 1, minute: 14, caller: 'PARENT',
    ask: '“Do you have classes for a 7-year-old? He keeps asking about karate.”',
    voicemail: { outcome: 'Hung up at the beep. Called the next school on Google and booked a trial there.', lost: true },
    matboss: { outcome: 'Answered on the first ring. Kids trial booked for Thursday 5:00 PM, confirmation text sent.', booked: true },
  },
  {
    id: 2, minute: 41, caller: 'ADULT',
    ask: '“I’ve never trained. Is your beginner class okay for someone like me?”',
    voicemail: { outcome: 'Left a message. Your callback lands tomorrow at 11 AM, long after the excitement wore off.', lost: true },
    matboss: { outcome: 'Explained the beginner class and what to wear. Fundamentals trial booked for Tuesday 6:30 PM.', booked: true },
  },
  {
    id: 3, minute: 78, caller: 'PARENT',
    ask: '“How much are memberships? I want to check with my partner first.”',
    voicemail: { outcome: 'Never left a message. Never called back.', lost: true },
    matboss: { outcome: 'Answered the price question exactly the way you configured it. Follow-up text queued for tomorrow evening.', booked: false },
  },
  {
    id: 4, minute: 112, caller: 'MEMBER',
    ask: '“Is Saturday open mat still on this week?”',
    voicemail: { outcome: 'Another voicemail on the pile for tomorrow morning.', lost: false },
    matboss: { outcome: 'Answered from your schedule in seconds. Nobody stepped off the mat.', booked: false },
  },
  {
    id: 5, minute: 163, caller: 'ADULT',
    ask: '“Can I talk to a coach about Muay Thai before I commit?”',
    voicemail: { outcome: 'Emailed two other gyms instead. One replied within the hour.', lost: true },
    matboss: { outcome: 'Handed to your coach with a full summary. Callback set for right after class.', booked: false },
  },
  {
    id: 6, minute: 227, caller: 'PARENT',
    ask: 'Searched “karate near me” after dinner. Yours was the first number on the map.',
    voicemail: { outcome: 'Nobody answered, so they called the next school on the list. You never knew they existed.', lost: true },
    matboss: { outcome: 'Answered in seconds. Kids trial booked for Saturday 10:00 AM, reminders scheduled.', booked: true },
  },
];

const CLASS_BLOCKS = [
  { start: 16, label: '4 PM – 8 PM' },
  { start: 17, label: '5 PM – 9 PM' },
  { start: 18, label: '6 PM – 10 PM' },
];

const CLASSES_ON_THE_MAT = ['Little Champions (4–6)', 'Kids Program (7–12)', 'Adult Fundamentals', 'Advanced & Open Mat'];

const BLOCK_MINUTES = 240;
const MS_PER_MINUTE = 100; // 4 hours of classes in 24 seconds
const RING_MINUTES = 9;

function formatMinuteOfDay(total: number): string {
  const h24 = Math.floor(total / 60) % 24;
  const m = Math.floor(total % 60);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export default function MissedCallSimulator() {
  const clock = useAcademyClock(30000);
  const [mode, setMode] = useState<Mode>('voicemail');
  const [coach, setCoach] = useState('Carlos');
  const [blockStart, setBlockStart] = useState(17);
  const [simMinute, setSimMinute] = useState<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stop = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => stop, []);

  const run = (nextMode: Mode) => {
    stop();
    setMode(nextMode);
    setSimMinute(0);
    const startedAt = performance.now();
    intervalRef.current = window.setInterval(() => {
      const minute = Math.min(BLOCK_MINUTES, (performance.now() - startedAt) / MS_PER_MINUTE);
      setSimMinute(minute);
      if (minute >= BLOCK_MINUTES) stop();
    }, 100);
  };

  const reset = () => {
    stop();
    setSimMinute(null);
  };

  const idle = simMinute === null;
  const minute = simMinute ?? 0;
  const running = !idle && minute < BLOCK_MINUTES;
  const complete = !idle && minute >= BLOCK_MINUTES;
  const coachName = coach.trim() || 'your coach';

  const statusOf = (call: EveningCall): CallStatus => {
    if (idle || minute < call.minute) return 'waiting';
    return minute < call.minute + RING_MINUTES ? 'ringing' : 'resolved';
  };

  const resolved = EVENING.filter((c) => statusOf(c) === 'resolved');
  const metrics = {
    calls: EVENING.filter((c) => statusOf(c) !== 'waiting').length,
    answered: mode === 'matboss' ? resolved.length : 0,
    booked: mode === 'matboss' ? resolved.filter((c) => c.matboss.booked).length : 0,
    lost: mode === 'voicemail' ? resolved.filter((c) => c.voicemail.lost).length : 0,
  };

  const classNow = CLASSES_ON_THE_MAT[Math.min(CLASSES_ON_THE_MAT.length - 1, Math.floor(minute / 60))];
  const at = (offset: number) => formatMinuteOfDay(blockStart * 60 + offset);

  const log = EVENING.flatMap((call) => {
    const status = statusOf(call);
    if (status === 'waiting') return [];
    const lines = [`[${at(call.minute)}] ☎ Incoming call · ${call.caller.toLowerCase()} · ${coachName} is teaching`];
    if (status === 'resolved') {
      lines.push(mode === 'matboss'
        ? `[${at(call.minute)}] ✓ Answered in 2s · ${call.matboss.booked ? 'trial booked' : 'handled, no staff needed'}`
        : `[${at(call.minute + 1)}] ✕ Voicemail · ${call.voicemail.lost ? 'prospect gone' : 'pile grows'}`);
    }
    return lines;
  }).reverse();

  const accent = mode === 'matboss' ? 'text-green-400' : 'text-dojo-red';

  return (
    <section className="relative my-24 scroll-mt-32" id="demo-missed-calls">
      <div className="mb-6 flex items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-dojo-red/40 to-dojo-red/60" />
        <span className="text-[10px] font-mono text-dojo-red uppercase tracking-widest whitespace-nowrap">
          Leak #1 · Missed Calls · 01 / 06
        </span>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-dojo-red/40 to-dojo-red/60" />
      </div>

      <h2 className="font-heading text-3xl md:text-5xl text-white tracking-wide leading-tight">
        THE CALLS YOU MISS WHILE YOU TEACH
      </h2>
      <p className="mt-3 text-dojo-red font-mono text-xs uppercase tracking-[0.25em]">
        Same evening. Same six calls. Two endings.
      </p>
      <p className="mt-4 text-gray-400 max-w-2xl leading-relaxed">
        Most schools don't realize how many enrollments they lose between 5 and 9 PM. That's when parents call: after work, after school pickup. It's also exactly when everyone who could answer is on the mat. Run one evening of classes with voicemail picking up. Then run it again with <em className="text-white not-italic">MatBoss answering</em>.
      </p>

      <div className="mt-8 rounded-2xl border border-dojo-red/20 bg-dojo-dark/80 backdrop-blur-sm overflow-hidden">
        {/* Status bar */}
        <div className="border-b border-white/5 bg-black/40 px-6 py-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${running ? 'bg-green-500 animate-pulse' : complete ? 'bg-dojo-gold' : 'bg-gray-600'}`} />
            <span className="text-[11px] font-mono text-gray-400 uppercase tracking-widest">
              Tonight's classes — {running ? 'in session' : complete ? 'done' : 'not started'}
            </span>
          </div>
          <div className="font-mono text-xs text-gray-500 flex items-center gap-3 flex-wrap">
            {!idle && (
              <>
                <span>
                  Sim <span className="text-white">{at(minute)}</span> · on the mat: <span className="text-white">{classNow}</span>
                </span>
                <span className="text-gray-700">·</span>
              </>
            )}
            <span>
              Your academy now <span className="text-dojo-gold">{clock.clockShort}</span>
              {clock.onTheMat && <span className="text-dojo-red"> · class in session</span>}
            </span>
          </div>
        </div>

        <div className="relative h-1 bg-dojo-carbon">
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-100 ${mode === 'matboss' ? 'bg-gradient-to-r from-green-800 via-green-500 to-dojo-gold' : 'bg-gradient-to-r from-dojo-blood via-dojo-red to-dojo-crimson'}`}
            style={{ width: `${(minute / BLOCK_MINUTES) * 100}%` }}
          />
        </div>

        {/* Setup */}
        <div className="p-6 grid md:grid-cols-3 gap-4 border-b border-white/5">
          <div>
            <label className="block text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">Head coach</label>
            <input
              type="text"
              value={coach}
              onChange={(e) => setCoach(e.target.value)}
              disabled={running}
              className="w-full rounded bg-dojo-carbon border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-dojo-red disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">Evening class block</label>
            <select
              value={blockStart}
              onChange={(e) => setBlockStart(Number(e.target.value))}
              disabled={running}
              className="w-full rounded bg-dojo-carbon border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-dojo-red disabled:opacity-50"
            >
              {CLASS_BLOCKS.map((b) => <option key={b.start} value={b.start}>{b.label}</option>)}
            </select>
          </div>
          <div>
            <span className="block text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-2">Who answers the phone</span>
            <div className="grid grid-cols-2 rounded border border-white/10 overflow-hidden">
              <button
                onClick={() => { setMode('voicemail'); reset(); }}
                disabled={running}
                className={`py-2 text-[10px] font-mono uppercase tracking-widest transition-colors disabled:opacity-50 ${mode === 'voicemail' ? 'bg-dojo-red/15 text-dojo-red' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✕ Voicemail
              </button>
              <button
                onClick={() => { setMode('matboss'); reset(); }}
                disabled={running}
                className={`py-2 text-[10px] font-mono uppercase tracking-widest transition-colors disabled:opacity-50 ${mode === 'matboss' ? 'bg-green-500/15 text-green-400' : 'text-gray-600 hover:text-gray-400'}`}
              >
                ✓ MatBoss
              </button>
            </div>
          </div>
        </div>

        {/* Action */}
        <div className="px-6 py-4 bg-black/20 flex flex-wrap gap-3 justify-between items-center">
          <div className="flex gap-3">
            <button
              onClick={() => run(mode)}
              disabled={running}
              className="px-6 py-3 rounded bg-dojo-red text-white text-xs font-semibold uppercase tracking-widest disabled:opacity-40 hover:opacity-90 transition-opacity"
              style={{ boxShadow: running ? 'none' : '0 0 20px rgba(220,38,38,0.35)' }}
            >
              {running ? '● Classes in session' : complete ? '▶ Run it again' : "▶ Run tonight's classes"}
            </button>
            {!idle && (
              <button
                onClick={reset}
                className="px-4 py-3 rounded border border-white/10 text-white text-xs font-semibold uppercase tracking-widest hover:border-dojo-red/50 transition-colors"
              >
                Reset
              </button>
            )}
          </div>
          <div className="flex gap-4 text-[10px] font-mono text-gray-500 uppercase tracking-widest">
            <div>Calls <span className="text-white ml-1">{metrics.calls}</span></div>
            <div>Answered <span className={`${accent} ml-1`}>{metrics.answered}</span></div>
            <div>Trials booked <span className="text-dojo-gold ml-1">{metrics.booked}</span></div>
            <div>Lost <span className="text-dojo-red ml-1">{metrics.lost}</span></div>
          </div>
        </div>

        {/* Call cards + log */}
        <div className="grid lg:grid-cols-5 gap-0 border-t border-white/5">
          <div className="lg:col-span-3 p-6 border-r border-white/5 max-h-[560px] overflow-y-auto">
            <div className="text-[10px] font-mono text-gray-500 uppercase tracking-widest mb-4">
              Incoming calls · {CLASS_BLOCKS.find((b) => b.start === blockStart)?.label}
            </div>
            <div className="space-y-3">
              {EVENING.map((call) => (
                <CallCard
                  key={call.id}
                  call={call}
                  status={statusOf(call)}
                  mode={mode}
                  time={at(call.minute)}
                  coachName={coachName}
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 bg-black/60 p-6 max-h-[560px] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className={`text-[10px] font-mono uppercase tracking-widest ${accent}`}>● Phone log</div>
              <div className="text-[9px] font-mono text-gray-600">{log.length} entries</div>
            </div>
            <div className="font-mono text-[10px] leading-relaxed space-y-1">
              {log.length === 0 ? (
                <div className="text-gray-700">$ phones quiet. press run_</div>
              ) : (
                log.map((entry, i) => (
                  <div key={`${entry}-${i}`} className={i === 0 ? accent : 'text-gray-500'}>{entry}</div>
                ))
              )}
            </div>
          </div>
        </div>

        {complete && (
          <div className={`p-6 border-t ${mode === 'matboss' ? 'border-green-500/20 bg-gradient-to-r from-green-500/5 via-dojo-gold/5 to-green-500/5' : 'border-dojo-red/20 bg-gradient-to-r from-dojo-red/10 via-transparent to-dojo-red/10'}`}>
            {mode === 'voicemail' ? (
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <div className="text-[10px] font-mono text-dojo-red uppercase tracking-widest mb-1">✕ Class is over</div>
                  <div className="text-white font-heading text-xl md:text-2xl">Six calls. Zero answered. Zero trials booked.</div>
                  <div className="text-gray-500 text-sm mt-1 max-w-xl">
                    Two families booked with another school tonight. One parent never called back. You'll never know their names.
                  </div>
                </div>
                <button
                  onClick={() => run('matboss')}
                  className="px-5 py-3 rounded bg-green-600 text-white text-xs font-semibold uppercase tracking-widest hover:bg-green-700 transition-colors"
                >
                  ▶ Run the same night with MatBoss
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <div className="text-[10px] font-mono text-green-400 uppercase tracking-widest mb-1">✓ Class is over</div>
                  <div className="text-white font-heading text-xl md:text-2xl">You finish class. Three trials are already booked.</div>
                  <div className="text-gray-500 text-sm mt-1 max-w-xl">
                    Every caller got an answer while Coach {coachName} taught. One parent is in a follow-up sequence, one adult is waiting on a coach callback, and nobody stepped off the mat.
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-heading text-4xl text-dojo-gold">+3</div>
                  <div className="text-[9px] font-mono text-gray-500 uppercase tracking-widest">Trials while teaching</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function CallCard({ call, status, mode, time, coachName }: {
  call: EveningCall; status: CallStatus; mode: Mode; time: string; coachName: string;
}) {
  const outcome = mode === 'matboss' ? call.matboss : call.voicemail;
  const lost = mode === 'voicemail' && call.voicemail.lost;

  const badge = status === 'waiting'
    ? { label: 'Upcoming', cls: 'text-gray-600 bg-gray-800' }
    : status === 'ringing'
      ? { label: '☎ Ringing', cls: 'text-dojo-gold bg-dojo-gold/10 animate-pulse' }
      : mode === 'matboss'
        ? { label: call.matboss.booked ? '✓ Trial booked' : '✓ Answered', cls: 'text-green-400 bg-green-500/10' }
        : { label: lost ? '✕ Lost' : 'Voicemail', cls: lost ? 'text-dojo-red bg-dojo-red/15' : 'text-gray-400 bg-white/5' };

  const callerCls = call.caller === 'PARENT'
    ? 'text-dojo-gold border-dojo-gold/30 bg-dojo-gold/5'
    : call.caller === 'ADULT'
      ? 'text-blue-400 border-blue-500/30 bg-blue-500/5'
      : 'text-gray-400 border-white/10 bg-white/5';

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-500 ${
        status === 'waiting'
          ? 'border-white/5 bg-black/20 opacity-40'
          : status === 'ringing'
            ? 'border-dojo-gold/40 bg-dojo-gold/5 shadow-[0_0_20px_rgba(212,160,23,0.12)]'
            : lost
              ? 'border-dojo-red/30 bg-dojo-red/5'
              : mode === 'matboss'
                ? 'border-green-500/25 bg-green-500/5'
                : 'border-white/10 bg-dojo-carbon/50'
      }`}
    >
      <div className="flex items-center gap-3 mb-2 flex-wrap">
        <span className="font-mono text-xs text-white">{time}</span>
        <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-widest border ${callerCls}`}>{call.caller}</span>
        <span className={`ml-auto px-2 py-0.5 rounded text-[9px] font-mono uppercase tracking-widest ${badge.cls}`}>{badge.label}</span>
      </div>
      <div className="text-sm text-gray-200 italic">{call.ask}</div>
      {status === 'resolved' && (
        <div className={`text-xs leading-relaxed mt-3 px-3 py-2 rounded border-l-2 ${
          mode === 'matboss' ? 'bg-green-500/5 border-green-500/40 text-green-100' : lost ? 'bg-dojo-red/5 border-dojo-red/40 text-red-100' : 'bg-white/5 border-white/20 text-gray-300'
        }`}>
          {outcome.outcome.replace('your coach', `Coach ${coachName}`)}
        </div>
      )}
    </div>
  );
}
