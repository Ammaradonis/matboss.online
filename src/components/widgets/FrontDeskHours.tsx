/**
 * The coverage gap, drawn instead of argued.
 *
 * Rows are the weekday teaching hours, columns are days. "Desk staffed" is the
 * school's own declared cover; "calls landing" is the pattern the corpus keeps
 * returning to — parents phoning on the way home from work and after bedtime.
 * No statistics are claimed here, only the shape of the collision.
 */

type Cell = { deskStaffed: boolean; callLoad: 'low' | 'medium' | 'peak' };

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const SLOTS: { label: string; cells: Cell[] }[] = [
  {
    label: '9–12',
    cells: [
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: false, callLoad: 'medium' },
    ],
  },
  {
    label: '12–3',
    cells: [
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: true, callLoad: 'low' },
      { deskStaffed: false, callLoad: 'low' },
    ],
  },
  {
    label: '3–5',
    cells: [
      { deskStaffed: true, callLoad: 'medium' },
      { deskStaffed: true, callLoad: 'medium' },
      { deskStaffed: true, callLoad: 'medium' },
      { deskStaffed: true, callLoad: 'medium' },
      { deskStaffed: true, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'low' },
    ],
  },
  {
    label: '5–7',
    cells: [
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'medium' },
    ],
  },
  {
    label: '7–9',
    cells: [
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'peak' },
      { deskStaffed: false, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'medium' },
    ],
  },
  {
    label: '9–11',
    cells: [
      { deskStaffed: false, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'medium' },
      { deskStaffed: false, callLoad: 'low' },
      { deskStaffed: false, callLoad: 'low' },
    ],
  },
];

const LOAD_STYLE: Record<Cell['callLoad'], string> = {
  low: 'bg-white/[0.03]',
  medium: 'bg-dojo-gold/10',
  peak: 'bg-dojo-red/25',
};

export default function FrontDeskHours() {
  return (
    <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 bg-dojo-carbon/50 px-5 py-3">
        <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500">
          A typical teaching week
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-[10px] uppercase tracking-wider text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-dojo-red/40" /> peak calls
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-dojo-gold/25" /> calls trickling in
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-white/25" /> desk staffed
          </span>
        </div>
      </div>

      <div className="overflow-x-auto p-5">
        <table className="w-full min-w-[520px] border-separate border-spacing-1">
          <caption className="sr-only">
            Weekly call volume against front desk coverage, showing the uncovered evening window.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-16 text-left font-mono text-[10px] uppercase tracking-widest text-gray-600">
                Time
              </th>
              {DAYS.map((day) => (
                <th key={day} scope="col" className="font-mono text-[10px] uppercase tracking-widest text-gray-500">
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SLOTS.map((slot) => (
              <tr key={slot.label}>
                <th scope="row" className="pr-2 text-left font-mono text-[11px] text-gray-500">
                  {slot.label}
                </th>
                {slot.cells.map((cell, i) => (
                  <td key={i} className="p-0">
                    <div
                      className={`relative h-9 w-full rounded-md ${LOAD_STYLE[cell.callLoad]} ${
                        cell.deskStaffed ? 'ring-1 ring-inset ring-white/25' : ''
                      }`}
                      title={`${DAYS[i]} ${slot.label} — ${
                        cell.deskStaffed ? 'desk staffed' : 'nobody at the desk'
                      }, ${cell.callLoad} call volume`}
                    >
                      {cell.deskStaffed && (
                        <span className="absolute inset-0 flex items-center justify-center text-[9px] font-semibold uppercase tracking-wide text-gray-300">
                          desk
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 border-t border-white/5 px-5 py-4 sm:grid-cols-3">
        <div>
          <div className="font-heading text-2xl text-dojo-red">5–9pm</div>
          <div className="text-[10px] uppercase tracking-widest text-gray-500">Peak call window</div>
        </div>
        <div>
          <div className="font-heading text-2xl text-dojo-gold">Same hours</div>
          <div className="text-[10px] uppercase tracking-widest text-gray-500">Peak class window</div>
        </div>
        <div>
          <div className="font-heading text-2xl text-white">That collision</div>
          <div className="text-[10px] uppercase tracking-widest text-gray-500">Is the whole product</div>
        </div>
      </div>

      <p className="border-t border-white/5 px-5 py-3 text-[11px] leading-relaxed text-gray-600">
        The shape of the week, not a measurement of your school. Your timetable and your log are the real
        inputs — that is what the free diagnosis call looks at.
      </p>
    </div>
  );
}
