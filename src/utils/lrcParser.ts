import type { LrclibTrack, LyricLine, LyricsData } from '../types/lyrics';

const TIME_TAG_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const META_TAG_REGEX = /^\[(ti|ar|al|by|offset)\s*:\s*(.*?)\s*\]$/i;

export function parseLrc(raw: string): {
  lines: LyricLine[];
  plainText: string;
  synced: boolean;
  title?: string;
  artist?: string;
  album?: string;
  embeddedOffsetSec: number;
} {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  const parsedLines: LyricLine[] = [];
  let title: string | undefined;
  let artist: string | undefined;
  let album: string | undefined;
  let embeddedOffsetSec = 0;

  let lineCounter = 0;
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Check metadata header tags like [ti:Song], [ar:Artist], [offset:+500]
    const metaMatch = trimmed.match(META_TAG_REGEX);
    if (metaMatch) {
      const key = metaMatch[1].toLowerCase();
      const val = metaMatch[2].trim();
      if (key === 'ti' && val) title = val;
      if (key === 'ar' && val) artist = val;
      if (key === 'al' && val) album = val;
      if (key === 'offset' && val) {
        const ms = Number.parseFloat(val);
        if (Number.isFinite(ms)) {
          embeddedOffsetSec = ms / 1000;
        }
      }
      continue;
    }

    TIME_TAG_REGEX.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIME_TAG_REGEX.exec(rawLine)) !== null) {
      const minutes = Number.parseInt(match[1], 10);
      const seconds = Number.parseInt(match[2], 10);
      const fracStr = match[3] ?? '0';
      const fracValue =
        fracStr.length === 1
          ? Number.parseInt(fracStr, 10) / 10
          : fracStr.length === 2
            ? Number.parseInt(fracStr, 10) / 100
            : Number.parseInt(fracStr, 10) / 1000;
      timestamps.push(minutes * 60 + seconds + fracValue);
    }

    if (timestamps.length > 0) {
      const lyricText = rawLine.replace(TIME_TAG_REGEX, '').trim();
      // Keep non-empty lines, or preserve a subtle musical-break marker when empty lines appear between verses
      for (const time of timestamps) {
        parsedLines.push({
          id: `line-${lineCounter++}-${Math.round(time * 1000)}`,
          time,
          text: lyricText,
        });
      }
    }
  }

  if (parsedLines.length > 0) {
    parsedLines.sort((a, b) => a.time - b.time);

    // Trim trailing completely empty lines
    while (parsedLines.length > 0 && parsedLines[parsedLines.length - 1].text === '') {
      parsedLines.pop();
    }

    // Deduplicate consecutive identical blank markers
    const compact: LyricLine[] = [];
    for (const line of parsedLines) {
      if (line.text === '' && (compact.length === 0 || compact[compact.length - 1].text === '')) {
        continue;
      }
      compact.push(line);
    }

    const plainText = compact
      .map((l) => l.text)
      .filter(Boolean)
      .join('\n');

    return {
      lines: compact,
      plainText,
      synced: compact.length > 0,
      title,
      artist,
      album,
      embeddedOffsetSec,
    };
  }

  // Fallback: plain unsynced text
  return {
    lines: [],
    plainText: normalized.trim(),
    synced: false,
    title,
    artist,
    album,
    embeddedOffsetSec,
  };
}

export function buildLyricsFromLrclib(track: LrclibTrack): LyricsData {
  if (track.syncedLyrics && track.syncedLyrics.trim().length > 0) {
    const parsed = parseLrc(track.syncedLyrics);
    return {
      id: `lrclib-${track.id}`,
      title: track.trackName || parsed.title || 'Unknown Track',
      artist: track.artistName || parsed.artist || '',
      album: track.albumName || parsed.album,
      duration: track.duration,
      source: 'lrclib',
      synced: parsed.synced,
      instrumental: Boolean(track.instrumental),
      lines: parsed.lines,
      plainText: track.plainLyrics?.trim() || parsed.plainText,
      embeddedOffsetSec: parsed.embeddedOffsetSec,
    };
  }

  const plain = (track.plainLyrics ?? '').trim();
  return {
    id: `lrclib-${track.id}`,
    title: track.trackName || 'Unknown Track',
    artist: track.artistName || '',
    album: track.albumName,
    duration: track.duration,
    source: 'lrclib',
    synced: false,
    instrumental: Boolean(track.instrumental),
    lines: [],
    plainText: plain,
  };
}

export function buildLyricsFromLocalFile(
  filename: string,
  content: string,
  fallbackTitle?: string,
  fallbackArtist?: string
): LyricsData {
  const parsed = parseLrc(content);
  const nameWithoutExt = filename.replace(/\.(lrc|txt)$/i, '').replace(/_/g, ' ').trim();
  const inferredTitle = parsed.title || fallbackTitle || nameWithoutExt || 'Local Lyrics';
  const inferredArtist = parsed.artist || fallbackArtist || '';

  return {
    id: `local-${Date.now()}-${filename}`,
    title: inferredTitle,
    artist: inferredArtist,
    album: parsed.album,
    source: 'local',
    synced: parsed.synced,
    instrumental: false,
    lines: parsed.lines,
    plainText: parsed.plainText,
    embeddedOffsetSec: parsed.embeddedOffsetSec,
    filename,
  };
}

export function findActiveLineIndex(lines: LyricLine[], effectiveTime: number): number {
  if (lines.length === 0) return -1;
  if (effectiveTime < lines[0].time) return -1;

  // Binary search for the last line with time <= effectiveTime
  let low = 0;
  let high = lines.length - 1;
  let result = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= effectiveTime) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatOffset(seconds: number): string {
  const rounded = Math.round(seconds * 10) / 10;
  if (rounded === 0) return '0.0s';
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded.toFixed(1)}s`;
}
