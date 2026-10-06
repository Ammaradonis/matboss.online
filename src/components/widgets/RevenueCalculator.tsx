import { useMemo, useState } from 'react';

/**
 * The revenue math, priced in the owner's own currency.
 *
 * Voice rule from the playbook: never assert what a student is worth — hand the
 * owner the inputs and let him do the multiplication. Every figure below is
 * derived live from what he types, and the panel says so out loud.
 */

export default function RevenueCalculator() {
  const [tuition, setTuition] = useState(165);
  const [months, setMonths] = useState(12);
  const [monthlyCost, setMonthlyCost] = useState(197);
  const [setupCost, setSetupCost] = useState(119);
  const [recovered, setRecovered] = useState(2);

  const math = useMemo(() => {
    const perStudent = tuition * months;
    const studentsToCoverCost = monthlyCost > 0 && perStudent > 0 ? monthlyCost / perStudent : 0;
    const addedMonthly = recovered * tuition;
    const addedYearly = recovered * perStudent;
    // Months until cumulative recovered revenue clears the first year of cost.
    const firstYearCost = monthlyCost * 12 + setupCost;
    const monthsToPayBack =
      addedMonthly > 0 ? Math.max(0, (setupCost + monthlyCost) / addedMonthly) : 0;
    return {
      perStudent,
      studentsToCoverCost,
      addedMonthly,
      addedYearly,
      firstYearCost,
      monthsToPayBack,
      netFirstYear: addedYearly - firstYearCost,
    };
  }, [tuition, months, monthlyCost, setupCost, recovered]);

  const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

  const numberField = (
    label: string,
    value: number,
    onChange: (n: number) => void,
    hint: string,
    prefix = '$'
  ) => (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-gray-300">{label}</span>
      <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-dojo-black/60 px-3 py-2 focus-within:border-dojo-gold/50">
        <span className="font-mono text-sm text-gray-500">{prefix}</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={value}
          onChange={(e) => onChange(Number(e.target.value) || 0)}
          className="w-full bg-transparent font-mono text-sm text-white outline-none"
        />
      </span>
      <span className="mt-1 block text-[10px] leading-snug text-gray-600">{hint}</span>
    </label>
  );

  return (
    <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
      <div className="border-b border-white/5 bg-dojo-carbon/50 px-5 py-3">
        <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500">
          Run it with your numbers
        </h3>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-2">
        {numberField('Your monthly tuition per student', tuition, setTuition, 'Your real rate, not a national average.')}
        {numberField(
          'Months an average student stays',
          months,
          setMonths,
          'Be conservative. One student’s whole membership is the number that matters.',
          ''
        )}
        {numberField('MatBoss per month', monthlyCost, setMonthlyCost, 'Already filled in with our published price. Change it if you like.')}
        {numberField('One-time setup fee', setupCost, setSetupCost, 'Covers learning your school: schedule, programs, pricing policy, trial offer.')}
        {numberField(
          'Students you recover per month',
          recovered,
          setRecovered,
          'Pick a number you would defend to another owner.',
          ''
        )}
      </div>

      <div className="divide-y divide-white/5 border-t border-white/5">
        {[
          { label: 'What one student is worth to you', value: money(math.perStudent), note: 'your tuition × your retention' },
          {
            label: 'Students needed to cover the monthly fee',
            value: math.studentsToCoverCost.toFixed(2),
            note: 'fractional on purpose — that is how little it takes',
          },
          { label: 'Students needed to cover the whole first year', value: (math.firstYearCost / (math.perStudent || 1)).toFixed(2), note: 'fee plus setup' },
          { label: 'Added monthly revenue', value: money(math.addedMonthly), note: `at ${recovered} recovered student${recovered === 1 ? '' : 's'} per month`, strong: false },
          { label: 'Added revenue over a year', value: money(math.addedYearly), note: 'illustrative', strong: true },
          { label: 'Year one cost', value: money(math.firstYearCost), note: '12 months plus setup', strong: false },
          {
            label: 'Net over year one',
            value: `${math.netFirstYear < 0 ? '−' : ''}${money(Math.abs(math.netFirstYear))}`,
            note: math.netFirstYear < 0 ? 'this is the honest downside case' : 'illustrative',
            strong: true,
          },
        ].map((row) => (
          <div
            key={row.label}
            className={`flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
              row.strong ? 'bg-dojo-red/5' : ''
            }`}
          >
            <div>
              <span className={`text-sm ${row.strong ? 'font-semibold text-white' : 'text-gray-400'}`}>
                {row.label}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-gray-600">
                {row.note}
              </span>
            </div>
            <span className={`font-mono text-sm font-bold ${row.strong ? 'text-base text-dojo-red' : 'text-white'}`}>
              {row.value}
            </span>
          </div>
        ))}
      </div>

      <p className="border-t border-white/5 px-5 py-3 text-[11px] leading-relaxed text-gray-600">
        Every figure here is arithmetic you supplied, not a MatBoss result and not a projection. We do not
        guarantee enrollments, revenue or retention — nobody can honestly guarantee those. What we commit to
        is on the pricing page.
      </p>
    </div>
  );
}
