export interface AmbientLevels {
  rain: number;
  campfire: number;
  breeze: number;
}

const STORAGE_KEY = 'sm-old-lobby:ambient:v1';

const DEFAULT_AMBIENT_LEVELS: AmbientLevels = {
  rain: 0,
  campfire: 0.18,
  breeze: 0.12,
};

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function loadSavedLevels(): AmbientLevels {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_AMBIENT_LEVELS };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_AMBIENT_LEVELS };
    }
    const parsed = JSON.parse(raw) as Partial<AmbientLevels>;
    return {
      rain:
        typeof parsed.rain === 'number'
          ? clamp01(parsed.rain)
          : DEFAULT_AMBIENT_LEVELS.rain,
      campfire:
        typeof parsed.campfire === 'number'
          ? clamp01(parsed.campfire)
          : DEFAULT_AMBIENT_LEVELS.campfire,
      breeze:
        typeof parsed.breeze === 'number'
          ? clamp01(parsed.breeze)
          : DEFAULT_AMBIENT_LEVELS.breeze,
    };
  } catch {
    return { ...DEFAULT_AMBIENT_LEVELS };
  }
}

function saveLevels(levels: AmbientLevels): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(levels));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Cozy 3-channel Web Audio API ambient mixer (soft rain, crackling campfire,
 * lakeside breeze). Runs entirely client-side with safe no-ops in headless tests.
 */
export class AmbientSoundscape {
  private levels: AmbientLevels;
  private muted = false;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private campfireGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private crackleBuffer: AudioBuffer | null = null;
  private crackleTimer: ReturnType<typeof setTimeout> | null = null;
  private graphReady = false;
  private disposed = false;

  public constructor() {
    this.levels = loadSavedLevels();
  }

  public unlock(): void {
    if (this.disposed) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Autoplay restriction — wait for next user gesture
      });
    }
    this.applyGains();
    this.scheduleNextCrackle();
  }

  public getLevels(): AmbientLevels {
    return { ...this.levels };
  }

  public setLevels(partial: Partial<AmbientLevels>): void {
    if (partial.rain !== undefined) {
      this.levels.rain = clamp01(partial.rain);
    }
    if (partial.campfire !== undefined) {
      this.levels.campfire = clamp01(partial.campfire);
    }
    if (partial.breeze !== undefined) {
      this.levels.breeze = clamp01(partial.breeze);
    }
    saveLevels(this.levels);
    if (this.levels.rain > 0 || this.levels.campfire > 0 || this.levels.breeze > 0) {
      this.ensureGraph();
      this.scheduleNextCrackle();
    }
    this.applyGains();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // Ignore close errors
      });
      this.ctx = null;
      this.masterGain = null;
      this.rainGain = null;
      this.campfireGain = null;
      this.breezeGain = null;
      this.crackleBuffer = null;
      this.graphReady = false;
    }
  }

  private ensureGraph(): AudioContext | null {
    if (this.graphReady && this.ctx) {
      return this.ctx;
    }
    const Ctor = getAudioContextConstructor();
    if (!Ctor) {
      return null;
    }
    try {
      const ctx = this.ctx ?? new Ctor();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : 1, ctx.currentTime);
      master.connect(ctx.destination);
      this.masterGain = master;

      const pinkBuffer = this.createPinkNoiseBuffer(ctx, 3);
      const brownBuffer = this.createBrownNoiseBuffer(ctx, 3);
      this.crackleBuffer = this.createWhiteNoiseBuffer(ctx, 0.08);

      // 1. Rain channel (warm filtered pink noise)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = pinkBuffer;
      rainSrc.loop = true;
      const rainBand = ctx.createBiquadFilter();
      rainBand.type = 'bandpass';
      rainBand.frequency.setValueAtTime(950, ctx.currentTime);
      rainBand.Q.setValueAtTime(0.55, ctx.currentTime);
      const rainLow = ctx.createBiquadFilter();
      rainLow.type = 'lowpass';
      rainLow.frequency.setValueAtTime(2800, ctx.currentTime);
      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(this.levels.rain * 0.22, ctx.currentTime);
      rainSrc.connect(rainBand);
      rainBand.connect(rainLow);
      rainLow.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainGain = rainGain;

      // 2. Campfire warm rumble channel
      const fireSrc = ctx.createBufferSource();
      fireSrc.buffer = brownBuffer;
      fireSrc.loop = true;
      const fireLow = ctx.createBiquadFilter();
      fireLow.type = 'lowpass';
      fireLow.frequency.setValueAtTime(190, ctx.currentTime);
      const fireGain = ctx.createGain();
      fireGain.gain.setValueAtTime(this.levels.campfire * 0.28, ctx.currentTime);
      fireSrc.connect(fireLow);
      fireLow.connect(fireGain);
      fireGain.connect(master);
      fireSrc.start();
      this.campfireGain = fireGain;

      // 3. Lakeside breeze channel (slow LFO-modulated bandpass noise)
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = pinkBuffer;
      breezeSrc.loop = true;
      const breezeBand = ctx.createBiquadFilter();
      breezeBand.type = 'bandpass';
      breezeBand.frequency.setValueAtTime(480, ctx.currentTime);
      breezeBand.Q.setValueAtTime(1.1, ctx.currentTime);
      const breezeLfo = ctx.createOscillator();
      breezeLfo.type = 'sine';
      breezeLfo.frequency.setValueAtTime(0.11, ctx.currentTime);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(140, ctx.currentTime);
      breezeLfo.connect(lfoDepth);
      lfoDepth.connect(breezeBand.frequency);
      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(this.levels.breeze * 0.14, ctx.currentTime);
      breezeSrc.connect(breezeBand);
      breezeBand.connect(breezeGain);
      breezeGain.connect(master);
      breezeSrc.start();
      breezeLfo.start();
      this.breezeGain = breezeGain;

      this.graphReady = true;
      return ctx;
    } catch {
      return null;
    }
  }

  private applyGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.08);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(this.levels.rain * 0.22, now, 1.45);
    }
    if (this.campfireGain) {
      this.campfireGain.gain.setTargetAtTime(this.levels.campfire * 0.28, now, 0.12);
    }
    if (this.breezeGain) {
      this.breezeGain.gain.setTargetAtTime(this.levels.breeze * 0.14, now, 0.15);
    }
  }

  private scheduleNextCrackle(): void {
    if (this.disposed || this.crackleTimer !== null || !this.ctx) {
      return;
    }
    const delayMs = 260 + Math.random() * 680;
    this.crackleTimer = setTimeout(() => {
      this.crackleTimer = null;
      if (this.disposed) return;
      this.playSoftCrackle();
      if (this.levels.campfire > 0.01) {
        this.scheduleNextCrackle();
      }
    }, delayMs);
  }

  private playSoftCrackle(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    const buffer = this.crackleBuffer;
    if (
      !ctx ||
      !master ||
      !buffer ||
      this.muted ||
      this.levels.campfire <= 0.01 ||
      ctx.state !== 'running'
    ) {
      return;
    }
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900 + Math.random() * 2100, now);

    const gain = ctx.createGain();
    const peak = this.levels.campfire * (0.04 + Math.random() * 0.06);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.018 + Math.random() * 0.025);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + 0.05);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.02904;
      b1 = 0.985 * b1 + white * 0.03253;
      b2 = 0.95 * b2 + white * 0.04817;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.65;
    }
    return buffer;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }
}
