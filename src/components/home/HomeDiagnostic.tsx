import { Link } from 'react-router-dom';

const AUDIT = [
  {
    n: '01',
    q: 'Who answers your phone at 6:40pm on a Tuesday?',
    note: 'Not who should. Who actually does, while the kids’ class is running.',
  },
  {
    n: '02',
    q: 'How many calls came in last week that nobody picked up?',
    note: 'Pull the log and count. It takes ten minutes and the number is usually higher than owners expect.',
  },
  {
    n: '03',
    q: 'What would those calls have been worth at your tuition?',
    note: 'Missed calls × who would have tried a class × who signs × what one student is worth over their whole membership.',
  },
];

/**
 * The self-audit strip. Three questions and a link to the calculator.
 *
 * Deliberately puts the arithmetic in the visitor's hands before he has read a
 * single feature — a number he works out himself survives him thinking about it
 * overnight, which is the only thing that matters.
 */
export default function HomeDiagnostic() {
  return (
    <section className="relative overflow-hidden px-4 py-16 md:py-20">
      <div className="pointer-events-none absolute left-0 top-1/2 h-[400px] w-[400px] -translate-y-1/2 rounded-full bg-dojo-red/3 blur-[130px]" />

      <div className="reveal mx-auto max-w-5xl">
        <div className="mb-8 text-center">
          <span className="mb-3 inline-block rounded-full border border-dojo-gold/20 bg-dojo-gold/10 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-dojo-gold">
            Before you read anything else
          </span>
          <h2 className="mx-auto max-w-3xl font-heading text-2xl leading-tight tracking-wide text-white sm:text-3xl md:text-4xl">
            Audit your own phone before you take my word for anything.
          </h2>
        </div>

        <ol className="grid gap-4 md:grid-cols-3">
          {AUDIT.map((item) => (
            <li
              key={item.n}
              className="rounded-xl border border-white/5 bg-dojo-dark/60 p-5 transition-colors hover:border-dojo-red/20"
            >
              <span className="mb-3 block font-mono text-xs font-bold tracking-widest text-dojo-red">
                {item.n}
              </span>
              <p className="mb-2 font-heading text-lg leading-snug tracking-wide text-white">{item.q}</p>
              <p className="text-xs leading-relaxed text-gray-500">{item.note}</p>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-col items-center justify-center gap-3 text-center sm:flex-row">
          <a
            href="#booking"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-dojo-red px-5 py-2.5 font-heading text-sm tracking-wider text-white transition-colors hover:bg-dojo-crimson"
          >
            <span>Book Your Free Diagnosis Call</span>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7l7 7-7 7" />
            </svg>
          </a>
          <Link
            to="/revenue-math"
            className="text-xs font-medium text-gray-400 underline underline-offset-4 transition-colors hover:text-white"
          >
            or run the numbers yourself first
          </Link>
        </div>
      </div>
    </section>
  );
}
