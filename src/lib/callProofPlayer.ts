// The engine behind the call-proof hero: plays question -> answer clips from real calls in a shuffled loop and
// reports what the waveform and the cards need. No React in here; the component polls it from requestAnimationFrame.
//
// Sound: browsers only allow audible autoplay for visitors who have engaged with the site before, so start() tries
// with sound first, then plays muted (the cards and waves still run), then, if even muted playback is refused
// (e.g. iOS Low Power Mode), runs on a silent clock. enableSound() must be called from a click/tap.
//
// Waves: with sound on, the live Web Audio analyser (the media is served with CORS for this). Without sound the
// analyser hears nothing, so the per-frame band energies the server measured for each clip (`peaks`) are used,
// read at the clip's current time: the same shape, in sync, sound or not. The analyser hears the voices only.
//
// Music: one track (the published file is already cut to the part that loops), under everything while sound is on,
// lowered under each statement and brought back up between them, like a montage.

export type Role = 'question' | 'answer';

export interface School {
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  country?: 'US' | 'UK' | string;
}

export interface Clip {
  src: string;
  duration: number;
  /** The caption, word for word as approved in the review dashboard. */
  text: string;
  /** Each caption word with its start and end on this clip (seconds, already at 1.4×, offset applied). */
  captions: [number, number, string][];
  peaks: string;
}

/** When the call was made, in the school's own time zone (worked out on the server from the sheet / recording). */
export interface CalledAt {
  at: string;
  tz: string;
  source: 'sheet' | 'recording';
  weekday: string;
  part: string;
  time: string;
  zone: string;
  date: string;
}

export interface Pair {
  id: string;
  theme: string;
  school: School | null;
  called: CalledAt | null;
  question: Clip;
  answer: Clip;
}

export interface Manifest {
  version: number;
  generated: string;
  speed: number;
  seller: { name: string; company: string };
  fps: number;
  bands: number;
  music: { src: string; volume?: number; duration?: number; title?: string } | null;
  stats: { conversations: number; pairs: number; countries?: string[] };
  pairs: Pair[];
}

export interface Segment {
  pairIndex: number;
  role: Role;
  clip: Clip;
  url: string;
  peaks: Uint8Array;
}

// Montage pacing: the answer comes right on the question's heels; a short breath of music before the next call.
const GAP_AFTER: Record<Role, number> = { question: 0.22, answer: 0.6 };
const MUSIC_VOLUME = 0.26;
const MUSIC_UNDER_VOICE = 0.4;
const LOW_HZ = 90;
const HIGH_HZ = 3800;

function shuffle<T>(items: T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function decodePeaks(b64: string): Uint8Array {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array(0);
  }
}

type AudioContextCtor = typeof AudioContext;

export class CallProofPlayer {
  readonly manifest: Manifest;
  readonly pairs: Pair[];
  readonly segments: Segment[];
  sound = false;
  paused = true;
  inGap = false;
  index = 0;
  /** Clips started so far: a new value means a new clip is on (the hero changes color on it). */
  plays = 0;

  private readonly onChange: () => void;
  private readonly els: HTMLAudioElement[];
  private active = 0;
  private mode: 'audio' | 'virtual' = 'audio';
  private virtualStart = 0;
  private virtualOffset = 0;
  private gapTimer: number | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freq: Uint8Array<ArrayBuffer> | null = null;
  private readonly connected = new WeakSet<HTMLMediaElement>();
  private music: HTMLAudioElement | null = null;
  private musicGain: GainNode | null = null;
  private speaking = false;
  private destroyed = false;
  private begun = false;
  private clock = { el: null as HTMLAudioElement | null, media: -1, at: 0 };

  constructor(manifest: Manifest, base: string, onChange: () => void) {
    this.manifest = manifest;
    this.onChange = onChange;
    this.pairs = shuffle(manifest.pairs);
    this.segments = this.pairs.flatMap((pair, pairIndex) =>
      (['question', 'answer'] as Role[]).map((role) => ({
        pairIndex,
        role,
        clip: pair[role],
        url: `${base}/${pair[role].src}`,
        peaks: decodePeaks(pair[role].peaks),
      })),
    );
    this.els = [0, 1].map(() => {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.muted = true;
      el.addEventListener('ended', () => {
        if (el === this.els[this.active] && !this.inGap) this.advance();
      });
      el.addEventListener('error', () => {
        if (el === this.els[this.active] && !this.inGap && !this.paused) this.advance();
      });
      return el;
    });
    if (manifest.music?.src) {
      this.music = new Audio();
      this.music.crossOrigin = 'anonymous';
      this.music.loop = true;
      this.music.preload = 'none';
      this.music.setAttribute('playsinline', '');
      this.music.src = `${base}/${manifest.music.src}`;
    }
  }

  get current(): Segment | null {
    return this.segments[this.index] ?? null;
  }

  get currentPair(): Pair | null {
    const seg = this.current;
    return seg ? this.pairs[seg.pairIndex] : null;
  }

  get started(): boolean {
    return this.begun;
  }

  /** 0..1 through the current clip. */
  progress(): number {
    const seg = this.current;
    if (!seg || !seg.clip.duration) return 0;
    return Math.min(1, Math.max(0, this.time() / seg.clip.duration));
  }

  /**
   * Seconds into the current clip as the visitor hears it, for the captions. Media time only moves in steps in some
   * browsers, so between steps it is carried forward on the page clock; and audio routed through Web Audio reaches
   * the speakers a little after it is decoded, so that output latency is taken off.
   */
  captionTime(): number {
    const seg = this.current;
    if (!seg) return 0;
    if (this.inGap || this.mode !== 'audio') return this.time();
    const el = this.els[this.active];
    const media = el.currentTime || 0;
    const now = performance.now();
    let t = media;
    if (this.clock.el !== el || media !== this.clock.media || el.paused) {
      this.clock = { el, media, at: now };
    } else {
      t = media + Math.min(0.35, ((now - this.clock.at) / 1000) * (el.playbackRate || 1));
    }
    if (this.sound && this.ctx && this.ctx.state === 'running' && this.connected.has(el)) {
      const ctx = this.ctx as AudioContext & { outputLatency?: number };
      t -= (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
    }
    return Math.max(0, Math.min(seg.clip.duration, t));
  }

  /** Seconds into the current clip. */
  time(): number {
    const seg = this.current;
    if (!seg) return 0;
    if (this.inGap) return seg.clip.duration;
    if (this.mode === 'audio') return this.els[this.active].currentTime || 0;
    return this.paused ? this.virtualOffset : this.virtualOffset + (performance.now() - this.virtualStart) / 1000;
  }

  async start(): Promise<void> {
    if (!this.segments.length || this.destroyed || this.begun) return;
    this.begun = true;
    this.paused = false;
    this.load(this.active, this.index);
    this.load(1 - this.active, this.index + 1);
    const el = this.els[this.active];
    el.muted = false;
    try {
      await el.play();
      this.sound = true;
      this.mode = 'audio';
      this.attachGraph(false);
      this.speaking = true;
      this.playMusic(false);
    } catch {
      el.muted = true;
      this.sound = false;
      try {
        await el.play();
        this.mode = 'audio';
      } catch {
        this.goVirtual(0);
      }
    }
    this.emit();
  }

  /** Call from a click or tap: turns sound on, and moves a silent clock onto real audio at the same place. */
  enableSound(): void {
    this.sound = true;
    this.attachGraph(true);
    for (const el of this.els) el.muted = false;
    if (this.mode === 'virtual') {
      const at = this.time();
      this.mode = 'audio';
      if (!this.inGap && !this.paused) {
        const el = this.els[this.active];
        try {
          el.currentTime = at;
        } catch {
          /* not seekable yet: it starts from the top */
        }
        el.play().catch(() => this.goVirtual(at));
      }
    }
    if (this.paused) this.resume();
    this.playMusic(true);
    this.emit();
  }

  mute(): void {
    this.sound = false;
    for (const el of this.els) el.muted = true;
    this.music?.pause();
    this.emit();
  }

  pause(): void {
    if (this.paused) return;
    if (this.mode === 'virtual') this.virtualOffset = this.time();
    this.paused = true;
    if (this.gapTimer !== null) {
      window.clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }
    this.els[this.active].pause();
    this.music?.pause();
    this.emit();
  }

  resume(): void {
    if (!this.paused || this.destroyed) return;
    this.paused = false;
    if (this.inGap) {
      this.inGap = false;
      this.step();
    } else if (this.mode === 'virtual') {
      this.virtualStart = performance.now();
    } else {
      this.els[this.active].play().catch(() => this.goVirtual(this.els[this.active].currentTime || 0));
    }
    if (this.sound) this.playMusic(false);
    this.emit();
  }

  /** Skip to the next pair's question. */
  next(): void {
    if (this.gapTimer !== null) window.clearTimeout(this.gapTimer);
    this.gapTimer = null;
    this.els[this.active].pause();
    this.inGap = false;
    const target = (this.index + (this.current?.role === 'question' ? 2 : 1)) % this.segments.length;
    this.index = (target - 1 + this.segments.length) % this.segments.length;
    this.step();
  }

  /** Call once per animation frame: drives the silent clock. */
  tick(): void {
    if (this.mode === 'virtual' && !this.paused && !this.inGap) {
      const seg = this.current;
      if (seg && this.time() >= seg.clip.duration) this.advance();
    }
  }

  /** Bar levels 0..1, low frequencies first, into `out`. All zeros between clips and while paused. */
  levels(out: Float32Array): void {
    out.fill(0);
    const seg = this.current;
    if (!seg || this.inGap || this.paused) return;
    const n = out.length;
    const live = this.sound && this.mode === 'audio' && this.analyser && this.freq && this.ctx?.state === 'running';
    if (live && this.analyser && this.freq && this.ctx) {
      this.analyser.getByteFrequencyData(this.freq);
      const binHz = this.ctx.sampleRate / 2 / this.freq.length;
      for (let b = 0; b < n; b++) {
        const lo = LOW_HZ * Math.pow(HIGH_HZ / LOW_HZ, b / n);
        const hi = LOW_HZ * Math.pow(HIGH_HZ / LOW_HZ, (b + 1) / n);
        const i0 = Math.max(0, Math.floor(lo / binHz));
        const i1 = Math.max(i0 + 1, Math.ceil(hi / binHz));
        let sum = 0;
        for (let i = i0; i < i1 && i < this.freq.length; i++) sum += this.freq[i];
        out[b] = Math.min(1, Math.max(0, (sum / (i1 - i0) / 255 - 0.18) / 0.72));
      }
      return;
    }
    const { fps, bands } = this.manifest;
    const frames = Math.floor(seg.peaks.length / bands);
    if (!frames) return;
    const pos = this.time() * fps;
    const f0 = Math.min(frames - 1, Math.max(0, Math.floor(pos)));
    const f1 = Math.min(frames - 1, f0 + 1);
    const ft = pos - Math.floor(pos);
    for (let b = 0; b < n; b++) {
      const x = (b / Math.max(1, n - 1)) * (bands - 1);
      const k0 = Math.floor(x);
      const k1 = Math.min(bands - 1, k0 + 1);
      const kt = x - k0;
      const at = (f: number) => seg.peaks[f * bands + k0] * (1 - kt) + seg.peaks[f * bands + k1] * kt;
      out[b] = (at(f0) * (1 - ft) + at(f1) * ft) / 255;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.paused = true;
    if (this.gapTimer !== null) window.clearTimeout(this.gapTimer);
    for (const el of this.els) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    this.music?.pause();
    void this.ctx?.close().catch(() => undefined);
  }

  // --- internals -------------------------------------------------------------------------------------------

  private emit(): void {
    if (!this.destroyed) this.onChange();
  }

  private load(slot: number, segmentIndex: number): void {
    const seg = this.segments[segmentIndex % this.segments.length];
    const el = this.els[slot];
    if (!seg || el.dataset.url === seg.url) return;
    el.dataset.url = seg.url;
    el.src = seg.url;
  }

  private goVirtual(offset: number): void {
    this.mode = 'virtual';
    this.virtualOffset = offset;
    this.virtualStart = performance.now();
    this.emit();
  }

  private advance(): void {
    const seg = this.current;
    if (!seg || this.inGap) return;
    this.inGap = true;
    this.duck(false);
    this.emit();
    this.gapTimer = window.setTimeout(() => {
      this.gapTimer = null;
      this.inGap = false;
      this.step();
    }, GAP_AFTER[seg.role] * 1000);
  }

  /** Move to the segment after `index` and play it. */
  private step(): void {
    if (this.destroyed) return;
    this.index = (this.index + 1) % this.segments.length;
    this.plays += 1;
    this.active = 1 - this.active;
    this.load(this.active, this.index);
    this.load(1 - this.active, this.index + 1);
    const el = this.els[this.active];
    try {
      el.currentTime = 0;
    } catch {
      /* not loaded yet */
    }
    if (this.paused) {
      this.emit();
      return;
    }
    if (this.mode === 'virtual') {
      this.goVirtual(0);
      return;
    }
    el.muted = !this.sound;
    this.duck(true);
    el.play().catch(() => this.goVirtual(0));
    this.emit();
  }

  private attachGraph(inGesture: boolean): void {
    const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!this.ctx) this.ctx = new Ctor();
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
      // Routing media into a context that is not allowed to run would silence it: outside a tap, only when running.
      if (!inGesture && this.ctx.state !== 'running') return;
      if (!this.analyser) {
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.55;
        this.analyser.connect(this.ctx.destination);
        this.freq = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      }
      for (const el of this.els) {
        if (!this.connected.has(el)) {
          this.ctx.createMediaElementSource(el).connect(this.analyser);
          this.connected.add(el);
        }
      }
    } catch {
      // No analyser (old browser, or the media was not served with CORS): the measured peaks draw the waves.
      this.analyser = null;
    }
  }

  private musicLevel(): number {
    const base = this.manifest.music?.volume ?? MUSIC_VOLUME;
    return this.speaking ? base * MUSIC_UNDER_VOICE : base;
  }

  /** Music down under a statement, back up between them. */
  private duck(speaking: boolean): void {
    this.speaking = speaking;
    const level = this.musicLevel();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(level, this.ctx.currentTime, speaking ? 0.05 : 0.22);
    } else if (this.music) {
      this.music.volume = level;
    }
  }

  private playMusic(inGesture: boolean): void {
    const music = this.music;
    if (!music || !this.sound || this.paused) return;
    // Through Web Audio when it can run (a gain node ramps smoothly, and iOS ignores element volume); a context
    // that is not running would silence the element, so outside a tap only a running one is used.
    const ctx = this.ctx;
    if (ctx && !this.musicGain && (inGesture || ctx.state === 'running')) {
      try {
        const gain = ctx.createGain();
        gain.gain.value = this.musicLevel();
        ctx.createMediaElementSource(music).connect(gain).connect(ctx.destination);
        this.musicGain = gain;
      } catch {
        this.musicGain = null;
      }
    }
    if (!this.musicGain) music.volume = this.musicLevel();
    music.play().catch(() => undefined);
  }
}
