import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import MissedCallAudit from '../widgets/MissedCallAudit';
import RevenueCalculator from '../widgets/RevenueCalculator';
import FrontDeskHours from '../widgets/FrontDeskHours';

/**
 * Block model for the long-form sales pages and their new editions.
 *
 * The pages are long-form sales copy, so the content lives in `src/data/pages/`
 * as typed data and this file renders it. Adding a block type here makes it
 * available to every page.
 */

export interface ProseBlock {
  kind: 'prose';
  body: string;
}

export interface PointsBlock {
  kind: 'points';
  title?: string;
  intro?: string;
  items: { title: string; body: string }[];
  /** Two columns on wide screens. */
  columns?: 1 | 2;
}

export interface StepsBlock {
  kind: 'steps';
  title?: string;
  intro?: string;
  items: { label: string; title: string; body: string }[];
}

export interface RowsBlock {
  kind: 'rows';
  title?: string;
  intro?: string;
  items: { left: string; right: string; note?: string; strong?: boolean }[];
  footnote?: string;
}

export interface QaBlock {
  kind: 'qa';
  title?: string;
  intro?: string;
  items: { q: string; a: string }[];
}

export interface CalloutBlock {
  kind: 'callout';
  tone?: 'red' | 'gold' | 'neutral';
  title?: string;
  body: string;
  attribution?: string;
}

export interface StraightBlock {
  kind: 'straight';
  /** The objection, in the owner's own words, quotes included. */
  objection: string;
  /** The honest answer. May include a "we'll tell you no" ending. */
  answer: string;
  /** Optional short verdict line, e.g. "This one is a real reason to wait." */
  verdict?: string;
}

export interface ChecklistBlock {
  kind: 'checklist';
  title?: string;
  intro?: string;
  items: string[];
}

/**
 * Interactive embeds render a registered component by id. Keeps the data file
 * serialisable and the widgets testable in isolation.
 */
export type WidgetId = 'missed-call-audit' | 'revenue-calculator' | 'front-desk-hours';

export interface WidgetBlock {
  kind: 'widget';
  widget: WidgetId;
  title?: string;
  intro?: string;
  footnote?: string;
}

export interface CtaBlock {
  kind: 'cta';
  title: string;
  body: string;
  primary?: { href: string; label: string };
  /** Optional secondary link. */
  link?: { to: string; label: string };
}

export interface LinksBlock {
  kind: 'links';
  title: string;
  items: { to: string; label: string }[];
}

export type ContentBlock =
  | ProseBlock
  | PointsBlock
  | StepsBlock
  | RowsBlock
  | QaBlock
  | CalloutBlock
  | StraightBlock
  | ChecklistBlock
  | WidgetBlock
  | CtaBlock
  | LinksBlock;

/* ──────────────────────────────────────────────
   Shared shells
   ────────────────────────────────────────────── */

export function SectionShell({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow?: string;
  title?: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section className="reveal px-4 py-12 md:py-16">
      <div className="mx-auto max-w-5xl">
        {(eyebrow || title || intro) && (
          <header className="mb-8 max-w-3xl">
            {eyebrow && (
              <span className="mb-3 inline-block rounded-full border border-dojo-red/20 bg-dojo-red/10 px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-dojo-red">
                {eyebrow}
              </span>
            )}
            {title && (
              <h2 className="font-heading text-2xl leading-tight tracking-wide text-white sm:text-3xl md:text-4xl">
                {title}
              </h2>
            )}
            {intro && <p className="mt-3 text-sm leading-relaxed text-gray-400 sm:text-base">{intro}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────
   Block renderer
   ────────────────────────────────────────────── */

function Widget({ id }: { id: WidgetId }) {
  const registry: Record<WidgetId, ReactNode> = {
    'missed-call-audit': <MissedCallAudit />,
    'revenue-calculator': <RevenueCalculator />,
    'front-desk-hours': <FrontDeskHours />,
  };
  return <>{registry[id]}</>;
}

export default function Blocks({ blocks }: { blocks: ContentBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'links':
            return (
              <SectionShell key={i} title={block.title}>
                <ul className="flex flex-wrap gap-3">
                  {block.items.map((item) => (
                    <li key={item.to}>
                      <Link to={item.to} className="inline-block rounded-lg border border-white/15 px-4 py-3 text-sm text-gray-200 transition-colors hover:border-dojo-gold/50 hover:text-white">
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </SectionShell>
            );
          case 'prose':
            return (
              <SectionShell key={i}>
                <p className="max-w-3xl text-sm leading-relaxed text-gray-300 sm:text-base">{block.body}</p>
              </SectionShell>
            );

          case 'points':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <div
                  className={`grid gap-4 ${
                    block.columns === 1 ? '' : 'md:grid-cols-2'
                  }`}
                >
                  {block.items.map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-white/5 bg-dojo-dark/60 p-5 transition-colors hover:border-dojo-red/20"
                    >
                      <h3 className="mb-2 font-heading text-lg tracking-wider text-white">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-gray-400">{item.body}</p>
                    </div>
                  ))}
                </div>
              </SectionShell>
            );

          case 'steps':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <ol className="space-y-3">
                  {block.items.map((item) => (
                    <li
                      key={item.label}
                      className="flex flex-col gap-2 rounded-xl border border-white/5 bg-dojo-dark/60 p-5 sm:flex-row sm:gap-5"
                    >
                      <span className="font-mono text-xs font-bold tracking-widest text-dojo-gold sm:w-24 sm:flex-shrink-0 sm:pt-1">
                        {item.label}
                      </span>
                      <div>
                        <h3 className="mb-1.5 font-heading text-lg tracking-wider text-white">{item.title}</h3>
                        <p className="text-sm leading-relaxed text-gray-400">{item.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </SectionShell>
            );

          case 'rows':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
                  <div className="divide-y divide-white/5">
                    {block.items.map((row) => (
                      <div
                        key={row.left}
                        className={`flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                          row.strong ? 'bg-dojo-red/5' : ''
                        }`}
                      >
                        <div>
                          <span className={`text-sm ${row.strong ? 'font-semibold text-white' : 'text-gray-400'}`}>
                            {row.left}
                          </span>
                          {row.note && <span className="mt-0.5 block text-[11px] text-gray-600">{row.note}</span>}
                        </div>
                        <span
                          className={`font-mono text-sm font-bold ${
                            row.strong ? 'text-base text-dojo-red' : 'text-white'
                          }`}
                        >
                          {row.right}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                {block.footnote && (
                  <p className="mx-auto mt-3 max-w-2xl text-[11px] leading-relaxed text-gray-600">{block.footnote}</p>
                )}
              </SectionShell>
            );

          case 'qa':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <div className="mx-auto max-w-3xl divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
                  {block.items.map((item) => (
                    <details key={item.q} className="group px-5 py-4">
                      <summary className="cursor-pointer list-none text-sm font-semibold text-white marker:hidden">
                        <span className="flex items-start justify-between gap-4">
                          <span>{item.q}</span>
                          <span className="mt-0.5 flex-shrink-0 font-mono text-dojo-red transition-transform group-open:rotate-45">
                            +
                          </span>
                        </span>
                      </summary>
                      <p className="mt-3 text-sm leading-relaxed text-gray-400">{item.a}</p>
                    </details>
                  ))}
                </div>
              </SectionShell>
            );

          case 'callout': {
            const tone = block.tone ?? 'neutral';
            const styles = {
              red: 'border-dojo-red/20 bg-dojo-red/5',
              gold: 'border-dojo-gold/20 bg-dojo-gold/5',
              neutral: 'border-white/10 bg-dojo-dark/60',
            }[tone];
            const accent = { red: 'text-dojo-red', gold: 'text-dojo-gold', neutral: 'text-gray-300' }[tone];
            return (
              <SectionShell key={i}>
                <div className={`mx-auto max-w-3xl rounded-2xl border p-6 ${styles}`}>
                  {block.title && (
                    <h3 className={`mb-2 font-heading text-lg tracking-wider ${accent}`}>{block.title}</h3>
                  )}
                  <p className="text-sm leading-relaxed text-gray-300">{block.body}</p>
                  {block.attribution && (
                    <p className="mt-3 text-[11px] uppercase tracking-widest text-gray-600">{block.attribution}</p>
                  )}
                </div>
              </SectionShell>
            );
          }

          case 'straight':
            return (
              <SectionShell key={i}>
                <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-white/5 bg-dojo-dark/60">
                  <div className="border-b border-white/5 bg-dojo-carbon/40 px-5 py-4">
                    <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-gray-600">
                      What owners say
                    </span>
                    <p className="font-heading text-lg leading-snug tracking-wide text-white">
                      {block.objection}
                    </p>
                  </div>
                  <div className="px-5 py-4">
                    <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-dojo-gold">
                      Straight answer
                    </span>
                    <p className="text-sm leading-relaxed text-gray-300">{block.answer}</p>
                    {block.verdict && (
                      <p className="mt-3 border-l-2 border-dojo-red/40 pl-3 text-[13px] font-medium leading-relaxed text-gray-400">
                        {block.verdict}
                      </p>
                    )}
                  </div>
                </div>
              </SectionShell>
            );

          case 'checklist':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <ul className="mx-auto grid max-w-3xl gap-2.5">
                  {block.items.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-gray-300">
                      <svg
                        className="mt-1 h-4 w-4 flex-shrink-0 text-dojo-gold"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </SectionShell>
            );

          case 'widget':
            return (
              <SectionShell key={i} title={block.title} intro={block.intro}>
                <Widget id={block.widget} />
                {block.footnote && (
                  <p className="mx-auto mt-3 max-w-3xl text-[11px] leading-relaxed text-gray-600">{block.footnote}</p>
                )}
              </SectionShell>
            );

          case 'cta':
            return (
              <SectionShell key={i}>
                <div className="mx-auto max-w-3xl rounded-2xl border border-dojo-red/20 bg-gradient-to-br from-dojo-red/8 to-transparent p-6 text-center md:p-8">
                  <h3 className="mb-2 font-heading text-2xl tracking-wider text-white">{block.title}</h3>
                  <p className="mx-auto mb-5 max-w-xl text-sm leading-relaxed text-gray-400">{block.body}</p>
                  <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                    <a
                      href={block.primary?.href ?? '#booking'}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-dojo-red px-6 py-3 font-heading text-sm tracking-wider text-white transition-colors hover:bg-dojo-crimson red-glow-hover"
                    >
                      {block.primary?.label ?? 'Book Your Free Diagnosis Call'}
                    </a>
                    <Link
                      to={block.link?.to ?? '/how-it-works'}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 px-6 py-3 text-sm font-medium text-gray-200 transition-colors hover:border-white/35"
                    >
                      {block.link?.label ?? 'See how it works'}
                    </Link>
                  </div>
                </div>
              </SectionShell>
            );

          default:
            return null;
        }
      })}
    </>
  );
}
