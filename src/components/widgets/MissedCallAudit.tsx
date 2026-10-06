import { useMemo, useState } from 'react';

/**
 * The missed-call audit, as a widget.
 *
 * The whole point of this one is that the reader supplies the inputs and does
 * the multiplication himself — a number the owner calculates lands harder than
 * a number we assert, and it keeps MatBoss off the hook for invented
 * statistics. Every output is labelled illustrative for exactly that reason.
 */

interface AuditField {
  key: 'calls' | 'tuition' | 'months' | 'bookRate' | 'closeRate';
  label: string;
  hint: string;
  def: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
}

const FIELDS: AuditField[] = [
  { key: 'calls', label: 'Calls you miss in a week', hint: 'Check last week’s log between 4pm and 8pm.', def: 4, min: 0, max: 100, step: 1 },
  { key: 'tuition', label: 'Monthly tuition per student', hint: 'Use your real kids-program rate.', def: 165, min: 0, max: 1000, step: 5, prefix: '$' },
  { key: 'months', label: 'Average months a student stays', hint: 'Be conservative. Memberships outlast most owners’ guesses.', def: 12, min: 1, max: 120, step: 1 },
  { key: 'bookRate', label: 'Missed callers who would have tried a class', hint: 'A share, not a promise. 25% is a cautious start.', def: 25, min: 0, max: 100, step: 5, suffix: '%' },
  { key: 'closeRate', label: 'Trials that become members', hint: 'Your own conversion, from your own records.', def: 50, min: 0, max: 100, step: 5, suffix: '%' },
];

type FieldKey = AuditField['key'];

const money = (n: number) =>
  `$${Math.round(n).toLocaleString('en-US')}`;

export default function MissedCallAudit() {
  const [values, setValues] = useState<Record<FieldKey, number>>(
    () => Object.fromEntries(FIELDS.map((f) => [f.key, f.def])) as Record<FieldKey, number>
  );

  const result = useMemo(() => {
    const { calls, tuition, months, bookRate, closeRate } = values;
    const perStudent = tuition * months;
    const lostCallsPerMonth = calls * 4.33;
    const trialsLost = lostCallsPerMonth * (bookRate / 100);
    const studentsLost = trialsLost * (closeRate / 100);
    return {
      perStudent,
      lostCallsPerMonth,
      trialsLost,
      studentsLost,
      monthly: studentsLost * tuition,
      yearly: studentsLost * perStudent,
    };
  }, [values]);

  const set = (key: FieldKey, raw: string) => {
    const n = Number(raw);
    setValues((v) => ({ ...v, [key]: Number.isFinite(n) ? n : 0 }));
  };

  return (
    <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
      <div className="border-b border-white/5 bg-dojo-carbon/50 px-5 py-3">
        <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500">
          Missed-call audit · your numbers
        </h3>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {FIELDS.map((field) => (
          <label key={field.key} className="block">
            <span className="mb-1 block text-xs font-semibold text-gray-300">{field.label}</span>
            <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-dojo-black/60 px-3 py-2 focus-within:border-dojo-red/50">
              {field.prefix && <span className="font-mono text-sm text-gray-500">{field.prefix}</span>}
              <input
                type="number"
                inputMode="numeric"
                min={field.min}
                max={field.max}
                step={field.step}
                value={values[field.key]}
                onChange={(e) => set(field.key, e.target.value)}
                className="w-full bg-transparent font-mono text-sm text-white outline-none"
              />
              {field.suffix && <span className="font-mono text-sm text-gray-500">{field.suffix}</span>}
            </span>
            <span className="mt-1 block text-[10px] leading-snug text-gray-600">{field.hint}</span>
          </label>
        ))}
      </div>

      <div className="divide-y divide-white/5 border-t border-white/5">
        {[
          { label: 'What one student is worth to you', value: money(result.perStudent), note: 'tuition × months retained' },
          { label: 'Calls you miss in a month', value: result.lostCallsPerMonth.toFixed(0), note: 'your weekly count × 4.33' },
          { label: 'Of those, likely trial enquiries', value: result.trialsLost.toFixed(1), note: `at ${values.bookRate}% of callers` },
          { label: 'Students walking to another school', value: result.studentsLost.toFixed(1), note: `at ${values.closeRate}% trial conversion` },
          { label: 'Leaving your school every month', value: money(result.monthly), note: 'illustrative', strong: true },
          { label: 'Leaving over a year', value: money(result.yearly), note: 'illustrative', strong: true },
        ].map((row) => (
          <div
            key={row.label}
            className={`flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
              'strong' in row && row.strong ? 'bg-dojo-red/5' : ''
            }`}
          >
            <div>
              <span className={`text-sm ${'strong' in row && row.strong ? 'font-semibold text-white' : 'text-gray-400'}`}>
                {row.label}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-gray-600">
                {row.note}
              </span>
            </div>
            <span
              className={`font-mono text-sm font-bold ${
                'strong' in row && row.strong ? 'text-base text-dojo-red' : 'text-white'
              }`}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>

      <p className="border-t border-white/5 px-5 py-3 text-[11px] leading-relaxed text-gray-600">
        Illustrative arithmetic, not a projection and not a MatBoss result. Change the box above and the
        answer changes — that is the point. We are not claiming these numbers; you just built them.
      </p>
    </div>
  );
}
