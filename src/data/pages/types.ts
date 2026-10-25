import type { ContentBlock } from '../../components/content/Blocks';

export interface PageContent {
  /** Route path, e.g. `/how-it-works`. */
  path: string;
  /** Nav + breadcrumb label. */
  label: string;
  /** Small uppercase label above the H1. */
  eyebrow: string;
  h1: string;
  /** One or two sentences under the H1. */
  lede: string;
  /** 3–4 short pills under the lede. */
  chips?: string[];
  /** SEO <title>. */
  seoTitle: string;
  /** SEO meta description. */
  seoDescription: string;
  /** FAQ entries that feed FAQPage schema. */
  faq?: { question: string; answer: string }[];
  /**
   * New editions keep the original route and copy intact. `previousEditionPath`
   * links a 3.0 edition back to the 2.0 edition of the same topic.
   */
  edition?: { originalPath: string; previousEditionPath?: string; bookingTitle: string; bookingBody: string };
  blocks: ContentBlock[];
}
