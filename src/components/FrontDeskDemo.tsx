import { useCallback, useEffect, useRef, useState } from 'react';
import type Vapi from '@vapi-ai/web';
import { fetchVisitorGeo } from '../lib/visitorGeo';
import {
  DEFAULT_DEMO_REGION,
  FRONT_DESK_AGENTS,
  VAPI_PUBLIC_KEY,
  regionForCountry,
  type DemoRegion,
} from '../lib/vapiFrontDesk';

// The two saved front-desk demo agents, embedded as live web calls. Which one answers is
// decided by the visitor's IP country: a UK IP gets the UK agent, everyone else the US one.

type CallState = 'idle' | 'connecting' | 'live' | 'ended';

const TYPE_HELP: Record<DemoRegion, string> = {
  US: 'Try it the way a parent would: "Hi, my seven-year-old wants to start karate. What does it cost?"',
  UK: 'Try it the way a parent would: "Hiya, my lad is seven and wants to start. How much is it a month?"',
};

function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const text = raw.toLowerCase();
  if (text.includes('permission') || text.includes('denied') || text.includes('notallowed')) {
    return 'Your browser blocked the microphone. Allow microphone access for this site, then start the call again.';
  }
  if (text.includes('notfound') || text.includes('no device') || text.includes('devicesnotfound')) {
    return 'No microphone was found. Plug one in, then start the call again.';
  }
  if (text.includes('secure') || text.includes('https')) {
    return 'Web calls need a secure page. Open the site over HTTPS, then start the call again.';
  }
  return raw || 'The call could not start. Check your connection, then try again.';
}

export default function FrontDeskDemo() {
  const [region, setRegion] = useState<DemoRegion>(DEFAULT_DEMO_REGION);
  // True once the IP lookup has answered, so "matched to your location" is only claimed when it is.
  const [located, setLocated] = useState(false);
  const [callState, setCallState] = useState<CallState>('idle');
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');

  const agent = FRONT_DESK_AGENTS[region];
  const agentRef = useRef(agent);
  agentRef.current = agent;

  const vapiRef = useRef<Vapi | null>(null);
  // Guards the fast double-click that would otherwise start two calls.
  const startingRef = useRef(false);
  const speakingRef = useRef(false);
  const callLiveRef = useRef(false);

  // The visitor's IP country decides which agent is loaded. One lookup per page load, shared.
  useEffect(() => {
    let active = true;
    void fetchVisitorGeo().then((geo) => {
      if (!active) return;
      setRegion(regionForCountry(geo?.country));
      setLocated(Boolean(geo));
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleMute = useCallback(() => {
    const vapi = vapiRef.current;
    if (!vapi || !callLiveRef.current) return;
    const next = !vapi.isMuted();
    vapi.setMuted(next);
    setMuted(next);
  }, []);

  // Build the client once. Loading the SDK and the key on mount keeps the call to one click.
  useEffect(() => {
    if (!VAPI_PUBLIC_KEY) return;
    let active = true;

    void import('@vapi-ai/web').then(({ default: VapiClient }) => {
      if (!active) return;
      // Held in a ref so the cleanup below can reach it even if it resolves after unmount.
      const instance = new VapiClient(VAPI_PUBLIC_KEY);
      vapiRef.current = instance;

      instance.on('call-start', () => {
        startingRef.current = false;
        callLiveRef.current = true;
        setCallState('live');
        setCaption('');
      });

      instance.on('call-end', () => {
        startingRef.current = false;
        callLiveRef.current = false;
        setCallState('ended');
        setSpeaking(false);
        speakingRef.current = false;
        setMuted(false);
        setCaption('');
      });

      instance.on('speech-start', () => {
        speakingRef.current = true;
        setSpeaking(true);
      });
      instance.on('speech-end', () => {
        speakingRef.current = false;
        setSpeaking(false);
      });

      // Fires many times a second, so only a change of state reaches React.
      instance.on('volume-level', (level: number) => {
        const loud = level > 0.04;
        if (loud !== speakingRef.current) {
          speakingRef.current = loud;
          setSpeaking(loud);
        }
      });

      instance.on('message', (message: { type?: string; role?: string; transcript?: string }) => {
        if (message?.type?.startsWith('transcript') && message.role === 'assistant' && message.transcript) {
          setCaption(message.transcript);
        }
      });

      instance.on('error', (err: unknown) => {
        startingRef.current = false;
        if (!callLiveRef.current) {
          setCallState('idle');
          setError(errorText(err));
        }
      });
    });

    return () => {
      active = false;
      const current = vapiRef.current;
      vapiRef.current = null;
      callLiveRef.current = false;
      if (current) {
        current.removeAllListeners();
        void current.stop().catch(() => undefined);
      }
    };
  }, []);

  const startCall = useCallback(async () => {
    const vapi = vapiRef.current;
    // Only reachable in the instant between mount and the SDK import resolving.
    if (!vapi) {
      setError('The voice agent is still loading. Try again in a second.');
      return;
    }
    if (startingRef.current || callLiveRef.current) return;
    startingRef.current = true;
    setError('');
    setCaption('');
    setCallState('connecting');
    try {
      // Denied after 12s instead of leaving the button spinning forever.
      const timeout = new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('The call did not connect in time. Please try again.')), 12_000)
      );
      await Promise.race([vapi.start(agentRef.current.assistantId), timeout]);
    } catch (err) {
      startingRef.current = false;
      // A call that connected while the timeout was pending keeps its own state.
      if (!callLiveRef.current) {
        setCallState('idle');
        setError(errorText(err));
      }
    }
  }, []);

  const endCall = useCallback(() => {
    const vapi = vapiRef.current;
    if (!vapi) return;
    setCallState('ended');
    callLiveRef.current = false;
    vapi.stop().catch(() => undefined);
  }, []);

  const live = callState === 'live';
  const busy = callState === 'connecting';
  const statusLabel = live ? 'On the call' : busy ? 'Connecting' : callState === 'ended' ? 'Call ended' : 'Ready';

  return (
    <div className="mx-auto max-w-xl">
      <div className="relative overflow-hidden rounded-2xl border border-dojo-red/20 bg-dojo-dark/80 p-5 shadow-[0_0_60px_-20px_rgba(220,38,38,0.45)] sm:p-6">
        <div className="pointer-events-none absolute -top-24 right-0 h-48 w-48 rounded-full bg-dojo-red/10 blur-[80px]" />

        <div className="relative">
          {/* Which agent this visitor got, and why */}
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-dojo-red/25 bg-dojo-red/10 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-dojo-red">
              <span className={`h-1.5 w-1.5 rounded-full bg-dojo-red ${live ? 'animate-pulse' : ''}`} />
              Live agent · {agent.region} front desk
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-mono uppercase tracking-widest text-gray-400">
              {located ? 'Matched to your location' : 'Default market'}
            </span>
          </div>

          <h2 id="front-desk-demo-heading" className="mb-2 text-center font-heading text-xl tracking-wider text-white sm:text-2xl">
            Test The Front Desk Assistant
          </h2>
          <p className="mx-auto mb-4 max-w-md text-center text-[11px] leading-relaxed text-gray-400 sm:text-xs">
            This is the agent that answers your school's phone while you're on the mat. It speaks{' '}
            <span className="text-gray-300">{agent.speaks}</span> and answers for{' '}
            <span className="text-gray-300">{agent.answersFor}</span>. Ask it about a free trial class, ages,
            or the timetable, and see how it handles the price question.
          </p>

          {/* Action buttons */}
          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:justify-center">
            {live ? (
              <>
                <button
                  type="button"
                  onClick={endCall}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-dojo-red px-6 py-3 text-sm font-heading tracking-wider text-white transition-all duration-200 hover:bg-dojo-crimson red-glow-hover"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08a.956.956 0 0 1-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .27-.11.52-.29.7l-2.48 2.48a.996.996 0 0 1-.71.29c-.27 0-.52-.11-.7-.28a11.27 11.27 0 0 0-2.67-1.85.998.998 0 0 1-.56-.9v-3.1C15.15 9.25 13.6 9 12 9Z" />
                  </svg>
                  End The Call
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-pressed={muted}
                  className={`inline-flex items-center justify-center gap-2 rounded-lg border px-5 py-3 text-sm font-heading tracking-wider transition-all duration-200 ${
                    muted
                      ? 'border-dojo-gold/40 bg-dojo-gold/10 text-dojo-gold'
                      : 'border-white/15 bg-white/5 text-gray-300 hover:border-white/30'
                  }`}
                >
                  {muted ? 'Unmute Me' : 'Mute Me'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void startCall()}
                disabled={busy || !VAPI_PUBLIC_KEY}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-dojo-red px-6 py-3 text-sm font-heading tracking-wider text-white transition-all duration-200 hover:bg-dojo-crimson red-glow-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Connecting…
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.4 21 3 13.6 3 4.5A1 1 0 0 1 4 3.5h3.5a1 1 0 0 1 1 1c0 1.24.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z" />
                    </svg>
                    {callState === 'ended' ? 'Start A New Call' : `Talk To The ${agent.region} Front Desk`}
                  </>
                )}
              </button>
            )}
            <a
              href="#booking"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-3 text-sm font-heading tracking-wider text-gray-300 transition-all duration-200 hover:border-white/30 hover:text-white"
            >
              Book The Human Call
            </a>
          </div>

          {/* Live call surface */}
          <div className="mt-4">
            <div className="flex items-center justify-center gap-3">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200 ${
                  live
                    ? speaking
                      ? 'border-dojo-red/60 bg-dojo-red/20 scale-110'
                      : 'border-dojo-red/40 bg-dojo-red/10'
                    : 'border-white/10 bg-white/5'
                }`}
                aria-hidden="true"
              >
                <svg className="h-4 w-4 text-dojo-red" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z" />
                </svg>
              </span>
              <div className="text-left">
                <div className="text-[11px] font-mono uppercase tracking-widest text-gray-500">
                  <span className={live ? 'text-emerald-400' : busy ? 'text-dojo-gold' : 'text-gray-500'}>
                    ● {statusLabel}
                  </span>
                </div>
                <div className="text-xs text-gray-300">
                  {live
                    ? `${agent.agentName} is listening — say hello.`
                    : `Agent: ${agent.agentName} · ${agent.speaks}`}
                </div>
              </div>
            </div>

            {live && (
              <p className="mt-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-center text-xs italic leading-relaxed text-gray-400">
                {caption || 'Say something like: “Hi, I saw your ad — my daughter wants to try a class.”'}
              </p>
            )}

            {live && (
              <p className="mt-2 text-center text-[10px] leading-relaxed text-gray-600">
                {TYPE_HELP[region]}
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-dojo-red/30 bg-dojo-red/10 px-3 py-2 text-center text-xs leading-relaxed text-dojo-red">
              {error}
            </p>
          )}

          {!VAPI_PUBLIC_KEY && (
            <p className="mt-3 rounded-lg border border-dojo-gold/30 bg-dojo-gold/10 px-3 py-2 text-center text-xs leading-relaxed text-dojo-gold">
              Voice demo is not configured in this build. Set <span className="font-mono">VITE_VAPI_PUBLIC_KEY</span>.
            </p>
          )}

          {/* Manual switch, for testing the other market's agent */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-white/5 pt-3">
            <span className="text-[10px] font-mono uppercase tracking-widest text-gray-600">
              {located ? 'Detected from your IP' : 'IP lookup unavailable — switch manually'}
            </span>
            {(Object.keys(FRONT_DESK_AGENTS) as DemoRegion[]).map((key) => {
              const option = FRONT_DESK_AGENTS[key];
              const active = key === region;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={live || busy}
                  aria-pressed={active}
                  onClick={() => {
                    if (live || busy) return;
                    setRegion(key);
                    setError('');
                    setCaption('');
                    setCallState('idle');
                  }}
                  className={`rounded-full border px-3 py-1 text-[11px] font-mono uppercase tracking-widest transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
                    active
                      ? 'border-dojo-red/40 bg-dojo-red/15 text-dojo-red'
                      : 'border-white/10 bg-white/5 text-gray-400 hover:border-white/25 hover:text-gray-200'
                  }`}
                >
                  {option.short}
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-center text-[10px] leading-relaxed text-gray-600">
            The agent says it is an AI and that the call is recorded, before anything else. A demo call is not
            the diagnosis call — it is the same software that answers your school's phone.
          </p>
        </div>
      </div>
    </div>
  );
}
