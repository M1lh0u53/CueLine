import type { LrclibTrack } from '../types/lyrics';
import { cleanSearchTermForApi } from './trackCleaner';

const LRCLIB_BASE = 'https://lrclib.net/api';

function scoreCandidate(
  candidate: LrclibTrack,
  targetDuration: number,
  targetTitle: string,
  targetArtist: string
): number {
  let score = 0;

  // Strongly prefer synced lyrics over plain, and plain over instrumental/empty
  if (candidate.syncedLyrics && candidate.syncedLyrics.trim().length > 0) {
    score += 100;
  } else if (candidate.plainLyrics && candidate.plainLyrics.trim().length > 0) {
    score += 40;
  } else if (candidate.instrumental) {
    score += 10;
  }

  // Exact or near title/artist match boost
  const cTitle = (candidate.trackName ?? '').toLowerCase();
  const cArtist = (candidate.artistName ?? '').toLowerCase();
  const tTitle = targetTitle.toLowerCase();
  const tArtist = targetArtist.toLowerCase();

  if (tTitle && cTitle === tTitle) score += 25;
  else if (tTitle && (cTitle.includes(tTitle) || tTitle.includes(cTitle))) score += 12;

  if (tArtist && cArtist === tArtist) score += 25;
  else if (tArtist && (cArtist.includes(tArtist) || tArtist.includes(cArtist))) score += 12;

  // Duration closeness boost (up to +30 for exact match, penalize large mismatch)
  if (targetDuration > 0 && candidate.duration > 0) {
    const diff = Math.abs(candidate.duration - targetDuration);
    if (diff <= 3) score += 30;
    else if (diff <= 8) score += 20;
    else if (diff <= 15) score += 10;
    else if (diff > 45) score -= 20;
  }

  return score;
}

export async function searchLrclib(
  query: string,
  signal?: AbortSignal
): Promise<LrclibTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `${LRCLIB_BASE}/search?q=${encodeURIComponent(trimmed)}`;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Lyrics search failed (${response.status})`);
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is LrclibTrack =>
      Boolean(item) && typeof item === 'object' && 'id' in item && 'trackName' in item
  );
}

export async function fetchExactLrclib(
  title: string,
  artist: string,
  duration: number,
  signal?: AbortSignal
): Promise<LrclibTrack | null> {
  const cleanTitle = cleanSearchTermForApi(title);
  const cleanArtist = cleanSearchTermForApi(artist);
  if (!cleanTitle || !cleanArtist) return null;

  const params = new URLSearchParams({
    track_name: cleanTitle,
    artist_name: cleanArtist,
  });
  if (Number.isFinite(duration) && duration > 0) {
    params.set('duration', String(Math.round(duration)));
  }

  const response = await fetch(`${LRCLIB_BASE}/get?${params.toString()}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) return null;

  const data = (await response.json()) as LrclibTrack;
  if (!data || typeof data !== 'object' || !data.id) return null;
  return data;
}

export async function autoFindLyrics(
  title: string,
  artist: string,
  duration: number,
  signal?: AbortSignal
): Promise<{ bestMatch: LrclibTrack | null; alternatives: LrclibTrack[] }> {
  const cleanTitle = cleanSearchTermForApi(title);
  const cleanArtist = cleanSearchTermForApi(artist);

  let exactMatch: LrclibTrack | null = null;
  if (cleanTitle && cleanArtist) {
    try {
      exactMatch = await fetchExactLrclib(cleanTitle, cleanArtist, duration, signal);
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      exactMatch = null;
    }
  }

  // If exact match already has synced lyrics, still grab alternatives lazily? Better: search so user has alternatives too!
  const query = [cleanArtist, cleanTitle].filter(Boolean).join(' ').trim();
  let searchResults: LrclibTrack[] = [];

  if (query) {
    try {
      searchResults = await searchLrclib(query, signal);
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      searchResults = [];
    }
  }

  // If combined query returned nothing and we had both artist + title, retry with title alone
  if (searchResults.length === 0 && cleanArtist && cleanTitle) {
    try {
      searchResults = await searchLrclib(cleanTitle, signal);
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      searchResults = [];
    }
  }

  const byId = new Map<number, LrclibTrack>();
  if (exactMatch) byId.set(exactMatch.id, exactMatch);
  for (const item of searchResults) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }

  const alternatives = Array.from(byId.values()).sort(
    (a, b) =>
      scoreCandidate(b, duration, cleanTitle, cleanArtist) -
      scoreCandidate(a, duration, cleanTitle, cleanArtist)
  );

  // If exact match has synced lyrics, prefer it; otherwise take top-scored result
  if (exactMatch?.syncedLyrics?.trim()) {
    return { bestMatch: exactMatch, alternatives };
  }

  return {
    bestMatch: alternatives[0] ?? exactMatch ?? null,
    alternatives,
  };
}
