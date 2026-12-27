import type { SkillId, WorldInteractableKind } from '../types/contracts';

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

/**
 * 100% Procedural Web Audio API sound synthesizer recreating classic
 * classic early-2000s medieval MMORPG skilling sound effects, level-up fanfares,
 * Cindermaw dragon roar, and UI clicks — zero external or copyrighted audio files.
 */
export class OSRSSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.65;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay policy rejection until next user gesture
      });
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playSkillTick(
    skill: SkillId,
    obtained = false,
    nodeKind?: WorldInteractableKind,
  ): void {
    switch (skill) {
      case 'woodcutting':
        this.playWoodcuttingChop();
        if (obtained) {
          this.playLogObtained();
        }
        break;
      case 'mining':
        if (nodeKind === 'runite_rock' || nodeKind === 'rich_mineral_rock') {
          this.playCrystalMiningChime(obtained);
        } else {
          this.playMiningStrike();
          if (obtained) {
            this.playOreObtained();
          }
        }
        break;
      case 'fishing':
        this.playFishingSplash();
        if (obtained) {
          this.playFishCaught();
        }
        break;
      case 'firemaking':
        if (obtained) {
          this.playFireLit();
        } else {
          this.playFiremakingStrike();
        }
        break;
      case 'cooking':
        this.playCookingSizzle();
        break;
    }
  }

  /** Punchy wooden axe chop ("chop!") */
  public playWoodcuttingChop(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;

    // Low wooden thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.085);
    oscGain.gain.setValueAtTime(0.5, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(now);
    osc.stop(now + 0.1);

    // Crisp wood-chip transient
    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.055,
      filterType: 'bandpass',
      frequency: 1150,
      q: 2.2,
      gain: 0.42,
    });
  }

  /** Crisp hollow wood pop when a Yew log enters inventory */
  public playLogObtained(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime + 0.06;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.07);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Sharp metallic pickaxe strike ("tink!") on Runite rock */
  public playMiningStrike(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const freqs = [2350, 3780, 5120];

    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.94, now + 0.14);
      const peak = 0.24 / (i + 1);
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Rock impact grit
    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.04,
      filterType: 'highpass',
      frequency: 1900,
      q: 1.5,
      gain: 0.3,
    });
  }

  /** Bright crystalline Runite ore chime */
  public playOreObtained(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime + 0.05;
    const notes = [880, 1318.5];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Glassy crystalline harmonic shimmer when mining Runite or Rich Minerals */
  public playCrystalMiningChime(obtained = false): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const notes = obtained ? [1174.66, 1567.98, 2093.0] : [1396.91, 1864.66];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, start + 0.19);
      gain.gain.setValueAtTime(0.16 / (idx * 0.35 + 1), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  /** Bright metallic coin jingle arpeggio on Gideon shop trades */
  public playCoinJingle(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const notes = [2400, 3200, 4100];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.17, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  /** Water splash + bubble ripple */
  public playFishingSplash(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;

    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.16,
      filterType: 'bandpass',
      frequency: 850,
      q: 1.1,
      gain: 0.3,
      endFrequency: 420,
    });

    // Bubble bloop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now + 0.03);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.11);
    gain.gain.setValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now + 0.03);
    osc.stop(now + 0.14);
  }

  /** Bubbly catch confirmation */
  public playFishCaught(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime + 0.07;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Flint-and-tinderbox spark click */
  public playFiremakingStrike(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.035,
      filterType: 'highpass',
      frequency: 3400,
      q: 2.0,
      gain: 0.35,
    });
    this.playNoiseBurst(ctx, master, {
      startTime: now + 0.075,
      duration: 0.04,
      filterType: 'bandpass',
      frequency: 2800,
      q: 2.5,
      gain: 0.3,
    });
  }

  /** Warm campfire ignition whoosh + ember crackles */
  public playFireLit(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.38,
      filterType: 'lowpass',
      frequency: 920,
      endFrequency: 240,
      q: 1.0,
      gain: 0.42,
    });

    // Subtle ember crackles
    for (let i = 0; i < 3; i++) {
      this.playNoiseBurst(ctx, master, {
        startTime: now + 0.12 + i * 0.09,
        duration: 0.02,
        filterType: 'highpass',
        frequency: 2600 + i * 400,
        q: 1.8,
        gain: 0.16,
      });
    }
  }

  /** Fish sizzling over campfire or cooking range */
  public playCookingSizzle(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, master, {
      startTime: now,
      duration: 0.28,
      filterType: 'bandpass',
      frequency: 4200,
      endFrequency: 2900,
      q: 0.9,
      gain: 0.28,
    });
  }

  /**
   * Epic layered Level-Up celebration fanfare (~2.0s):
   * warm brass horn phrase + harp chord bloom + timpani kettle-drum hit +
   * crystalline StarCraft-inspired shimmer chimes with soft delay echoes.
   */
  public playLevelUp(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;

    // 1. Warm Brass & Horn Lead (D Major triumphant arpeggio + resolution)
    const hornPhrase = [
      { freq: 587.33, time: 0.0, dur: 0.14, peak: 0.16 }, // D5
      { freq: 739.99, time: 0.13, dur: 0.14, peak: 0.17 }, // F#5
      { freq: 880.0, time: 0.26, dur: 0.15, peak: 0.19 }, // A5
      { freq: 1174.66, time: 0.42, dur: 0.56, peak: 0.21 }, // D6 (climax)
      { freq: 1108.73, time: 0.96, dur: 0.18, peak: 0.17 }, // C#6
      { freq: 1174.66, time: 1.14, dur: 0.82, peak: 0.2 }, // D6 (warm hold)
    ];

    for (const note of hornPhrase) {
      const start = now + note.time;
      // Dual slightly-detuned voices for lush warm brass body
      for (const [type, detuneCents, gainScale] of [
        ['triangle', -4, 0.72],
        ['sawtooth', 5, 0.34],
      ] as const) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(note.freq, start);
        osc.detune.setValueAtTime(detuneCents, start);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2600, start);
        filter.frequency.exponentialRampToValueAtTime(980, start + note.dur);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(note.peak * gainScale, start + 0.03);
        gain.gain.setValueAtTime(
          note.peak * gainScale * 0.82,
          start + Math.min(0.09, note.dur * 0.4),
        );
        gain.gain.exponentialRampToValueAtTime(0.0008, start + note.dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + note.dur + 0.05);
      }
    }

    // 2. Supporting Warm Chord Pad & Harp Sweep (Dmaj9 bloom)
    const harpChord = [293.66, 440.0, 739.99, 880.0, 1318.51];
    harpChord.forEach((freq, idx) => {
      const start = now + 0.4 + idx * 0.035;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(idx < 2 ? 0.13 : 0.085, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.55);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 1.6);
    });

    // 3. Triumphant Timpani Kettle-Drum Punches
    for (const hit of [
      { startFreq: 146.83, endFreq: 110.0, time: 0.0, gain: 0.24 },
      { startFreq: 196.0, endFreq: 146.83, time: 0.42, gain: 0.32 },
    ]) {
      const t = now + hit.time;
      const drum = ctx.createOscillator();
      const drumGain = ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(hit.startFreq, t);
      drum.frequency.exponentialRampToValueAtTime(hit.endFreq, t + 0.24);
      drumGain.gain.setValueAtTime(0.001, t);
      drumGain.gain.linearRampToValueAtTime(hit.gain, t + 0.012);
      drumGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      drum.connect(drumGain);
      drumGain.connect(master);
      drum.start(t);
      drum.stop(t + 0.48);

      this.playNoiseBurst(ctx, master, {
        startTime: t,
        duration: 0.06,
        filterType: 'lowpass',
        frequency: 650,
        q: 1.2,
        gain: 0.16,
      });
    }

    // 4. Crystalline StarCraft-inspired Shimmer Chimes with warm echo tail
    const chimes = [1174.66, 1760.0, 2349.32, 2959.96];
    chimes.forEach((freq, idx) => {
      const baseTime = now + 0.52 + idx * 0.095;
      for (let tap = 0; tap < 2; tap++) {
        const start = baseTime + tap * 0.22;
        const peak = tap === 0 ? 0.085 : 0.036;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0008, start);
        gain.gain.linearRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0006, start + 0.72);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + 0.76);
      }
    });
  }

  /** Deep resonant dragon roar + fire breath whoosh for Cindermaw */
  public playCindermawRoar(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const baseFreqs = [108, 113.5, 54];

    for (const startFreq of baseFreqs) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.52, now + 0.78);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.78);
      filter.Q.setValueAtTime(2.4, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.85);
    }

    // Dragonfire breath whoosh
    this.playNoiseBurst(ctx, master, {
      startTime: now + 0.08,
      duration: 0.65,
      filterType: 'bandpass',
      frequency: 620,
      endFrequency: 190,
      q: 1.2,
      gain: 0.34,
    });
  }

  /** Crisp OSRS stone interface button click */
  public playUiClick(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.035);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /** Metallic armor / gear equip clink */
  public playEquip(): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const partials = [920, 1480];
    partials.forEach((freq, idx) => {
      const start = now + idx * 0.03;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, start + 0.07);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // ignore close error
      });
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      return this.ctx;
    }
    const Ctor = getAudioContextConstructor();
    if (!Ctor) {
      return null;
    }
    try {
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.syncMasterGain();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    destination: AudioNode,
    opts: {
      startTime: number;
      duration: number;
      filterType: BiquadFilterType;
      frequency: number;
      endFrequency?: number;
      q: number;
      gain: number;
    },
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.frequency, opts.startTime);
    if (opts.endFrequency !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.endFrequency),
        opts.startTime + opts.duration,
      );
    }
    filter.Q.setValueAtTime(opts.q, opts.startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.gain, opts.startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, opts.startTime + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    src.start(opts.startTime);
    src.stop(opts.startTime + opts.duration + 0.02);
  }
}
