// The two existing Vapi front-desk demo agents, keyed by the market they speak for.
// The homepage picks one from the visitor's IP country (see FrontDeskDemo).
// These IDs are public: the browser sends the chosen one with every web call.

export type DemoRegion = 'US' | 'UK';

export interface FrontDeskAgent {
  region: DemoRegion;
  /** Saved Vapi assistant ID. */
  assistantId: string;
  /** Short form for the country/region toggle. */
  short: string;
  /** How the agent introduces itself on the call. */
  agentName: string;
  /** The accent and word choices this agent was configured with. */
  speaks: string;
  /** The school the agent answers for, as it says it aloud. */
  answersFor: string;
}

export const FRONT_DESK_AGENTS: Record<DemoRegion, FrontDeskAgent> = {
  US: {
    region: 'US',
    assistantId: 'a960c2ea-a258-40de-8608-9263556368ef',
    short: 'US',
    agentName: 'Clara',
    speaks: 'US English, Texas front desk',
    answersFor: 'Fearless Martial Arts, Austin',
  },
  UK: {
    region: 'UK',
    assistantId: 'd48b0010-5c23-4196-a199-4709b8dddc49',
    short: 'UK',
    agentName: 'Dan',
    speaks: 'British English, Manchester club',
    answersFor: 'Gracie Martial Arts, Manchester',
  },
};

/** Outside the two configured markets everyone hears the US agent. */
export const DEFAULT_DEMO_REGION: DemoRegion = 'US';

// The UK and the Crown Dependencies, the same set the currency switch uses.
const UK_COUNTRIES = new Set(['GB', 'IM', 'JE', 'GG']);

/** A UK IP gets the UK agent; any other country, or no answer at all, gets the US agent. */
export function regionForCountry(country: unknown): DemoRegion {
  if (typeof country !== 'string') return DEFAULT_DEMO_REGION;
  return UK_COUNTRIES.has(country.trim().toUpperCase()) ? 'UK' : DEFAULT_DEMO_REGION;
}

/** The Vapi public key is client-side by design; the private key never reaches the bundle. */
export const VAPI_PUBLIC_KEY = (import.meta.env.VITE_VAPI_PUBLIC_KEY as string | undefined)?.trim() ?? '';
