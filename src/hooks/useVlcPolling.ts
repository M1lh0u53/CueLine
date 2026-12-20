import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionState, VlcStatus } from '../types/lyrics';

interface UseVlcPollingResult {
  status: VlcStatus | null;
  connectionState: ConnectionState;
  displayTime: number;
  errorMessage: string | null;
  retryNow: () => void;
}

const POLL_INTERVAL_MS = 500;
const REQUEST_TIMEOUT_MS = 2500;
const MAX_CONSECUTIVE_FAILURES = 3;

function normalizeStatus(raw: unknown): VlcStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const currentTime = Number(obj.currentTime);
  const duration = Number(obj.duration);

  return {
    isPlaying: Boolean(obj.isPlaying),
    title: typeof obj.title === 'string' ? obj.title : '',
    artist: typeof obj.artist === 'string' ? obj.artist : '',
    currentTime: Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0,
    duration: Number.isFinite(duration) && duration >= 0 ? duration : 0,
    filename: typeof obj.filename === 'string' ? obj.filename : '',
    videoUrl: typeof obj.videoUrl === 'string' && obj.videoUrl.trim() ? obj.videoUrl.trim() : undefined,
  };
}

function getRawTrackId(s: VlcStatus): string {
  return `${s.filename}||${s.artist}||${s.title}`;
}

export function useVlcPolling(bridgeUrl: string, vlcPassword: string): UseVlcPollingResult {
  const [status, setStatus] = useState<VlcStatus | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [displayTime, setDisplayTime] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const consecutiveFailuresRef = useRef(0);
  const anchorRef = useRef<{
    clockTime: number;
    anchorTimestamp: number;
    lastRawTime: number;
    isPlaying: boolean;
    duration: number;
    trackId: string;
  }>({
    clockTime: 0,
    anchorTimestamp: performance.now(),
    lastRawTime: -1,
    isPlaying: false,
    duration: 0,
    trackId: '',
  });

  const markFailure = useCallback((message: string, immediate = false) => {
    consecutiveFailuresRef.current += 1;
    if (immediate || consecutiveFailuresRef.current >= MAX_CONSECUTIVE_FAILURES) {
      setConnectionState('disconnected');
      setErrorMessage(message);
      anchorRef.current.isPlaying = false;
    }
  }, []);

  const pollOnce = useCallback(
    async (signal?: AbortSignal) => {
      const trimmedUrl = bridgeUrl.trim();
      if (!trimmedUrl) {
        markFailure('Enter a VLC bridge URL to start polling.', true);
        return;
      }

      const timeoutController = new AbortController();
      const timeoutId = window.setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS);

      const onOuterAbort = () => timeoutController.abort();
      signal?.addEventListener('abort', onOuterAbort);

      try {
        const headers: Record<string, string> = {};
        if (vlcPassword.trim()) {
          const encoded = btoa(`:${vlcPassword}`);
          headers['Authorization'] = `Basic ${encoded}`;
        }

        const response = await fetch(trimmedUrl, {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: timeoutController.signal,
        });

        if (response.status === 401 || response.status === 403) {
          markFailure('Authentication failed. Check your VLC password.', true);
          return;
        }

        if (!response.ok) {
          markFailure(`Bridge returned HTTP ${response.status}.`);
          return;
        }

        const json = (await response.json()) as unknown;
        const normalized = normalizeStatus(json);
        if (!normalized) {
          markFailure('Unexpected JSON response from bridge.');
          return;
        }

        consecutiveFailuresRef.current = 0;
        setStatus(normalized);
        setConnectionState(normalized.isPlaying ? 'connected' : 'paused');
        setErrorMessage(null);

        const now = performance.now();
        const prev = anchorRef.current;
        const trackId = getRawTrackId(normalized);
        const isTrackChanged = trackId !== prev.trackId;
        const projected = prev.isPlaying
          ? prev.clockTime + (now - prev.anchorTimestamp) / 1000
          : prev.clockTime;

        const clamp = (val: number) =>
          normalized.duration > 0 ? Math.min(Math.max(0, val), normalized.duration) : Math.max(0, val);

        let nextClockTime: number;
        let shouldSnapDisplay = false;

        if (isTrackChanged || prev.lastRawTime < 0) {
          // Brand new track or very first poll
          nextClockTime = clamp(normalized.currentTime);
          shouldSnapDisplay = true;
        } else if (!normalized.isPlaying) {
          // Paused: hold projected fractional time unless user seeked while paused
          const rawChanged = Math.abs(normalized.currentTime - prev.lastRawTime) > 0.05;
          const farFromProjected = Math.abs(normalized.currentTime - projected) > 1.25;
          if (rawChanged || farFromProjected) {
            nextClockTime = clamp(normalized.currentTime);
            shouldSnapDisplay = true;
          } else {
            nextClockTime = clamp(projected);
          }
        } else {
          // Playing: VLC HTTP API reports integer seconds (floor(actualTime)),
          // so never snap backward when projected time is simply ahead within the same second.
          const isBackwardSeek =
            normalized.currentTime < prev.lastRawTime - 0.5 ||
            projected - normalized.currentTime > 1.85;
          const isForwardSeek = normalized.currentTime - projected > 1.1;

          if (isBackwardSeek || isForwardSeek) {
            nextClockTime = clamp(normalized.currentTime);
            shouldSnapDisplay = true;
          } else {
            // Smooth monotonic progression: if VLC's integer second ticked ahead of our clock,
            // nudge forward to match; otherwise keep gliding smoothly without replaying lines.
            const maxAllowed = normalized.currentTime + 1.05;
            if (normalized.currentTime > projected) {
              nextClockTime = clamp(normalized.currentTime);
            } else if (projected > maxAllowed) {
              // Gentle ceiling hold if VLC momentarily stalls mid-second without jumping back
              nextClockTime = clamp(prev.clockTime + (now - prev.anchorTimestamp) / 1000 * 0.25);
            } else {
              nextClockTime = clamp(projected);
            }
          }
        }

        anchorRef.current = {
          clockTime: nextClockTime,
          anchorTimestamp: now,
          lastRawTime: normalized.currentTime,
          isPlaying: normalized.isPlaying,
          duration: normalized.duration,
          trackId,
        };

        if (shouldSnapDisplay || !normalized.isPlaying) {
          setDisplayTime(nextClockTime);
        }
      } catch (err) {
        if (signal?.aborted) return;
        const errorName = (err as Error)?.name;
        if (errorName === 'AbortError') {
          markFailure('Connection timed out waiting for bridge.');
        } else {
          markFailure('Unable to reach bridge URL.');
        }
      } finally {
        window.clearTimeout(timeoutId);
        signal?.removeEventListener('abort', onOuterAbort);
      }
    },
    [bridgeUrl, vlcPassword, markFailure]
  );

  useEffect(() => {
    const controller = new AbortController();
    let timerId: number | undefined;
    let active = true;

    const scheduleNext = () => {
      if (!active) return;
      timerId = window.setTimeout(async () => {
        await pollOnce(controller.signal);
        scheduleNext();
      }, POLL_INTERVAL_MS);
    };

    void pollOnce(controller.signal).then(() => {
      scheduleNext();
    });

    return () => {
      active = false;
      controller.abort();
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [pollOnce]);

  // Smooth 60fps monotonic playback interpolation between 500ms polls
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const anchor = anchorRef.current;
      if (anchor.isPlaying && connectionState === 'connected') {
        const elapsed = (performance.now() - anchor.anchorTimestamp) / 1000;
        const next = anchor.clockTime + elapsed;
        // Softly cap at lastRawTime + 1.4s if VLC hangs unexpectedly, without ever moving backward
        const softCap = anchor.lastRawTime >= 0 ? anchor.lastRawTime + 1.4 : next;
        const bounded = Math.min(next, softCap);
        const clamped = anchor.duration > 0 ? Math.min(bounded, anchor.duration) : bounded;
        setDisplayTime((prev) => (clamped >= prev ? clamped : prev));
      }
      rafId = window.requestAnimationFrame(tick);
    };

    if (connectionState === 'connected') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [connectionState]);

  const retryNow = useCallback(() => {
    void pollOnce();
  }, [pollOnce]);

  return {
    status,
    connectionState,
    displayTime,
    errorMessage,
    retryNow,
  };
}
