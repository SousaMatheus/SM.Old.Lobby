export type RadioStyle = 'medieval' | 'lofi' | 'shanty' | 'ambient' | 'dramatic';

export interface RadioTrack {
  id: string;
  title: string;
  subtitle: string;
  bpm: number;
  durationSec: number;
  keyRootMidi: number;
  scale: number[];
  /** Scale degree indices (-1 = rest) for 16-step melody loop */
  melodyPattern: number[];
  /** Scale degree indices (-1 = rest) for 16-step bass loop */
  bassPattern: number[];
  /** Scale degree triads cycled every 4 steps */
  chordProgression: number[][];
  style: RadioStyle;
}

export interface ClockSyncedRadioPosition {
  trackIndex: number;
  track: RadioTrack;
  trackElapsedSec: number;
  stepIndex: number;
  totalSteps: number;
  stepDurationMs: number;
  progressRatio: number;
  nextStepDelayMs: number;
}

export interface RadioState {
  playing: boolean;
  muted: boolean;
  volume: number;
  autoClockSync: boolean;
  trackIndex: number;
  track: RadioTrack;
  trackElapsedSec: number;
  progressRatio: number;
}

/**
 * 100% original procedural OSRS Medieval Synth + Lofi playlist.
 * Zero copyrighted melodies or external audio files.
 */
export const OSRS_RADIO_PLAYLIST: readonly RadioTrack[] = [
  {
    id: 'oakbridge_courtyard',
    title: 'Oakbridge Courtyard (Medieval Synth)',
    subtitle: 'Harpsichord & Castle Flute • 96 BPM',
    bpm: 96,
    durationSec: 64,
    keyRootMidi: 62, // D4 Dorian/Major medieval
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: [0, 2, 4, 2, 5, 4, 2, -1, 4, 5, 7, 5, 4, 2, 1, 0],
    bassPattern: [0, -1, 0, -1, 3, -1, 3, -1, 4, -1, 4, -1, 0, -1, 4, -1],
    chordProgression: [
      [0, 2, 4],
      [3, 5, 7],
      [4, 6, 8],
      [0, 2, 4],
    ],
    style: 'medieval',
  },
  {
    id: 'autumn_willowglen',
    title: 'Autumn in Willowglen (Medieval Lofi)',
    subtitle: 'Warm Rhodes & Willow Chimes • 80 BPM',
    bpm: 80,
    durationSec: 64,
    keyRootMidi: 57, // A3 minor lofi
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    melodyPattern: [0, -1, 2, 4, 3, -1, 2, 0, 5, -1, 4, 2, 3, 2, 0, -1],
    bassPattern: [0, -1, -1, 0, 3, -1, -1, 3, 5, -1, -1, 4, 0, -1, 4, -1],
    chordProgression: [
      [0, 2, 4, 6],
      [3, 5, 7, 9],
      [5, 7, 9, 11],
      [4, 6, 8, 10],
    ],
    style: 'lofi',
  },
  {
    id: 'river_oak_shanty',
    title: 'River Oak Shanty',
    subtitle: 'Harbor Lute & Fishing Whistle • 112 BPM',
    bpm: 112,
    durationSec: 64,
    keyRootMidi: 60, // C4 major
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: [0, 2, 4, 4, 5, 4, 2, 0, 2, 4, 5, 7, 5, 4, 2, -1],
    bassPattern: [0, -1, 4, -1, 3, -1, 0, -1, 4, -1, 2, -1, 4, -1, 0, -1],
    chordProgression: [
      [0, 2, 4],
      [3, 5, 7],
      [4, 6, 8],
      [0, 2, 4],
    ],
    style: 'shanty',
  },
  {
    id: 'yew_grove_chill',
    title: 'Yew Grove Chill',
    subtitle: 'Forest Harp & Lofi Pads • 76 BPM',
    bpm: 76,
    durationSec: 64,
    keyRootMidi: 64, // E4 pentatonic/lydian
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    melodyPattern: [0, 1, 2, -1, 4, 3, 2, -1, 5, 4, 2, 1, 2, -1, 0, -1],
    bassPattern: [0, -1, -1, -1, 2, -1, -1, -1, 3, -1, -1, -1, 0, -1, -1, -1],
    chordProgression: [
      [0, 2, 3],
      [1, 3, 4],
      [2, 4, 5],
      [0, 2, 3],
    ],
    style: 'ambient',
  },
  {
    id: 'embercrags_shadow',
    title: "Embercrag's Shadow",
    subtitle: 'Dragon Lair Harp & Brass • 92 BPM',
    bpm: 92,
    durationSec: 64,
    keyRootMidi: 55, // G3 harmonic minor
    scale: [0, 2, 3, 5, 7, 8, 11, 12],
    melodyPattern: [0, 2, 3, 4, 5, 4, 3, -1, 6, 5, 4, 3, 2, 3, 0, -1],
    bassPattern: [0, -1, 0, -1, 4, -1, 4, -1, 5, -1, 4, -1, 0, -1, 6, -1],
    chordProgression: [
      [0, 2, 4],
      [3, 5, 7],
      [4, 6, 8],
      [0, 2, 4],
    ],
    style: 'dramatic',
  },
];

/**
 * Pure deterministic clock-synced position calculator.
 * Given the same `nowMs` (wall-clock epoch ms) and playlist, every browser tab
 * and player computes the EXACT same track, elapsed second, and musical step.
 */
export function computeClockSyncedPosition(
  nowMs: number,
  playlist: readonly RadioTrack[] = OSRS_RADIO_PLAYLIST,
  manualTrackIndex: number | null = null,
): ClockSyncedRadioPosition {
  const safeNowMs = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
  const totalPlaylistDurationSec = playlist.reduce((acc, t) => acc + t.durationSec, 0);

  let trackIndex = 0;
  let trackElapsedSec = 0;

  if (
    manualTrackIndex !== null &&
    manualTrackIndex >= 0 &&
    manualTrackIndex < playlist.length
  ) {
    trackIndex = manualTrackIndex;
    const track = playlist[trackIndex];
    trackElapsedSec = (safeNowMs / 1000) % track.durationSec;
  } else {
    let cursor = (safeNowMs / 1000) % totalPlaylistDurationSec;
    for (let i = 0; i < playlist.length; i++) {
      if (cursor < playlist[i].durationSec) {
        trackIndex = i;
        trackElapsedSec = cursor;
        break;
      }
      cursor -= playlist[i].durationSec;
    }
  }

  const track = playlist[trackIndex];
  // 8th-note steps (2 steps per beat)
  const stepDurationMs = (60 / track.bpm / 2) * 1000;
  const totalSteps = Math.max(
    1,
    Math.floor((track.durationSec * 1000) / stepDurationMs),
  );
  const rawStep = Math.floor((trackElapsedSec * 1000) / stepDurationMs);
  const stepIndex = rawStep % totalSteps;
  const stepRemainderMs = (trackElapsedSec * 1000) % stepDurationMs;
  const nextStepDelayMs = Math.max(15, stepDurationMs - stepRemainderMs);
  const progressRatio = Math.max(0, Math.min(1, trackElapsedSec / track.durationSec));

  return {
    trackIndex,
    track,
    trackElapsedSec,
    stepIndex,
    totalSteps,
    stepDurationMs,
    progressRatio,
    nextStepDelayMs,
  };
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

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
 * Clock-Synced OSRS Medieval Synth + Lofi Radio Engine.
 * Uses `Date.now()` (with optional server clock offset) so every player in the lobby
 * hears the same track and beat at the exact same moment.
 */
export class ClockSyncedOSRSRadio {
  private readonly playlist: readonly RadioTrack[];
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private playing = false;
  private muted = false;
  private volume = 0.35;
  private manualTrackIndex: number | null = null;
  private clockOffsetMs = 0;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPlayedStepKey = '';
  private listeners = new Set<(state: RadioState) => void>();

  public constructor(playlist: readonly RadioTrack[] = OSRS_RADIO_PLAYLIST) {
    this.playlist = playlist;
  }

  public getPlaylist(): readonly RadioTrack[] {
    return this.playlist;
  }

  /** Optional server-to-client clock offset so multiplayer lobbies stay millisecond-aligned */
  public setClockOffsetMs(offsetMs: number): void {
    if (Number.isFinite(offsetMs)) {
      this.clockOffsetMs = offsetMs;
    }
  }

  public getSynchronizedNowMs(): number {
    return Date.now() + this.clockOffsetMs;
  }

  public getPosition(nowMs = this.getSynchronizedNowMs()): ClockSyncedRadioPosition {
    return computeClockSyncedPosition(nowMs, this.playlist, this.manualTrackIndex);
  }

  public getState(): RadioState {
    const pos = this.getPosition();
    return {
      playing: this.playing,
      muted: this.muted,
      volume: this.volume,
      autoClockSync: this.manualTrackIndex === null,
      trackIndex: pos.trackIndex,
      track: pos.track,
      trackElapsedSec: pos.trackElapsedSec,
      progressRatio: pos.progressRatio,
    };
  }

  public subscribe(listener: (state: RadioState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(): void {
    if (this.playing) return;
    this.playing = true;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Autoplay policy will unlock on next gesture
      });
    }
    this.lastPlayedStepKey = '';
    this.scheduleNextTick();
    this.emit();
  }

  public stop(): void {
    if (!this.playing) return;
    this.playing = false;
    if (this.stepTimer !== null) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
    this.emit();
  }

  public togglePlay(): boolean {
    if (this.playing) {
      this.stop();
    } else {
      this.start();
    }
    return this.playing;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
    this.emit();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
    this.emit();
  }

  public getVolume(): number {
    return this.volume;
  }

  /** Pass `null` to return to automatic global clock-synced playlist rotation */
  public selectTrack(index: number | null): void {
    if (index === null) {
      this.manualTrackIndex = null;
    } else {
      const normalized =
        ((index % this.playlist.length) + this.playlist.length) % this.playlist.length;
      this.manualTrackIndex = normalized;
    }
    this.lastPlayedStepKey = '';
    if (this.playing) {
      if (this.stepTimer !== null) {
        clearTimeout(this.stepTimer);
      }
      this.scheduleNextTick();
    }
    this.emit();
  }

  public nextTrack(): void {
    const current = this.getPosition().trackIndex;
    this.selectTrack((current + 1) % this.playlist.length);
  }

  public prevTrack(): void {
    const current = this.getPosition().trackIndex;
    this.selectTrack((current - 1 + this.playlist.length) % this.playlist.length);
  }

  public dispose(): void {
    this.stop();
    this.listeners.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // ignore close errors
      });
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private scheduleNextTick(): void {
    if (!this.playing) return;

    const pos = this.getPosition();
    const stepKey = `${pos.track.id}:${pos.stepIndex}`;

    if (stepKey !== this.lastPlayedStepKey) {
      this.lastPlayedStepKey = stepKey;
      this.renderStep(pos);
      this.emit();
    }

    this.stepTimer = setTimeout(() => {
      this.scheduleNextTick();
    }, pos.nextStepDelayMs);
  }

  private renderStep(pos: ClockSyncedRadioPosition): void {
    const ctx = this.ensureContext();
    const master = this.masterGain;
    if (!ctx || !master || this.muted || this.volume <= 0) return;

    const now = ctx.currentTime;
    const { track, stepIndex, stepDurationMs } = pos;
    const stepSec = stepDurationMs / 1000;
    const patIdx = stepIndex % 16;

    // 1. Melody voice
    const melodyDeg = track.melodyPattern[patIdx];
    if (melodyDeg >= 0) {
      const midi = this.degreeToMidi(track, melodyDeg, 12);
      this.playMelodyVoice(
        ctx,
        master,
        midiToFreq(midi),
        now,
        stepSec * 0.92,
        track.style,
      );
    }

    // 2. Bass voice
    const bassDeg = track.bassPattern[patIdx];
    if (bassDeg >= 0) {
      const midi = this.degreeToMidi(track, bassDeg, -12);
      this.playBassVoice(
        ctx,
        master,
        midiToFreq(midi),
        now,
        stepSec * 1.4,
        track.style,
      );
    }

    // 3. Chord pad every 4 steps
    if (patIdx % 4 === 0) {
      const chordIdx = Math.floor(patIdx / 4) % track.chordProgression.length;
      const chord = track.chordProgression[chordIdx];
      for (const deg of chord) {
        const midi = this.degreeToMidi(track, deg, 0);
        this.playPadVoice(
          ctx,
          master,
          midiToFreq(midi),
          now,
          stepSec * 3.8,
          track.style,
        );
      }
    }

    // 4. Soft lofi/shanty beat pulse on beats 0, 4, 8, 12
    if ((track.style === 'lofi' || track.style === 'shanty') && patIdx % 4 === 0) {
      this.playSoftPulse(ctx, master, now, patIdx % 8 === 0);
    }
  }

  private degreeToMidi(
    track: RadioTrack,
    degree: number,
    octaveShiftSemitones: number,
  ): number {
    const scaleLen = track.scale.length;
    const octave = Math.floor(degree / scaleLen);
    const idx = ((degree % scaleLen) + scaleLen) % scaleLen;
    return track.keyRootMidi + track.scale[idx] + octave * 12 + octaveShiftSemitones;
  }

  private playMelodyVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    style: RadioStyle,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = style === 'medieval' || style === 'dramatic' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(style === 'lofi' ? 1150 : 2100, start);
    filter.frequency.exponentialRampToValueAtTime(600, start + dur);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private playBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    style: RadioStyle,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = style === 'lofi' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  private playPadVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    style: RadioStyle,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = style === 'ambient' || style === 'lofi' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.055, start + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  private playSoftPulse(
    ctx: AudioContext,
    dest: AudioNode,
    start: number,
    isDownbeat: boolean,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 115 : 165, start);
    osc.frequency.exponentialRampToValueAtTime(42, start + 0.08);
    gain.gain.setValueAtTime(isDownbeat ? 0.14 : 0.07, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + 0.1);
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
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

  private emit(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}
