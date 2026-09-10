import type { Context } from '@netlify/functions';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
};

type AiAction =
  | 'none'
  | 'ask_followup'
  | 'offer_slots'
  | 'microproof'
  | 'mat_tour'
  | 'calendar_share'
  | 'escalate';

interface AiReply {
  text: string;
  quickReplies?: string[];
  action?: AiAction;
  confidence?: number;
  provider?: 'openai' | 'anthropic';
  model?: string;
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

function readEnv(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

function truncate(value: unknown, max = 1400): string {
  if (typeof value !== 'string') return '';
  const compact = value.replace(/\s+/g, ' ').trim();
  return compact.length > max ? `${compact.slice(0, max - 1)}...` : compact;
}

function safeJsonSlice(value: unknown, max = 5000): string {
  try {
    return truncate(JSON.stringify(value ?? null), max);
  } catch {
    return 'null';
  }
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function normalizeAction(value: unknown): AiAction {
  const allowed: AiAction[] = ['none', 'ask_followup', 'offer_slots', 'microproof', 'mat_tour', 'calendar_share', 'escalate'];
  return allowed.includes(value as AiAction) ? value as AiAction : 'none';
}

function sanitizeReply(payload: Record<string, unknown>, provider: 'openai' | 'anthropic', model: string): AiReply {
  const quickReplies = Array.isArray(payload.quickReplies)
    ? payload.quickReplies
        .filter((reply): reply is string => typeof reply === 'string')
        .map(reply => truncate(reply, 56))
        .filter(Boolean)
        .slice(0, 4)
    : undefined;

  return {
    text: truncate(payload.text, 1200) || 'I am here with you. Tell me the one thing you want solved first: schedule, safety, price, or booking.',
    quickReplies,
    action: normalizeAction(payload.action),
    confidence: typeof payload.confidence === 'number'
      ? Math.max(0, Math.min(1, payload.confidence))
      : undefined,
    provider,
    model,
  };
}

function buildSystemPrompt(): string {
  return [
    'You are MatBoss, the conversational booking assistant for a demo martial arts academy. The academy is not tied to any city, so never name a city, region, or street address.',
    'Your job is to help a prospective student or parent move toward a trial class with warmth, clarity, and low friction.',
    'You are a conversational layer only. The application handles actual slot cards, booking confirmation, calendar sync, escalation, and microproof UI.',
    'Do not claim a booking is confirmed. Do not invent exact prices, policies, legal claims, live inventory, or medical guarantees.',
    'Use the provided context. If the user is nervous, be calmer and more reassuring. If they are excited, be concise and faster-moving.',
    'If the user asks two things, answer both briefly and still move the conversation forward.',
    'Prefer one short paragraph. Keep the tone energetic but not chaotic.',
    'Return strict JSON only with this shape:',
    '{"text":"assistant reply","quickReplies":["short option"],"action":"none|ask_followup|offer_slots|microproof|mat_tour|calendar_share|escalate","confidence":0.0}',
    'Use action=offer_slots only when the user is ready to see schedule options.',
    'Use action=microproof when an objection needs proof after your reply.',
    'Use action=calendar_share when a ready-to-book user would benefit from calendar availability matching.',
    'Use action=mat_tour when uncertainty, fear, or not-knowing-what-to-expect is the main issue.',
    'Use action=escalate only for explicit human requests, repeated frustration, legal/medical complexity, or low confidence.',
  ].join('\n');
}

function buildUserPrompt(body: Record<string, unknown>): string {
  return [
    `User message: ${truncate(body.userText, 1000)}`,
    `Detected intent context: ${safeJsonSlice(body.intents, 1200)}`,
    `Sentiment: ${truncate(body.sentiment, 80)}`,
    `Conversation state: ${safeJsonSlice(body.state, 1200)}`,
    `Known entities: ${safeJsonSlice(body.entities, 1600)}`,
    `Memory/risk summary: ${safeJsonSlice(body.memory, 1600)}`,
    `Geo/clock context: ${safeJsonSlice({ geoStatus: body.geoStatus, clock: body.clock }, 1000)}`,
    `Recent conversation: ${safeJsonSlice(body.recentMessages, 2200)}`,
    `Recently offered slots: ${safeJsonSlice(body.lastOfferedSlots, 1400)}`,
  ].join('\n\n');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAI(systemPrompt: string, userPrompt: string): Promise<AiReply> {
  const apiKey = readEnv('OPENAI_API_KEY', 'OPENAI-API-KEY');
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');

  const model = readEnv('OPENAI_MODEL') || 'gpt-4o-mini';
  const res = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      max_tokens: 420,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`OpenAI request failed: ${res.status} ${detail.slice(0, 240)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('OpenAI returned no text content');

  const parsed = extractJsonObject(content);
  if (!parsed) throw new Error('OpenAI returned non-JSON content');
  return sanitizeReply(parsed, 'openai', model);
}

async function callAnthropic(systemPrompt: string, userPrompt: string): Promise<AiReply> {
  const apiKey = readEnv('ANTHROPIC_API_KEY');
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not configured');

  const model = readEnv('ANTHROPIC_MODEL') || 'claude-3-5-haiku-latest';
  const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 420,
      temperature: 0.35,
      system: systemPrompt,
      messages: [
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Anthropic request failed: ${res.status} ${detail.slice(0, 240)}`);
  }

  const data = await res.json();
  const content = Array.isArray(data?.content)
    ? data.content.map((part: any) => part?.text).filter(Boolean).join('\n')
    : '';
  if (!content) throw new Error('Anthropic returned no text content');

  const parsed = extractJsonObject(content);
  if (!parsed) throw new Error('Anthropic returned non-JSON content');
  return sanitizeReply(parsed, 'anthropic', model);
}

export default async (req: Request, _context: Context) => {
  if (req.method === 'OPTIONS') {
    return new Response('', { status: 204, headers });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'Invalid JSON body' });
  }

  if (!truncate(body.userText, 1000)) {
    return json(400, { error: 'Missing userText' });
  }

  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(body);
  const errors: string[] = [];

  try {
    const reply = await callOpenAI(systemPrompt, userPrompt);
    return json(200, reply as unknown as Record<string, unknown>);
  } catch (err: any) {
    errors.push(err?.message || 'OpenAI failed');
  }

  try {
    const reply = await callAnthropic(systemPrompt, userPrompt);
    return json(200, { ...reply, fallbackUsed: true } as unknown as Record<string, unknown>);
  } catch (err: any) {
    errors.push(err?.message || 'Anthropic failed');
  }

  return json(503, {
    error: 'AI providers unavailable',
    detail: errors.map(error => error.replace(/sk-[A-Za-z0-9_-]+/g, '[redacted]')).slice(0, 2),
  });
};
