import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { LrclibTrack } from '../types/lyrics';
import { formatTime } from '../utils/lrcParser';

interface SearchDrawerProps {
  isOpen: boolean;
  initialQuery: string;
  autoResults: LrclibTrack[];
  selectedLyricsId: string | null;
  onSearch: (query: string) => Promise<LrclibTrack[]>;
  onSelectResult: (track: LrclibTrack) => void;
  onClose: () => void;
}

export function SearchDrawer({
  isOpen,
  initialQuery,
  autoResults,
  selectedLyricsId,
  onSearch,
  onSelectResult,
  onClose,
}: SearchDrawerProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<LrclibTrack[]>(autoResults);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (!hasSearched) {
      setResults(autoResults);
    }
  }, [autoResults, hasSearched]);

  useEffect(() => {
    if (isOpen) {
      setHasSearched(false);
      setResults(autoResults);
      setError(null);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 60);
    }
  }, [isOpen, autoResults]);

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setIsSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const items = await onSearch(trimmed);
      setResults(items);
    } catch (err) {
      setError((err as Error).message || 'Could not search lrclib.net.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Search Lyrics">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close search drawer"
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      {/* Drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-white/[0.08] bg-[#101217] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Search Lyrics</h2>
            <p className="text-xs text-zinc-500">Powered by lrclib.net</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label="Close search"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Artist or song title"
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0a0b0e] pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching || !query.trim()}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {isSearching ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : 'Search'}
            </button>
          </div>
        </form>

        <div className="subtle-scroll flex-1 overflow-y-auto px-3 py-3">
          {error && (
            <div className="mx-2 mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          {isSearching ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-zinc-500">
              <Loader2 className="h-5 w-5 animate-spin text-amber-400" aria-hidden="true" />
              Searching lrclib.net…
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-16 text-center text-sm text-zinc-500">
              {hasSearched
                ? 'No matches found. Try removing album names or extra words.'
                : 'Enter a song title or artist to browse alternative lyric matches.'}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {results.map((item) => {
                const isSelected = selectedLyricsId === `lrclib-${item.id}`;
                const hasSynced = Boolean(item.syncedLyrics?.trim());
                const hasPlain = Boolean(item.plainLyrics?.trim());
                const typeLabel = hasSynced
                  ? 'Synced'
                  : item.instrumental
                    ? 'Instrumental'
                    : hasPlain
                      ? 'Plain'
                      : 'Empty';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectResult(item);
                      onClose();
                    }}
                    className={`flex w-full flex-col items-start rounded-lg px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] ${
                      isSelected ? 'bg-amber-500/10' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex w-full items-baseline justify-between gap-3">
                      <span
                        className={`truncate font-display text-sm font-semibold ${
                          isSelected ? 'text-amber-300' : 'text-zinc-100'
                        }`}
                      >
                        {item.trackName}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500 tabular-nums shrink-0">
                        {formatTime(item.duration)}
                      </span>
                    </div>

                    <div className="mt-1 flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                      <span className="truncate">{item.artistName}</span>
                      {item.albumName && (
                        <>
                          <span className="text-zinc-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="truncate text-zinc-500">{item.albumName}</span>
                        </>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 text-[11px]">
                      <span className={hasSynced ? 'font-medium text-amber-300' : 'text-zinc-500'}>
                        {typeLabel}
                      </span>
                      {isSelected && (
                        <>
                          <span className="text-zinc-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-zinc-300">Active</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
