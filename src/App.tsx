/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionPanel } from './components/ConnectionPanel';
import { DropOverlay } from './components/DropOverlay';
import { Header } from './components/Header';
import { LyricsStage } from './components/LyricsStage';
import { NowPlayingBar } from './components/NowPlayingBar';
import { SearchDrawer } from './components/SearchDrawer';
import { VideoLayer } from './components/VideoLayer';
import { useVlcPolling } from './hooks/useVlcPolling';
import type { BridgeSettings, LrclibTrack, LyricsData, VideoFit, VideoMode } from './types/lyrics';
import { autoFindLyrics, searchLrclib } from './utils/lrclib';
import { buildLyricsFromLocalFile, buildLyricsFromLrclib, formatOffset } from './utils/lrcParser';
import { cleanTrackInfo, getTrackKey } from './utils/trackCleaner';
import { getSavedTrack, saveTrackLyrics, saveTrackOffset } from './utils/trackMemory';

const DEFAULT_BRIDGE_URL = 'http://localhost:3006/status';
const SETTINGS_STORAGE_KEY = 'cueline.bridgeSettings.v1';
const VIDEO_MODE_STORAGE_KEY = 'cueline.videoMode.v1';
const VIDEO_FIT_STORAGE_KEY = 'cueline.videoFit.v1';

function loadSavedVideoMode(): VideoMode {
  try {
    const raw = window.localStorage.getItem(VIDEO_MODE_STORAGE_KEY);
    if (raw === 'backdrop' || raw === 'split' || raw === 'off') return raw;
    return 'off';
  } catch {
    return 'off';
  }
}

function loadSavedVideoFit(): VideoFit {
  try {
    const raw = window.localStorage.getItem(VIDEO_FIT_STORAGE_KEY);
    if (raw === 'contain' || raw === 'cover') return raw;
    return 'cover';
  } catch {
    return 'cover';
  }
}

function loadSavedSettings(): BridgeSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { bridgeUrl: DEFAULT_BRIDGE_URL, vlcPassword: '' };
    const parsed = JSON.parse(raw) as Partial<BridgeSettings>;
    return {
      bridgeUrl: typeof parsed.bridgeUrl === 'string' && parsed.bridgeUrl.trim() ? parsed.bridgeUrl : DEFAULT_BRIDGE_URL,
      vlcPassword: typeof parsed.vlcPassword === 'string' ? parsed.vlcPassword : '',
    };
  } catch {
    return { bridgeUrl: DEFAULT_BRIDGE_URL, vlcPassword: '' };
  }
}

export default function App() {
  const [settings, setSettings] = useState<BridgeSettings>(() => loadSavedSettings());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isTheater, setIsTheater] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoMode>(() => loadSavedVideoMode());
  const [videoFit, setVideoFit] = useState<VideoFit>(() => loadSavedVideoFit());

  const [lyrics, setLyrics] = useState<LyricsData | null>(null);
  const [autoResults, setAutoResults] = useState<LrclibTrack[]>([]);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offsetSec, setOffsetSec] = useState(0);
  const [isSavedMatch, setIsSavedMatch] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);
  const lastFetchedTrackKeyRef = useRef<string>('');
  const noticeTimerRef = useRef<number | undefined>(undefined);

  const { status, connectionState, displayTime, errorMessage, retryNow } = useVlcPolling(
    settings.bridgeUrl,
    settings.vlcPassword
  );

  const cleanedTrack = useMemo(() => cleanTrackInfo(status), [status]);
  const trackKey = useMemo(() => getTrackKey(status), [status]);
  const hasTrack = Boolean(trackKey);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== undefined) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== undefined) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Restore saved lyrics/offset or automatically fetch lyrics when the playing track changes
  useEffect(() => {
    if (!trackKey || trackKey === lastFetchedTrackKeyRef.current) return;
    lastFetchedTrackKeyRef.current = trackKey;

    const saved = getSavedTrack(trackKey);
    const restoredOffset = typeof saved?.offsetSec === 'number' ? saved.offsetSec : 0;
    setOffsetSec(restoredOffset);
    setLoadError(null);
    setAutoResults([]);

    // If user previously picked a lyrics match or loaded a local file for this video, restore it immediately
    if (saved?.lyrics) {
      setLyrics(saved.lyrics);
      setIsSavedMatch(true);
      setIsLoadingLyrics(false);
      return;
    }

    setIsSavedMatch(false);
    const controller = new AbortController();
    setIsLoadingLyrics(true);

    const runLookup = async () => {
      try {
        const { bestMatch, alternatives } = await autoFindLyrics(
          cleanedTrack.title,
          cleanedTrack.artist,
          status?.duration ?? 0,
          controller.signal
        );

        if (controller.signal.aborted) return;
        setAutoResults(alternatives);

        if (bestMatch) {
          setLyrics(buildLyricsFromLrclib(bestMatch));
          setLoadError(null);
        } else {
          setLyrics(null);
          setLoadError('No matching lyrics found on lrclib.net. Try manual search or drop a local file.');
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setLyrics(null);
        setLoadError('Unable to reach lrclib.net right now. You can retry via Search or load a local file.');
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingLyrics(false);
        }
      }
    };

    void runLookup();
    return () => controller.abort();
  }, [trackKey, cleanedTrack.title, cleanedTrack.artist, status?.duration]);

  // Persist bridge settings
  const handleSaveSettings = useCallback(
    (bridgeUrl: string, vlcPassword: string) => {
      const next: BridgeSettings = { bridgeUrl: bridgeUrl.trim() || DEFAULT_BRIDGE_URL, vlcPassword };
      setSettings(next);
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      showNotice('Bridge settings saved');
      setIsSettingsOpen(false);
    },
    [showNotice]
  );

  const handleChangeVideoMode = useCallback(
    (nextMode: VideoMode) => {
      setVideoMode(nextMode);
      try {
        window.localStorage.setItem(VIDEO_MODE_STORAGE_KEY, nextMode);
      } catch {
        // Ignore storage errors
      }
      if (nextMode === 'off') showNotice('Video hidden');
      else if (nextMode === 'backdrop') showNotice('Video behind lyrics');
      else showNotice('Video side by side');
    },
    [showNotice]
  );

  const handleChangeVideoFit = useCallback(
    (nextFit: VideoFit) => {
      setVideoFit(nextFit);
      try {
        window.localStorage.setItem(VIDEO_FIT_STORAGE_KEY, nextFit);
      } catch {
        // Ignore storage errors
      }
      showNotice(nextFit === 'contain' ? 'Background: original aspect ratio' : 'Background: fill screen');
    },
    [showNotice]
  );

  // Manual search via lrclib.net
  const handleManualSearch = useCallback(async (query: string) => {
    return searchLrclib(query);
  }, []);

  const handleSelectSearchResult = useCallback(
    (track: LrclibTrack) => {
      const built = buildLyricsFromLrclib(track);
      setLyrics(built);
      setLoadError(null);
      setOffsetSec(0);
      if (trackKey) {
        saveTrackLyrics(trackKey, built);
        saveTrackOffset(trackKey, 0);
        setIsSavedMatch(true);
        showNotice(`Saved lyrics for ${track.trackName}`);
      } else {
        setIsSavedMatch(false);
        showNotice(`Loaded lyrics for ${track.trackName}`);
      }
    },
    [trackKey, showNotice]
  );

  // Load local .lrc or .txt file
  const handleLoadFile = useCallback(
    async (file: File) => {
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.lrc') && !lowerName.endsWith('.txt')) {
        showNotice('Please choose a .lrc or .txt file');
        return;
      }

      try {
        const content = await file.text();
        if (!content.trim()) {
          showNotice('That file is empty');
          return;
        }
        const parsed = buildLyricsFromLocalFile(
          file.name,
          content,
          hasTrack ? cleanedTrack.title : undefined,
          hasTrack ? cleanedTrack.artist : undefined
        );
        setLyrics(parsed);
        setLoadError(null);
        setOffsetSec(0);
        if (trackKey) {
          saveTrackLyrics(trackKey, parsed);
          saveTrackOffset(trackKey, 0);
          setIsSavedMatch(true);
          showNotice(`Saved ${file.name} for this video`);
        } else {
          setIsSavedMatch(false);
          showNotice(`Loaded ${file.name}`);
        }
      } catch {
        showNotice('Could not read the selected file');
      }
    },
    [hasTrack, trackKey, cleanedTrack.title, cleanedTrack.artist, showNotice]
  );

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleLoadFile(file);
    }
    event.target.value = '';
  };

  // Drag-and-drop listeners across the whole viewport
  useEffect(() => {
    const hasFiles = (event: DragEvent) =>
      Boolean(event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files'));

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragCounterRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) {
        void handleLoadFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleLoadFile]);

  // Offset adjustments (persisted per track)
  const handleAdjustOffset = useCallback(
    (delta: number) => {
      setOffsetSec((prev) => {
        const next = Math.round((prev + delta) * 10) / 10;
        if (trackKey) saveTrackOffset(trackKey, next);
        return next;
      });
    },
    [trackKey]
  );

  const handleResetOffset = useCallback(() => {
    setOffsetSec(0);
    if (trackKey) saveTrackOffset(trackKey, 0);
    showNotice('Timing offset reset');
  }, [trackKey, showNotice]);

  const handleSyncLineToCurrentTime = useCallback(
    (lineTime: number) => {
      const embedded = lyrics?.embeddedOffsetSec ?? 0;
      const nextOffset = Math.round((lineTime - displayTime - embedded) * 10) / 10;
      setOffsetSec(nextOffset);
      if (trackKey) saveTrackOffset(trackKey, nextOffset);
      showNotice(`Synced · Offset ${formatOffset(nextOffset)} saved`);
    },
    [displayTime, lyrics?.embeddedOffsetSec, trackKey, showNotice]
  );

  // Theater / Fullscreen mode
  const enterTheater = useCallback(() => {
    setIsTheater(true);
    setIsSettingsOpen(false);
    setIsSearchOpen(false);
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        // Iframe or browser policy may disallow native fullscreen; UI theater mode remains active
      });
    }
  }, []);

  const exitTheater = useCallback(() => {
    setIsTheater(false);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {
        // Ignore exit error
      });
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsTheater(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (event.key === 'Escape') {
        if (isSearchOpen) {
          setIsSearchOpen(false);
        } else if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else if (isTheater) {
          exitTheater();
        }
        return;
      }

      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === '[' || event.key === 'ArrowLeft') {
        event.preventDefault();
        handleAdjustOffset(-0.5);
      } else if (event.key === ']' || event.key === 'ArrowRight') {
        event.preventDefault();
        handleAdjustOffset(0.5);
      } else if (event.key === '0' || event.key.toLowerCase() === 'r') {
        event.preventDefault();
        handleResetOffset();
      } else if (event.key.toLowerCase() === 't' || event.key.toLowerCase() === 'f') {
        event.preventDefault();
        if (isTheater) exitTheater();
        else enterTheater();
      } else if (event.key.toLowerCase() === 's' || event.key === '/') {
        event.preventDefault();
        if (!isTheater) {
          setIsSearchOpen((prev) => !prev);
          setIsSettingsOpen(false);
        }
      } else if (event.key.toLowerCase() === 'v') {
        event.preventDefault();
        const next: VideoMode =
          videoMode === 'off' ? 'backdrop' : videoMode === 'backdrop' ? 'split' : 'off';
        handleChangeVideoMode(next);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isSearchOpen,
    isSettingsOpen,
    isTheater,
    videoMode,
    handleAdjustOffset,
    handleResetOffset,
    handleChangeVideoMode,
    enterTheater,
    exitTheater,
  ]);

  const effectiveTime = displayTime + offsetSec + (lyrics?.embeddedOffsetSec ?? 0);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#0a0b0e] text-zinc-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {videoMode === 'backdrop' && (
        <VideoLayer
          videoUrl={status?.videoUrl}
          currentTime={displayTime}
          connectionState={connectionState}
          mode="backdrop"
          fit={videoFit}
          isTheater={isTheater}
        />
      )}

      {!isTheater && (
        <>
          <Header
            connectionState={connectionState}
            videoMode={videoMode}
            videoFit={videoFit}
            hasVideoStream={Boolean(status?.videoUrl)}
            isSettingsOpen={isSettingsOpen}
            isSearchOpen={isSearchOpen}
            onChangeVideoMode={handleChangeVideoMode}
            onChangeVideoFit={handleChangeVideoFit}
            onToggleSettings={() => {
              setIsSettingsOpen((prev) => !prev);
              setIsSearchOpen(false);
            }}
            onToggleSearch={() => {
              setIsSearchOpen((prev) => !prev);
              setIsSettingsOpen(false);
            }}
            onTriggerUpload={handleTriggerUpload}
            onEnterTheater={enterTheater}
          />

          <ConnectionPanel
            isOpen={isSettingsOpen}
            bridgeUrl={settings.bridgeUrl}
            vlcPassword={settings.vlcPassword}
            connectionState={connectionState}
            errorMessage={errorMessage}
            onSave={handleSaveSettings}
            onRetry={retryNow}
            onClose={() => setIsSettingsOpen(false)}
          />
        </>
      )}

      <div
        className={`relative z-10 flex min-h-0 flex-1 overflow-hidden ${
          videoMode === 'split'
            ? 'flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]'
            : 'flex-col'
        }`}
      >
        {videoMode === 'split' && (
          <VideoLayer
            videoUrl={status?.videoUrl}
            currentTime={displayTime}
            connectionState={connectionState}
            mode="split"
            isTheater={isTheater}
          />
        )}

        <LyricsStage
          lyrics={lyrics}
          effectiveTime={effectiveTime}
          currentTime={displayTime}
          isLoading={isLoadingLyrics}
          loadError={loadError}
          connectionState={connectionState}
          hasTrack={hasTrack}
          trackTitle={cleanedTrack.title}
          trackArtist={cleanedTrack.artist}
          isTheater={isTheater}
          onSyncLineToCurrentTime={handleSyncLineToCurrentTime}
          onOpenSearch={() => {
            setIsSearchOpen(true);
            setIsSettingsOpen(false);
          }}
          onTriggerUpload={handleTriggerUpload}
          onOpenSettings={() => {
            setIsSettingsOpen(true);
            setIsSearchOpen(false);
          }}
        />
      </div>

      <NowPlayingBar
        title={hasTrack ? cleanedTrack.title : ''}
        artist={hasTrack ? cleanedTrack.artist : ''}
        rawLabel={cleanedTrack.rawLabel}
        currentTime={displayTime}
        duration={status?.duration ?? lyrics?.duration ?? 0}
        offsetSec={offsetSec}
        connectionState={connectionState}
        lyrics={lyrics}
        isSavedMatch={isSavedMatch}
        isTheater={isTheater}
        onAdjustOffset={handleAdjustOffset}
        onResetOffset={handleResetOffset}
        onExitTheater={exitTheater}
      />

      <SearchDrawer
        isOpen={isSearchOpen && !isTheater}
        initialQuery={cleanedTrack.query || cleanedTrack.title}
        autoResults={autoResults}
        selectedLyricsId={lyrics?.id ?? null}
        onSearch={handleManualSearch}
        onSelectResult={handleSelectSearchResult}
        onClose={() => setIsSearchOpen(false)}
      />

      <DropOverlay visible={isDraggingFile} />

      {/* Quiet transient toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-18 z-50 -translate-x-1/2 rounded-lg border border-white/[0.1] bg-[#161921]/95 px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl backdrop-blur-md"
        >
          {notice}
        </div>
      )}
    </div>
  );
}
