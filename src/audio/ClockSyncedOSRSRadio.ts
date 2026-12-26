export type RadioStyle = 'medieval' | 'lofi' | 'shanty' | 'ambient' | 'dramatic';
export type RadioStationId = 'lofi' | 'terran' | 'osrs';
export type RadioStationFilter = 'all' | RadioStationId;

export interface RadioStationMeta {
  id: RadioStationId;
  label: string;
  shortLabel: string;
}

export const RADIO_STATIONS: readonly RadioStationMeta[] = [
  { id: 'lofi', label: 'Lo-Fi Chill Lobby', shortLabel: 'Lo-Fi' },
  { id: 'terran', label: 'StarCraft II Terran Chill', shortLabel: 'Terran SC2' },
  { id: 'osrs', label: 'OSRS Medieval Lo-Fi', shortLabel: 'OSRS Lo-Fi' },
] as const;

export interface RadioTrack {
  id: string;
  title: string;
  subtitle: string;
  youtubeVideoId: string;
  stationId: RadioStationId;
  stationLabel: string;
  bpm: number;
  durationSec: number;
  keyRootMidi: number;
  scale: number[];
  /** Scale degree indices (-1 = rest) for 16-step beat telemetry compatibility */
  melodyPattern: number[];
  /** Scale degree indices (-1 = rest) for 16-step beat telemetry compatibility */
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
  stationId: RadioStationFilter;
  usingYouTube: boolean;
  trackIndex: number;
  track: RadioTrack;
  trackElapsedSec: number;
  progressRatio: number;
}

const DEFAULT_PATTERN_EMPTY = [0, -1, 2, -1, 4, -1, 2, -1, 5, -1, 4, -1, 2, -1, 0, -1];
const DEFAULT_BASS_EMPTY = [0, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1, 0, -1, -1, -1];
const DEFAULT_CHORDS = [
  [0, 2, 4],
  [3, 5, 7],
  [4, 6, 8],
  [0, 2, 4],
];
const RADIO_EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

const STORAGE_KEYS = {
  muted: 'sm-old-lobby:radio:muted:v1',
  volume: 'sm-old-lobby:radio:volume:v1',
  station: 'sm-old-lobby:radio:station:v1',
} as const;

/**
 * Curated clock-synced YouTube mixes across 3 stations (inspired by YudiG12/lofi-lobby):
 * 1. Lo-Fi Chill Lobby (same verified mix as lofi-lobby + Lofi Girl sessions)
 * 2. StarCraft II Terran Chill (acoustic frontier guitar mixes)
 * 3. OSRS Medieval Lo-Fi (calm study & skilling mixes)
 *
 * Audio is played strictly through the official YouTube IFrame Player API —
 * zero procedural synth beep loops and zero redistributed audio files.
 */
export const OSRS_RADIO_PLAYLIST: readonly RadioTrack[] = [
  {
    id: 'lofi_lobby_mix',
    title: 'Lofi Lobby Chill Mix',
    subtitle: 'Lo-Fi Study Beats • 2h55m',
    youtubeVideoId: 'x6ujm9B-vAc',
    stationId: 'lofi',
    stationLabel: 'Lo-Fi Chill Lobby',
    bpm: 78,
    durationSec: 10555,
    keyRootMidi: 57,
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'lofi',
  },
  {
    id: 'lofi_1am_study',
    title: '1 A.M Study Session',
    subtitle: 'Lofi Girl • Chill Beats',
    youtubeVideoId: 'lTRiuFIWV54',
    stationId: 'lofi',
    stationLabel: 'Lo-Fi Chill Lobby',
    bpm: 80,
    durationSec: 3684,
    keyRootMidi: 60,
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'lofi',
  },
  {
    id: 'lofi_2am_study',
    title: '2 A.M Study Session',
    subtitle: 'Lofi Girl • Midnight Chill',
    youtubeVideoId: 'wAPCSnAhhC8',
    stationId: 'lofi',
    stationLabel: 'Lo-Fi Chill Lobby',
    bpm: 76,
    durationSec: 3678,
    keyRootMidi: 57,
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'lofi',
  },
  {
    id: 'sc2_terran_guitar',
    title: 'Terran Frontier Guitar Mix',
    subtitle: 'StarCraft II Acoustic & Study • 1h',
    youtubeVideoId: 'cWkgAFnQtxI',
    stationId: 'terran',
    stationLabel: 'StarCraft II Terran Chill',
    bpm: 86,
    durationSec: 3600,
    keyRootMidi: 62,
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'ambient',
  },
  {
    id: 'sc2_terran_relax',
    title: 'Mar Sara Cantina Chill',
    subtitle: 'Relaxing Terran Guitar Soundtrack',
    youtubeVideoId: '-ieZHZbHYOc',
    stationId: 'terran',
    stationLabel: 'StarCraft II Terran Chill',
    bpm: 84,
    durationSec: 2100,
    keyRootMidi: 64,
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'ambient',
  },
  {
    id: 'osrs_lofi_grind',
    title: 'OSRS Lofi Beats to Skill To',
    subtitle: 'OSRSBeatz • Chill Mix',
    youtubeVideoId: '84dPx9sP2Mg',
    stationId: 'osrs',
    stationLabel: 'OSRS Medieval Lo-Fi',
    bpm: 82,
    durationSec: 3600,
    keyRootMidi: 62,
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'medieval',
  },
  {
    id: 'osrs_chill_dmca_free',
    title: 'Oakbridge Tavern & Chill',
    subtitle: 'Old-School Medieval Lo-Fi Mix',
    youtubeVideoId: 'ZLVBk23C2ZA',
    stationId: 'osrs',
    stationLabel: 'OSRS Medieval Lo-Fi',
    bpm: 80,
    durationSec: 3600,
    keyRootMidi: 57,
    scale: [0, 2, 3, 5, 7, 8, 10, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'medieval',
  },
  {
    id: 'osrs_lofi_1hr',
    title: 'Gielinor Midnight Study',
    subtitle: '1 Hour OSRS Lo-Fi Mix',
    youtubeVideoId: 'pyOizkPRf8I',
    stationId: 'osrs',
    stationLabel: 'OSRS Medieval Lo-Fi',
    bpm: 78,
    durationSec: 3600,
    keyRootMidi: 60,
    scale: [0, 2, 4, 5, 7, 9, 11, 12],
    melodyPattern: DEFAULT_PATTERN_EMPTY,
    bassPattern: DEFAULT_BASS_EMPTY,
    chordProgression: DEFAULT_CHORDS,
    style: 'lofi',
  },
];

/**
 * Pure deterministic clock-synced position calculator.
 * Given the same `nowMs` (wall-clock epoch ms) and playlist, every browser tab
 * and player computes the exact same track, elapsed second, and progress ratio.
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
    const elapsedSinceEpochSec = Math.max(0, (safeNowMs - RADIO_EPOCH_MS) / 1000);
    let cursor = elapsedSinceEpochSec % Math.max(1, totalPlaylistDurationSec);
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

interface YouTubePlayerLike {
  playVideo?: () => void;
  pauseVideo?: () => void;
  mute?: () => void;
  unMute?: () => void;
  setVolume?: (volume: number) => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideoById?: (opts: { videoId: string; startSeconds?: number }) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getVideoData?: () => { video_id?: string };
  destroy?: () => void;
}

interface YouTubeApiNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      width: number;
      height: number;
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (event: { target: YouTubePlayerLike }) => void;
        onStateChange?: (event: { target: YouTubePlayerLike; data: number }) => void;
        onError?: (event: { target: YouTubePlayerLike; data: number }) => void;
      };
    },
  ) => YouTubePlayerLike;
  PlayerState?: {
    ENDED?: number;
    PLAYING?: number;
    BUFFERING?: number;
  };
}

interface WindowWithYT extends Window {
  YT?: YouTubeApiNamespace;
  onYouTubeIframeAPIReady?: () => void;
}

let ytApiPromise: Promise<YouTubeApiNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YouTubeApiNamespace | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const win = window as WindowWithYT;
  if (win.YT?.Player) {
    return Promise.resolve(win.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    const timeoutId = setTimeout(() => {
      resolve(win.YT?.Player ? win.YT : null);
    }, 10_000);

    const prevReady = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeoutId);
      prevReady?.();
      resolve(win.YT?.Player ? win.YT : null);
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        clearTimeout(timeoutId);
        ytApiPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

function readStorageString(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorageString(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function isValidStationFilter(val: string | null): val is RadioStationFilter {
  return val === 'all' || val === 'lofi' || val === 'terran' || val === 'osrs';
}

/**
 * Clock-Synced YouTube Radio Engine inspired by YudiG12/lofi-lobby.
 * Computes the exact track & elapsed second from the synchronized wall clock so
 * everyone tuned into the same station hears the exact same moment together.
 * Gracefully degrades to silent progress telemetry in offline/jsdom environments.
 */
export class ClockSyncedOSRSRadio {
  private readonly playlist: readonly RadioTrack[];
  private playing = false;
  private muted = false;
  private volume = 0.45;
  private stationId: RadioStationFilter = 'all';
  private manualTrackIndex: number | null = null;
  private clockOffsetMs = 0;

  private playerContainer: HTMLElement | null = null;
  private ytPlayer: YouTubePlayerLike | null = null;
  private ytLoadedVideoId: string | null = null;
  private ytInitInFlight = false;
  private usingYouTube = false;
  private readonly brokenVideos = new Set<string>();
  private readonly learnedDurations = new Map<string, number>();

  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private uiTickTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<(state: RadioState) => void>();

  public constructor(playlist: readonly RadioTrack[] = OSRS_RADIO_PLAYLIST) {
    this.playlist = playlist;
    const savedMuted = readStorageString(STORAGE_KEYS.muted);
    if (savedMuted === '1') {
      this.muted = true;
    }
    const savedVol = readStorageString(STORAGE_KEYS.volume);
    if (savedVol !== null) {
      const parsed = Number.parseFloat(savedVol);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        this.volume = parsed;
      }
    }
    const savedStation = readStorageString(STORAGE_KEYS.station);
    if (isValidStationFilter(savedStation)) {
      this.stationId = savedStation;
    }
  }

  public getPlaylist(): readonly RadioTrack[] {
    return this.playlist;
  }

  public attachPlayerContainer(element: HTMLElement): void {
    if (this.playerContainer === element) {
      return;
    }
    this.playerContainer = element;
    if (this.playing && !this.ytPlayer) {
      void this.ensureYouTubePlayer();
    }
  }

  /** Optional server-to-client clock offset so multiplayer lobbies stay aligned */
  public setClockOffsetMs(offsetMs: number): void {
    if (Number.isFinite(offsetMs)) {
      this.clockOffsetMs = offsetMs;
    }
  }

  public getSynchronizedNowMs(): number {
    return Date.now() + this.clockOffsetMs;
  }

  public getStationId(): RadioStationFilter {
    return this.stationId;
  }

  public selectStation(stationId: RadioStationFilter): void {
    this.stationId = stationId;
    this.manualTrackIndex = null;
    writeStorageString(STORAGE_KEYS.station, stationId);
    this.ytLoadedVideoId = null;
    if (this.playing) {
      this.syncYouTubePlayback();
    }
    this.emit();
  }

  public getPosition(nowMs = this.getSynchronizedNowMs()): ClockSyncedRadioPosition {
    const candidateIndices = this.getActiveTrackIndices();
    if (
      this.manualTrackIndex !== null &&
      this.manualTrackIndex >= 0 &&
      this.manualTrackIndex < this.playlist.length
    ) {
      const track = this.playlist[this.manualTrackIndex];
      const duration = this.getEffectiveDurationSec(track);
      const safeNowMs = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
      const trackElapsedSec = (safeNowMs / 1000) % Math.max(1, duration);
      return this.buildPosition(
        this.manualTrackIndex,
        track,
        trackElapsedSec,
        duration,
      );
    }

    const safeNowMs = Number.isFinite(nowMs) && nowMs >= 0 ? nowMs : 0;
    const elapsedSinceEpochSec = Math.max(0, (safeNowMs - RADIO_EPOCH_MS) / 1000);
    const totalDuration = candidateIndices.reduce(
      (sum, idx) => sum + this.getEffectiveDurationSec(this.playlist[idx]),
      0,
    );
    let cursor = elapsedSinceEpochSec % Math.max(1, totalDuration);

    for (const idx of candidateIndices) {
      const track = this.playlist[idx];
      const duration = this.getEffectiveDurationSec(track);
      if (cursor < duration) {
        return this.buildPosition(idx, track, cursor, duration);
      }
      cursor -= duration;
    }

    const fallbackIdx = candidateIndices[0] ?? 0;
    const fallbackTrack = this.playlist[fallbackIdx];
    return this.buildPosition(
      fallbackIdx,
      fallbackTrack,
      0,
      this.getEffectiveDurationSec(fallbackTrack),
    );
  }

  public getState(): RadioState {
    const pos = this.getPosition();
    return {
      playing: this.playing,
      muted: this.muted,
      volume: this.volume,
      autoClockSync: this.manualTrackIndex === null,
      stationId: this.stationId,
      usingYouTube: this.usingYouTube,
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
    this.startTimers();
    if (this.playerContainer) {
      if (this.ytPlayer) {
        this.syncYouTubePlayback();
      } else {
        void this.ensureYouTubePlayer();
      }
    }
    this.emit();
  }

  public stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.stopTimers();
    this.ytPlayer?.pauseVideo?.();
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
    writeStorageString(STORAGE_KEYS.muted, muted ? '1' : '0');
    if (this.ytPlayer) {
      if (muted) {
        this.ytPlayer.mute?.();
      } else {
        this.ytPlayer.unMute?.();
        this.ytPlayer.setVolume?.(Math.round(this.volume * 100));
      }
    }
    this.emit();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    writeStorageString(STORAGE_KEYS.volume, String(this.volume));
    this.ytPlayer?.setVolume?.(Math.round(this.volume * 100));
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
    this.ytLoadedVideoId = null;
    if (this.playing) {
      this.syncYouTubePlayback();
    }
    this.emit();
  }

  public nextTrack(): void {
    const indices = this.getActiveTrackIndices();
    const current = this.getPosition().trackIndex;
    const posInGroup = indices.indexOf(current);
    const nextIdx =
      posInGroup >= 0
        ? indices[(posInGroup + 1) % indices.length]
        : (current + 1) % this.playlist.length;
    this.selectTrack(nextIdx);
  }

  public prevTrack(): void {
    const indices = this.getActiveTrackIndices();
    const current = this.getPosition().trackIndex;
    const posInGroup = indices.indexOf(current);
    const prevIdx =
      posInGroup >= 0
        ? indices[(posInGroup - 1 + indices.length) % indices.length]
        : (current - 1 + this.playlist.length) % this.playlist.length;
    this.selectTrack(prevIdx);
  }

  public dispose(): void {
    this.stop();
    this.listeners.clear();
    if (this.ytPlayer) {
      try {
        this.ytPlayer.destroy?.();
      } catch {
        // Ignore teardown errors
      }
      this.ytPlayer = null;
      this.usingYouTube = false;
      this.ytLoadedVideoId = null;
    }
  }

  private getActiveTrackIndices(): number[] {
    const matching: number[] = [];
    for (let i = 0; i < this.playlist.length; i++) {
      const track = this.playlist[i];
      if (this.stationId !== 'all' && track.stationId !== this.stationId) {
        continue;
      }
      if (!this.brokenVideos.has(track.youtubeVideoId)) {
        matching.push(i);
      }
    }
    if (matching.length > 0) {
      return matching;
    }
    // Fallback if every track in the active station errored
    const anyHealthy: number[] = [];
    for (let i = 0; i < this.playlist.length; i++) {
      if (!this.brokenVideos.has(this.playlist[i].youtubeVideoId)) {
        anyHealthy.push(i);
      }
    }
    return anyHealthy.length > 0 ? anyHealthy : this.playlist.map((_, idx) => idx);
  }

  private getEffectiveDurationSec(track: RadioTrack): number {
    if (this.brokenVideos.has(track.youtubeVideoId)) {
      return 1;
    }
    return this.learnedDurations.get(track.youtubeVideoId) ?? track.durationSec;
  }

  private buildPosition(
    trackIndex: number,
    track: RadioTrack,
    trackElapsedSec: number,
    durationSec: number,
  ): ClockSyncedRadioPosition {
    const stepDurationMs = (60 / track.bpm / 2) * 1000;
    const totalSteps = Math.max(1, Math.floor((durationSec * 1000) / stepDurationMs));
    const rawStep = Math.floor((trackElapsedSec * 1000) / stepDurationMs);
    const stepIndex = rawStep % totalSteps;
    const stepRemainderMs = (trackElapsedSec * 1000) % stepDurationMs;
    const nextStepDelayMs = Math.max(15, stepDurationMs - stepRemainderMs);
    const progressRatio = Math.max(
      0,
      Math.min(1, trackElapsedSec / Math.max(1, durationSec)),
    );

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

  private startTimers(): void {
    this.stopTimers();
    this.syncTimer = setInterval(() => {
      this.syncYouTubePlayback();
    }, 5000);
    this.uiTickTimer = setInterval(() => {
      if (this.playing) {
        this.emit();
      }
    }, 1000);
  }

  private stopTimers(): void {
    if (this.syncTimer !== null) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.uiTickTimer !== null) {
      clearInterval(this.uiTickTimer);
      this.uiTickTimer = null;
    }
  }

  private async ensureYouTubePlayer(): Promise<void> {
    if (this.ytPlayer || this.ytInitInFlight || !this.playerContainer) {
      return;
    }
    this.ytInitInFlight = true;
    try {
      const YT = await loadYouTubeIframeApi();
      if (!YT?.Player || !this.playerContainer || this.ytPlayer) {
        return;
      }

      const mountEl = document.createElement('div');
      this.playerContainer.innerHTML = '';
      this.playerContainer.appendChild(mountEl);

      const pos = this.getPosition();
      this.ytLoadedVideoId = pos.track.youtubeVideoId;

      const isCoarsePointer =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;

      this.ytPlayer = new YT.Player(mountEl, {
        width: 224,
        height: 126,
        videoId: pos.track.youtubeVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          start: Math.floor(pos.trackElapsedSec),
        },
        events: {
          onReady: (event) => {
            const p = event.target;
            this.usingYouTube = true;
            p.setVolume?.(Math.round(this.volume * 100));
            if (isCoarsePointer) {
              p.mute?.();
              const unmuteOnTouch = () => {
                if (this.muted) return;
                p.unMute?.();
                p.setVolume?.(Math.round(this.volume * 100));
                if (this.playing) {
                  p.playVideo?.();
                }
              };
              window.addEventListener('pointerdown', unmuteOnTouch, {
                once: true,
                capture: true,
              });
            }
            if (this.muted) {
              p.mute?.();
            }
            const reported = Math.floor(p.getDuration?.() ?? 0);
            if (reported > 10) {
              this.learnedDurations.set(pos.track.youtubeVideoId, reported);
            }
            if (this.playing) {
              this.syncYouTubePlayback();
              p.playVideo?.();
            } else {
              p.pauseVideo?.();
            }
            this.emit();
          },
          onStateChange: (event) => {
            const p = event.target;
            const win = window as WindowWithYT;
            const playingState = win.YT?.PlayerState?.PLAYING ?? 1;
            const endedState = win.YT?.PlayerState?.ENDED ?? 0;
            if (!this.playing && event.data === playingState) {
              p.pauseVideo?.();
              return;
            }
            if (event.data === playingState) {
              const currentPos = this.getPosition();
              const reported = Math.floor(p.getDuration?.() ?? 0);
              if (
                reported > 10 &&
                !this.learnedDurations.has(currentPos.track.youtubeVideoId)
              ) {
                this.learnedDurations.set(currentPos.track.youtubeVideoId, reported);
              }
            }
            if (event.data === endedState && this.playing) {
              this.ytLoadedVideoId = null;
              this.syncYouTubePlayback();
            }
          },
          onError: () => {
            const failingId = this.ytLoadedVideoId;
            if (failingId) {
              this.brokenVideos.add(failingId);
            }
            this.ytLoadedVideoId = null;
            if (this.brokenVideos.size < this.playlist.length && this.playing) {
              this.syncYouTubePlayback();
            }
            this.emit();
          },
        },
      });
    } finally {
      this.ytInitInFlight = false;
    }
  }

  private syncYouTubePlayback(): void {
    const p = this.ytPlayer;
    if (!this.playing || !p?.getPlayerState) {
      return;
    }
    const pos = this.getPosition();
    const desiredId = pos.track.youtubeVideoId;
    const loadedId = p.getVideoData?.()?.video_id ?? this.ytLoadedVideoId;

    if (desiredId !== this.ytLoadedVideoId || desiredId !== loadedId) {
      this.ytLoadedVideoId = desiredId;
      if (loadedId === desiredId) {
        p.seekTo?.(pos.trackElapsedSec, true);
      } else {
        p.loadVideoById?.({
          videoId: desiredId,
          startSeconds: Math.floor(pos.trackElapsedSec),
        });
      }
      return;
    }

    const win = window as WindowWithYT;
    const bufferingState = win.YT?.PlayerState?.BUFFERING ?? 3;
    const playingState = win.YT?.PlayerState?.PLAYING ?? 1;
    const state = p.getPlayerState();
    if (state === bufferingState) {
      return;
    }
    const current = p.getCurrentTime?.() ?? 0;
    if (Math.abs(current - pos.trackElapsedSec) > 3) {
      p.seekTo?.(pos.trackElapsedSec, true);
    }
    if (state !== playingState) {
      p.playVideo?.();
    }
  }

  private emit(): void {
    const state = this.getState();
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}
