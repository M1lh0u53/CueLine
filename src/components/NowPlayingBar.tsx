import { Minimize2, RotateCcw } from 'lucide-react';
import type { ConnectionState, LyricsData } from '../types/lyrics';
import { formatOffset, formatTime } from '../utils/lrcParser';

interface NowPlayingBarProps {
  title: string;
  artist: string;
  rawLabel: string;
  currentTime: number;
  duration: number;
  offsetSec: number;
  connectionState: ConnectionState;
  lyrics: LyricsData | null;
  isSavedMatch?: boolean;
  isTheater: boolean;
  onAdjustOffset: (delta: number) => void;
  onResetOffset: () => void;
  onExitTheater: () => void;
}

export function NowPlayingBar({
  title,
  artist,
  rawLabel,
  currentTime,
  duration,
  offsetSec,
  connectionState,
  lyrics,
  isSavedMatch = false,
  isTheater,
  onAdjustOffset,
  onResetOffset,
  onExitTheater,
}: NowPlayingBarProps) {
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const displayTitle = title || lyrics?.title || 'Nothing playing';
  const displayArtist = artist || lyrics?.artist || (connectionState === 'disconnected' ? 'VLC disconnected' : '');
  const isOffsetNonZero = Math.abs(offsetSec) >= 0.05;

  return (
    <footer
      className={`relative z-30 shrink-0 transition-colors duration-200 ${
        isTheater ? 'bg-[#0a0b0e]/85 backdrop-blur-md' : 'bg-[#0e1015]/95 backdrop-blur-md'
      }`}
    >
      {/* Ultra-thin progress bar running across the top edge */}
      <div
        className="relative h-[3px] w-full overflow-hidden bg-white/[0.08]"
        role="progressbar"
        aria-valuenow={Math.round(currentTime)}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration || 0)}
        aria-label="Track playback progress"
      >
        <div
          className="h-full w-full origin-left bg-amber-500 transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6 lg:px-8">
        {/* Left: Track title & artist */}
        <div className="min-w-0 flex-1">
          <p
            title={rawLabel && rawLabel !== displayTitle ? rawLabel : displayTitle}
            className="truncate font-display text-sm font-semibold text-white"
          >
            {displayTitle}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
            <span className="truncate">{displayArtist || 'Waiting for track'}</span>
            {lyrics && !isTheater && (
              <>
                <span className="hidden text-zinc-600 sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="hidden text-zinc-500 whitespace-nowrap sm:inline">
                  {lyrics.source === 'local'
                    ? 'Local file'
                    : lyrics.synced
                      ? 'Synced'
                      : 'Plain'}
                  {isSavedMatch ? ' · Saved' : ''}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Elapsed / Total Time */}
        <div className="order-3 flex items-center gap-1.5 font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap shrink-0 sm:order-2">
          <span>{formatTime(currentTime)}</span>
          <span className="text-zinc-600" aria-hidden="true">
            /
          </span>
          <span className="text-zinc-500">{formatTime(duration)}</span>
        </div>

        {/* Right: Sync Offset controls (+ exit theater when in theater mode) */}
        <div className="order-2 flex items-center gap-1 sm:order-3 sm:flex-1 sm:justify-end shrink-0">
          <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
            <button
              type="button"
              onClick={() => onAdjustOffset(-0.5)}
              title="Delay lyrics by 0.5s (for long intros)"
              aria-label="Decrease lyrics offset by 0.5 seconds"
              className="min-h-[34px] rounded-md px-2.5 font-mono text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              -0.5s
            </button>

            <button
              type="button"
              onClick={onResetOffset}
              disabled={!isOffsetNonZero}
              title={isOffsetNonZero ? 'Reset offset to 0.0s' : 'Lyrics timing offset'}
              aria-label={`Timing offset ${formatOffset(offsetSec)}. Click to reset`}
              className={`inline-flex min-h-[34px] min-w-[60px] items-center justify-center gap-1 rounded-md px-2 font-mono text-xs tabular-nums transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 ${
                isOffsetNonZero
                  ? 'text-amber-300 hover:bg-amber-500/15'
                  : 'cursor-default text-zinc-400'
              }`}
            >
              <span>{formatOffset(offsetSec)}</span>
              {isOffsetNonZero && <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => onAdjustOffset(0.5)}
              title="Advance lyrics by 0.5s"
              aria-label="Increase lyrics offset by 0.5 seconds"
              className="min-h-[34px] rounded-md px-2.5 font-mono text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1"
            >
              +0.5s
            </button>
          </div>

          {isTheater && (
            <button
              type="button"
              onClick={onExitTheater}
              aria-label="Exit theater mode"
              className="ml-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.16] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Exit Theater</span>
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
