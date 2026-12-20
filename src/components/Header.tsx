import { useEffect, useRef, useState } from 'react';
import { Check, Film, Maximize2, Search, SlidersHorizontal, Upload } from 'lucide-react';
import type { ConnectionState, VideoFit, VideoMode } from '../types/lyrics';

interface HeaderProps {
  connectionState: ConnectionState;
  videoMode: VideoMode;
  videoFit: VideoFit;
  hasVideoStream: boolean;
  isSettingsOpen: boolean;
  isSearchOpen: boolean;
  onChangeVideoMode: (mode: VideoMode) => void;
  onChangeVideoFit: (fit: VideoFit) => void;
  onToggleSettings: () => void;
  onToggleSearch: () => void;
  onTriggerUpload: () => void;
  onEnterTheater: () => void;
}

const STATUS_META: Record<ConnectionState, { label: string; dotClass: string; textClass: string }> = {
  connected: {
    label: 'Connected',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
  },
  paused: {
    label: 'Paused',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
  disconnected: {
    label: 'Disconnected',
    dotClass: 'bg-zinc-500',
    textClass: 'text-zinc-400',
  },
};

const VIDEO_OPTIONS: { mode: VideoMode; label: string; description: string }[] = [
  { mode: 'off', label: 'Off', description: 'Lyrics only' },
  { mode: 'backdrop', label: 'Behind lyrics', description: 'Dimmed background video' },
  { mode: 'split', label: 'Side by side', description: 'Video left, lyrics right' },
];

export function Header({
  connectionState,
  videoMode,
  videoFit,
  hasVideoStream,
  isSettingsOpen,
  isSearchOpen,
  onChangeVideoMode,
  onChangeVideoFit,
  onToggleSettings,
  onToggleSearch,
  onTriggerUpload,
  onEnterTheater,
}: HeaderProps) {
  const status = STATUS_META[connectionState];
  const [isVideoMenuOpen, setIsVideoMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isVideoMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsVideoMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsVideoMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isVideoMenuOpen]);

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0a0b0e]/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      {/* Left: Brand wordmark */}
      <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
        CueLine
      </span>

      {/* Center: Live VLC connection status + settings toggle */}
      <button
        type="button"
        onClick={onToggleSettings}
        aria-expanded={isSettingsOpen}
        aria-label={`VLC status: ${status.label}. Toggle bridge settings`}
        className={`flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isSettingsOpen
            ? 'bg-white/[0.08] text-white'
            : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
        }`}
      >
        <span className={`h-2 w-2 rounded-full shrink-0 ${status.dotClass}`} aria-hidden="true" />
        <span className={status.textClass}>{status.label}</span>
        <span className="hidden text-zinc-600 sm:inline" aria-hidden="true">
          ·
        </span>
        <span className="hidden items-center gap-1.5 text-zinc-400 sm:inline-flex">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Bridge
        </span>
      </button>

      {/* Right: Functional actions */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Video mode popover */}
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsVideoMenuOpen((prev) => !prev)}
            aria-expanded={isVideoMenuOpen}
            aria-haspopup="menu"
            aria-label={`Video mode: ${videoMode}`}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 ${
              videoMode !== 'off'
                ? 'bg-amber-500/15 text-amber-300'
                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Film className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Video</span>
          </button>

          {isVideoMenuOpen && (
            <div
              role="menu"
              aria-label="Video display mode"
              className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 rounded-xl border border-white/[0.1] bg-[#12151c] p-1.5 shadow-2xl"
            >
              {VIDEO_OPTIONS.map((option) => {
                const isSelected = videoMode === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      onChangeVideoMode(option.mode);
                      setIsVideoMenuOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-amber-500/15 text-amber-200'
                        : 'text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold leading-tight">{option.label}</p>
                      <p className="mt-0.5 text-[11px] text-zinc-400">{option.description}</p>
                    </div>
                    {isSelected && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />}
                  </button>
                );
              })}

              {videoMode === 'backdrop' && (
                <div className="mt-1.5 border-t border-white/[0.07] px-2 pt-2 pb-1">
                  <p className="mb-1.5 px-1 text-[11px] font-medium text-zinc-400">
                    Background framing
                  </p>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0a0b0e] p-1">
                    <button
                      type="button"
                      onClick={() => onChangeVideoFit('cover')}
                      aria-pressed={videoFit === 'cover'}
                      className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        videoFit === 'cover'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Fill screen
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeVideoFit('contain')}
                      aria-pressed={videoFit === 'contain'}
                      className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        videoFit === 'contain'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Original ratio
                    </button>
                  </div>
                </div>
              )}

              {!hasVideoStream && (
                <p className="mt-1 border-t border-white/[0.07] px-3 pt-2 pb-1 text-[11px] leading-snug text-zinc-500">
                  Needs the updated <span className="font-mono text-zinc-400">vlc-bridge.mjs</span> with{' '}
                  <span className="font-mono text-zinc-400">/video</span>.
                </p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleSearch}
          aria-expanded={isSearchOpen}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isSearchOpen
              ? 'bg-amber-500/15 text-amber-300'
              : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
          }`}
          aria-label="Search lyrics"
        >
          <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
        </button>

        <button
          type="button"
          onClick={onTriggerUpload}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0 sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-label="Upload local lyrics file"
        >
          <Upload className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Load File</span>
        </button>

        <button
          type="button"
          onClick={onEnterTheater}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-amber-500 hover:text-zinc-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-label="Enter theater fullscreen mode"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Theater</span>
        </button>
      </div>
    </header>
  );
}
