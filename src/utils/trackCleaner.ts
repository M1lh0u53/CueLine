import type { CleanedTrackInfo, VlcStatus } from '../types/lyrics';

const MEDIA_EXTENSIONS = /\.(mp4|mkv|avi|webm|mov|m4v|wmv|flv|mpg|mpeg|ts|mp3|flac|m4a|wav|ogg|opus|aac|wma|alac)$/i;

const VIDEO_NOISE_PATTERNS: RegExp[] = [
  // Bracketed or parenthesized release/video descriptors
  /\s*[\(\[\{]\s*(?:official\s*(?:music\s*)?video|official\s*audio|official\s*lyric(?:s)?\s*video|official\s*visualizer|lyric(?:s)?\s*video|music\s*video|visualizer|audio\s*only|video\s*clip|full\s*(?:song|video|audio)|hd|uhd|4k|8k|hdr|hq|1080p|720p|2160p|480p|60fps|remaster(?:ed)?(?:\s*\d{4})?|explicit|clean|radio\s*edit|extended\s*(?:mix|version)|mv|m\/v|pv|vevo|live(?:\s+at\s+[^\)\]]+)?|acoustic(?:\s+version)?|unplugged|lyrics?|cc|sub(?:bed|titles?)?|eng\s*sub|with\s*lyrics)\s*[\)\]\}]\s*/gi,
  // Trailing pipe / bullet tags like "| Official Video" or "| 4K"
  /\s*[|•]\s*(?:official.*|4k.*|hd.*|lyrics?.*|music\s*video.*|visualizer.*|audio.*)$/gi,
  // Standalone resolution or codec tags
  /(?:^|[\s._-])(?:4k|8k|uhd|hdr10?|2160p|1080p|720p|480p|hd|hq|x264|x265|hevc|h\.?264|h\.?265|web-?dl|webrip|bluray|brrip|aac|flac|mp3|320kbps|vevo)(?=$|[\s._-])/gi,
  // Trailing "Official Video" / "Music Video" without brackets
  /\s+(?:official\s*(?:music\s*)?video|official\s*audio|lyric(?:s)?\s*video|music\s*video|official\s*visualizer)\s*$/gi,
];

const LEADING_TRACK_NUMBER = /^\s*\d{1,3}\s*[-._)]\s*/;

export function stripMediaExtension(value: string): string {
  return value.replace(MEDIA_EXTENSIONS, '');
}

export function cleanMediaString(raw: string): string {
  if (!raw) return '';
  let text = stripMediaExtension(raw.trim());

  // Remove trailing path segments if filename contains slashes
  if (text.includes('/') || text.includes('\\')) {
    text = text.split(/[/\\]/).pop() ?? text;
  }

  // Convert underscores to spaces (common in downloaded filenames)
  text = text.replace(/_/g, ' ');

  // Remove common noise tags (loop twice in case nested adjacent tags expose another)
  for (let i = 0; i < 2; i++) {
    for (const pattern of VIDEO_NOISE_PATTERNS) {
      text = text.replace(pattern, ' ');
    }
  }

  // Remove leading track numbering like "01 - " or "03. "
  text = text.replace(LEADING_TRACK_NUMBER, '');

  // Clean stray empty brackets and duplicate whitespace
  text = text
    .replace(/[\(\[\{]\s*[\)\]\}]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—]+|[\s\-–—]+$/g, '')
    .trim();

  return text;
}

export function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if (
      (first === "'" && last === "'") ||
      (first === '"' && last === '"') ||
      (first === '‘' && last === '’') ||
      (first === '“' && last === '”')
    ) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

export function cleanSearchTermForApi(raw: string): string {
  return stripOuterQuotes(
    raw
      .replace(/\s*[\(\[]\s*(?:feat|ft)\.?\s+[^\)\]]+[\)\]]/gi, '')
      .replace(/\s+(?:feat|ft)\.?\s+.+$/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

export function parseArtistAndTitle(cleaned: string): { artist: string; title: string } {
  // Split on standard dash separators: "Artist - Title" or "Artist – Title"
  const separators = [' - ', ' – ', ' — '];
  for (const sep of separators) {
    const idx = cleaned.indexOf(sep);
    if (idx > 0 && idx < cleaned.length - sep.length) {
      const artist = stripOuterQuotes(cleaned.slice(0, idx));
      const title = stripOuterQuotes(cleaned.slice(idx + sep.length));
      if (artist && title) {
        return { artist, title };
      }
    }
  }
  return { artist: '', title: stripOuterQuotes(cleaned) };
}

export function cleanTrackInfo(status: VlcStatus | null): CleanedTrackInfo {
  if (!status) {
    return { title: '', artist: '', query: '', rawLabel: '', wasCleaned: false };
  }

  const rawTitle = (status.title ?? '').trim();
  const rawArtist = (status.artist ?? '').trim();
  const rawFilename = (status.filename ?? '').trim();
  const rawLabel = rawTitle || rawFilename;

  let cleanedTitle = cleanMediaString(rawTitle);
  let cleanedArtist = cleanMediaString(rawArtist);

  // Fallback to filename when VLC metadata title is empty or looks like a bare extension/generic name
  if (!cleanedTitle && rawFilename) {
    cleanedTitle = cleanMediaString(rawFilename);
  }

  // If artist is missing, attempt to split "Artist - Title" from the cleaned title or filename
  if (!cleanedArtist) {
    const parsedFromTitle = parseArtistAndTitle(cleanedTitle);
    if (parsedFromTitle.artist) {
      cleanedArtist = parsedFromTitle.artist;
      cleanedTitle = parsedFromTitle.title;
    } else if (rawFilename && rawFilename !== rawTitle) {
      const parsedFromFile = parseArtistAndTitle(cleanMediaString(rawFilename));
      if (parsedFromFile.artist) {
        cleanedArtist = parsedFromFile.artist;
        if (!cleanedTitle) {
          cleanedTitle = parsedFromFile.title;
        }
      }
    }
  }

  const queryParts = [
    cleanSearchTermForApi(cleanedArtist),
    cleanSearchTermForApi(cleanedTitle),
  ].filter(Boolean);

  const query = queryParts.join(' ').trim();
  const combinedRaw = [rawArtist, rawTitle].filter(Boolean).join(' - ') || rawFilename;
  const combinedClean = [cleanedArtist, cleanedTitle].filter(Boolean).join(' - ');

  return {
    title: cleanedTitle || 'Unknown Track',
    artist: cleanedArtist,
    query,
    rawLabel,
    wasCleaned: Boolean(combinedRaw && combinedClean && combinedRaw.trim() !== combinedClean.trim()),
  };
}

export function getTrackKey(status: VlcStatus | null): string {
  if (!status) return '';
  const filename = (status.filename ?? '').trim();
  const title = (status.title ?? '').trim();
  const artist = (status.artist ?? '').trim();
  if (!filename && !title && !artist) return '';
  return `${filename}||${artist}||${title}`;
}
