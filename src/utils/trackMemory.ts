import type { LyricsData } from '../types/lyrics';

const STORAGE_KEY = 'cueline.savedTracks.v1';
const MAX_SAVED_TRACKS = 150;

export interface SavedTrackPreference {
  lyrics?: LyricsData;
  offsetSec?: number;
  updatedAt: number;
}

type SavedTrackMap = Record<string, SavedTrackPreference>;

function readStore(): SavedTrackMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SavedTrackMap;
  } catch {
    return {};
  }
}

function writeStore(store: SavedTrackMap): void {
  // Prune oldest entries if store exceeds MAX_SAVED_TRACKS
  const entries = Object.entries(store);
  let trimmed = store;
  if (entries.length > MAX_SAVED_TRACKS) {
    entries.sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0));
    trimmed = Object.fromEntries(entries.slice(0, MAX_SAVED_TRACKS));
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // If localStorage quota is hit, keep only the most recent 25 entries and retry once
    try {
      const fallbackEntries = Object.entries(trimmed)
        .sort((a, b) => (b[1].updatedAt ?? 0) - (a[1].updatedAt ?? 0))
        .slice(0, 25);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(fallbackEntries)));
    } catch {
      // Silently ignore if storage is unavailable
    }
  }
}

export function getSavedTrack(trackKey: string): SavedTrackPreference | null {
  if (!trackKey) return null;
  const store = readStore();
  return store[trackKey] ?? null;
}

export function saveTrackLyrics(trackKey: string, lyrics: LyricsData): void {
  if (!trackKey) return;
  const store = readStore();
  const existing = store[trackKey];
  store[trackKey] = {
    ...existing,
    lyrics,
    updatedAt: Date.now(),
  };
  writeStore(store);
}

export function saveTrackOffset(trackKey: string, offsetSec: number): void {
  if (!trackKey) return;
  const store = readStore();
  const existing = store[trackKey];
  const rounded = Math.round(offsetSec * 10) / 10;

  if (rounded === 0 && !existing?.lyrics) {
    delete store[trackKey];
  } else {
    store[trackKey] = {
      ...existing,
      offsetSec: rounded,
      updatedAt: Date.now(),
    };
  }
  writeStore(store);
}

export function clearSavedTrackLyrics(trackKey: string): void {
  if (!trackKey) return;
  const store = readStore();
  const existing = store[trackKey];
  if (!existing) return;
  if (existing.offsetSec && existing.offsetSec !== 0) {
    store[trackKey] = { offsetSec: existing.offsetSec, updatedAt: Date.now() };
  } else {
    delete store[trackKey];
  }
  writeStore(store);
}
