import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Disc3, Search, SlidersHorizontal, Upload } from 'lucide-react';
import type { ConnectionState, LyricsData } from '../types/lyrics';
import { findActiveLineIndex, formatTime } from '../utils/lrcParser';

interface LyricsStageProps {
  lyrics: LyricsData | null;
  effectiveTime: number;
  currentTime: number;
  isLoading: boolean;
  loadError: string | null;
  connectionState: ConnectionState;
  hasTrack: boolean;
  trackTitle: string;
  trackArtist: string;
  isTheater: boolean;
  onSyncLineToCurrentTime: (lineTime: number) => void;
  onOpenSearch: () => void;
  onTriggerUpload: () => void;
  onOpenSettings: () => void;
}

const SCROLL_DURATION_MS = 460;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function LyricsStage({
  lyrics,
  effectiveTime,
  currentTime,
  isLoading,
  loadError,
  connectionState,
  hasTrack,
  trackTitle,
  trackArtist,
  isTheater,
  onSyncLineToCurrentTime,
  onOpenSearch,
  onTriggerUpload,
  onOpenSettings,
}: LyricsStageProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLElement>>(new Map());
  const userScrollTimerRef = useRef<number | undefined>(undefined);
  const scrollAnimRef = useRef<number | undefined>(undefined);
  const [userScrolling, setUserScrolling] = useState(false);

  const activeIndex = useMemo(() => {
    if (!lyrics || !lyrics.synced) return -1;
    return findActiveLineIndex(lyrics.lines, effectiveTime);
  }, [lyrics, effectiveTime]);

  const cancelScrollAnim = useCallback(() => {
    if (scrollAnimRef.current !== undefined) {
      window.cancelAnimationFrame(scrollAnimRef.current);
      scrollAnimRef.current = undefined;
    }
  }, []);

  const animateScrollTo = useCallback(
    (targetScrollTop: number, instant = false) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      cancelScrollAnim();

      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const clampedTarget = Math.min(maxScroll, Math.max(0, targetScrollTop));
      const startTop = container.scrollTop;
      const distance = clampedTarget - startTop;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (instant || prefersReduced || Math.abs(distance) < 1) {
        container.scrollTop = clampedTarget;
        return;
      }

      const startTime = performance.now();
      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / SCROLL_DURATION_MS);
        const eased = easeOutCubic(progress);
        container.scrollTop = startTop + distance * eased;

        if (progress < 1) {
          scrollAnimRef.current = window.requestAnimationFrame(step);
        } else {
          scrollAnimRef.current = undefined;
        }
      };

      scrollAnimRef.current = window.requestAnimationFrame(step);
    },
    [cancelScrollAnim]
  );

  const scrollToActiveLine = useCallback(
    (instant = false) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const indexToCenter = activeIndex >= 0 ? activeIndex : 0;
      const targetEl = lineRefs.current.get(indexToCenter);
      if (!targetEl) return;

      const containerHeight = container.clientHeight;
      const targetScrollTop = targetEl.offsetTop - containerHeight / 2 + targetEl.offsetHeight / 2;
      animateScrollTo(targetScrollTop, instant);
    },
    [activeIndex, animateScrollTo]
  );

  // Reset scroll when a brand-new lyrics file/track loads
  useEffect(() => {
    setUserScrolling(false);
    cancelScrollAnim();
    const id = window.requestAnimationFrame(() => {
      scrollToActiveLine(true);
    });
    return () => {
      window.cancelAnimationFrame(id);
      cancelScrollAnim();
    };
  }, [lyrics?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Smoothly ease scroll whenever active lyric line changes
  useEffect(() => {
    if (!lyrics?.synced || userScrolling) return;
    scrollToActiveLine(false);
  }, [activeIndex, lyrics?.synced, userScrolling, scrollToActiveLine]);

  // Re-center active line when toggling theater mode or resizing viewport
  useEffect(() => {
    if (!lyrics?.synced) return;
    const handleResize = () => {
      if (!userScrolling) scrollToActiveLine(true);
    };
    window.addEventListener('resize', handleResize);
    const id = window.setTimeout(() => {
      if (!userScrolling) scrollToActiveLine(false);
    }, 120);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(id);
    };
  }, [isTheater, lyrics?.synced, userScrolling, scrollToActiveLine]);

  const handleUserScrollIntent = useCallback(() => {
    if (!lyrics?.synced) return;
    cancelScrollAnim();
    setUserScrolling(true);
    if (userScrollTimerRef.current !== undefined) {
      window.clearTimeout(userScrollTimerRef.current);
    }
    userScrollTimerRef.current = window.setTimeout(() => {
      setUserScrolling(false);
    }, 3500);
  }, [lyrics?.synced, cancelScrollAnim]);

  useEffect(() => {
    return () => {
      cancelScrollAnim();
      if (userScrollTimerRef.current !== undefined) {
        window.clearTimeout(userScrollTimerRef.current);
      }
    };
  }, [cancelScrollAnim]);

  const handleJumpToLive = () => {
    if (userScrollTimerRef.current !== undefined) {
      window.clearTimeout(userScrollTimerRef.current);
    }
    setUserScrolling(false);
    scrollToActiveLine(false);
  };

  // Loading state
  if (isLoading) {
    return (
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 text-center">
        <div className="w-full max-w-2xl space-y-6 animate-pulse">
          <div className="mx-auto h-5 w-40 rounded bg-white/[0.06]" />
          <div className="mx-auto h-10 w-3/4 rounded bg-white/[0.1]" />
          <div className="mx-auto h-12 w-5/6 rounded bg-white/[0.14]" />
          <div className="mx-auto h-10 w-2/3 rounded bg-white/[0.08]" />
          <div className="mx-auto h-8 w-1/2 rounded bg-white/[0.05]" />
        </div>
        <p className="mt-10 text-xs text-zinc-500">
          Finding lyrics{trackTitle ? ` for ${trackTitle}` : ''}…
        </p>
      </main>
    );
  }

  // Empty / Waiting state
  if (!lyrics) {
    const waitingForVlc = !hasTrack && connectionState === 'disconnected';
    const noMatchFound = hasTrack && Boolean(loadError);

    return (
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-12 text-center">
        <div className="max-w-lg">
          <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-400">
            <Disc3 className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl [text-wrap:balance]">
            {noMatchFound
              ? `No lyrics found for "${trackTitle}"`
              : waitingForVlc
                ? 'Waiting for VLC playback'
                : 'Ready to sync lyrics'}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            {noMatchFound
              ? loadError || 'Try searching with a shorter title or drop a local .lrc or .txt file anywhere on screen.'
              : waitingForVlc
                ? 'Start playback with your local VLC bridge running, or search manually and drop an .lrc or .txt file here.'
                : 'Play a track in VLC to load synced lyrics automatically, search manually, or drop a local .lrc or .txt file.'}
          </p>

          {trackArtist && noMatchFound && (
            <p className="mt-2 text-xs text-zinc-500">Artist detected: {trackArtist}</p>
          )}

          {!isTheater && (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenSearch}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                Search Lyrics
              </button>

              <button
                type="button"
                onClick={onTriggerUpload}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-white/[0.12] px-5 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Open .lrc / .txt
              </button>
            </div>
          )}

          {!isTheater && connectionState === 'disconnected' && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Configure VLC bridge URL
            </button>
          )}
        </div>
      </main>
    );
  }

  // Instrumental track state
  if (lyrics.instrumental && !lyrics.synced && !lyrics.plainText) {
    return (
      <main className="relative flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="font-display text-3xl font-semibold tracking-tight text-white/90 sm:text-4xl">
          Instrumental
        </p>
        <p className="mt-3 text-sm text-zinc-400">
          {lyrics.title}
          {lyrics.artist ? ` · ${lyrics.artist}` : ''}
        </p>
      </main>
    );
  }

  // Plain unsynced lyrics layout
  if (!lyrics.synced) {
    const paragraphs = lyrics.plainText.split('\n');
    return (
      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div className="subtle-scroll flex-1 overflow-y-auto px-6 py-14 sm:px-10">
          <div className="mx-auto max-w-2xl">
            <div className="mb-8 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span>Plain lyrics</span>
              <span aria-hidden="true">·</span>
              <span>No timestamps</span>
              <span aria-hidden="true">·</span>
              <span>{lyrics.source === 'local' ? lyrics.filename || 'Local file' : 'lrclib.net'}</span>
            </div>

            <div className="space-y-2.5 text-lg leading-[1.8] text-zinc-200 sm:text-xl">
              {paragraphs.map((line, index) =>
                line.trim() === '' ? (
                  <div key={index} className="h-5" aria-hidden="true" />
                ) : (
                  <p key={index} className="tracking-[0.005em]">
                    {line}
                  </p>
                )
              )}
            </div>
            <div className="h-24" aria-hidden="true" />
          </div>
        </div>
      </main>
    );
  }

  // Synced LRC lyrics stage
  const canClickToSync = hasTrack && currentTime >= 0 && connectionState !== 'disconnected';
  // Consistent base font size prevents layout reflow jumps when activeIndex changes.
  // Visual hierarchy comes purely from smooth GPU-accelerated transform scale + opacity.
  const baseLineSizeClass = isTheater
    ? 'text-[clamp(1.75rem,3.6vw,3.2rem)] leading-[1.28]'
    : 'text-[clamp(1.5rem,2.9vw,2.55rem)] leading-[1.3]';

  return (
    <main className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {/* Subtle quiet ambient glow anchored at center line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-48 -translate-y-1/2 bg-[radial-gradient(ellipse_60%_50%_at_50%_50%,rgba(245,158,11,0.055),transparent_75%)]"
      />

      <div
        ref={scrollContainerRef}
        onWheel={handleUserScrollIntent}
        onTouchMove={handleUserScrollIntent}
        className="lyrics-stage-mask subtle-scroll relative flex-1 overflow-y-auto overflow-x-hidden px-5 sm:px-10"
      >
        <div
          className={`mx-auto flex max-w-4xl flex-col items-center text-center ${
            isTheater ? 'py-[44vh]' : 'py-[38vh]'
          }`}
        >
          {lyrics.lines.map((line, index) => {
            const distance = activeIndex >= 0 ? index - activeIndex : index + 1;
            const absDist = Math.abs(distance);
            const isActive = index === activeIndex;
            const isPast = activeIndex >= 0 && index < activeIndex;

            if (!line.text) {
              return (
                <div
                  key={line.id}
                  ref={(el) => {
                    if (el) lineRefs.current.set(index, el);
                    else lineRefs.current.delete(index);
                  }}
                  aria-hidden="true"
                  className="my-5 flex items-center justify-center gap-2 transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{ opacity: isActive ? 0.7 : 0.14 }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                </div>
              );
            }

            let opacityClass = 'opacity-[0.14]';
            let scaleClass = 'scale-[0.78]';

            if (isActive) {
              opacityClass = 'opacity-100';
              scaleClass = 'scale-100';
            } else if (absDist === 1) {
              opacityClass = isPast ? 'opacity-40' : 'opacity-50';
              scaleClass = 'scale-[0.84]';
            } else if (absDist === 2) {
              opacityClass = 'opacity-28';
              scaleClass = 'scale-[0.8]';
            } else if (absDist === 3) {
              opacityClass = 'opacity-[0.18]';
              scaleClass = 'scale-[0.78]';
            }

            return (
              <button
                key={line.id}
                type="button"
                ref={(el) => {
                  if (el) lineRefs.current.set(index, el);
                  else lineRefs.current.delete(index);
                }}
                onClick={() => {
                  if (canClickToSync) {
                    onSyncLineToCurrentTime(line.time);
                  }
                }}
                title={
                  canClickToSync
                    ? `[${formatTime(line.time)}] Click to sync this line to current playback time`
                    : formatTime(line.time)
                }
                aria-current={isActive ? 'true' : undefined}
                className={`group relative my-2 w-full origin-center rounded-xl px-4 py-1.5 font-display font-semibold tracking-[0.01em] will-change-transform transition-[opacity,transform,color] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-4 ${baseLineSizeClass} ${
                  canClickToSync ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                } ${opacityClass} ${scaleClass} ${
                  isActive ? 'text-white' : 'text-zinc-200'
                } [text-wrap:balance]`}
              >
                <span>{line.text}</span>
                {!isTheater && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 font-mono text-[11px] font-normal text-zinc-500 opacity-0 transition-opacity duration-150 group-hover:opacity-100 md:inline"
                  >
                    {formatTime(line.time)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quiet resume auto-scroll button when user scrolls manually */}
      {userScrolling && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
          <button
            type="button"
            onClick={handleJumpToLive}
            className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#161921]/95 px-4 py-1.5 text-xs font-medium text-zinc-100 shadow-lg backdrop-blur-md transition-colors hover:border-amber-500/60 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            Sync to current line
          </button>
        </div>
      )}
    </main>
  );
}
