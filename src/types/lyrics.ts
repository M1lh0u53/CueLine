export interface VlcStatus {
  isPlaying: boolean;
  title: string;
  artist: string;
  currentTime: number;
  duration: number;
  filename: string;
  videoUrl?: string;
}

export type VideoMode = 'off' | 'backdrop' | 'split';

export type VideoFit = 'cover' | 'contain';

export type ConnectionState = 'connected' | 'paused' | 'disconnected';

export interface CleanedTrackInfo {
  title: string;
  artist: string;
  query: string;
  rawLabel: string;
  wasCleaned: boolean;
}

export interface LyricLine {
  id: string;
  time: number; // seconds
  text: string;
}

export type LyricsSource = 'lrclib' | 'local';

export interface LyricsData {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  source: LyricsSource;
  synced: boolean;
  instrumental: boolean;
  lines: LyricLine[];
  plainText: string;
  embeddedOffsetSec?: number;
  filename?: string;
}

export interface LrclibTrack {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration: number;
  instrumental: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface BridgeSettings {
  bridgeUrl: string;
  vlcPassword: string;
}
