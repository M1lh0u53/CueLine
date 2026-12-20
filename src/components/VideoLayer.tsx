import { useEffect, useRef, useState } from 'react';
import { Film, VolumeX } from 'lucide-react';
import type { ConnectionState, VideoFit, VideoMode } from '../types/lyrics';

interface VideoLayerProps {
  videoUrl?: string;
  currentTime: number;
  connectionState: ConnectionState;
  mode: Exclude<VideoMode, 'off'>;
  fit?: VideoFit;
  isTheater: boolean;
}

const SYNC_DRIFT_THRESHOLD_SEC = 0.95;

export function VideoLayer({
  videoUrl,
  currentTime,
  connectionState,
  mode,
  fit = 'cover',
  isTheater,
}: VideoLayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const currentTimeRef = useRef(currentTime);
  const [hasError, setHasError] = useState(false);
  const [isReady, setIsReady] = useState(false);

  currentTimeRef.current = currentTime;

  // Reset error/ready state whenever the active video URL changes
  useEffect(() => {
    setHasError(false);
    setIsReady(false);
  }, [videoUrl]);

  // Keep muted video play/pause state locked to VLC
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl || hasError) return;

    if (connectionState === 'connected') {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay interruption while loading or switching tracks
        });
      }
    } else {
      video.pause();
    }
  }, [connectionState, videoUrl, isReady, hasError]);

  // Keep video playback timestamp synchronized with VLC (without micro-stutter)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl || !isReady || hasError) return;

    const drift = Math.abs(video.currentTime - currentTime);
    if (drift > SYNC_DRIFT_THRESHOLD_SEC) {
      try {
        video.currentTime = Math.max(0, currentTime);
      } catch {
        // Ignore transient InvalidStateError before media metadata completes
      }
    }
  }, [currentTime, videoUrl, isReady, hasError]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (video && Number.isFinite(currentTimeRef.current) && currentTimeRef.current > 0) {
      try {
        video.currentTime = currentTimeRef.current;
      } catch {
        // Ignore transient seek errors
      }
    }
    setIsReady(true);
  };

  // Backdrop mode: sits quietly behind the lyrics stage
  if (mode === 'backdrop') {
    if (!videoUrl || hasError || connectionState === 'disconnected') {
      return null;
    }

    return (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0a0b0e]">
        <video
          key={videoUrl}
          ref={videoRef}
          src={videoUrl}
          muted
          playsInline
          preload="auto"
          crossOrigin="anonymous"
          onLoadedMetadata={handleLoadedMetadata}
          onError={() => setHasError(true)}
          className={`h-full w-full transition-opacity duration-700 ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } ${isReady ? 'opacity-45' : 'opacity-0'}`}
        />
        {/* Measured dark contrast scrim + soft vignette so lyrics remain crisp and high-contrast */}
        <div className="absolute inset-0 bg-[#0a0b0e]/55" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,11,14,0.2)_0%,rgba(10,11,14,0.82)_100%)]" />
      </div>
    );
  }

  // Split (side-by-side) mode
  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center overflow-hidden border-b border-white/[0.07] bg-black/40 lg:border-b-0 lg:border-r ${
        isTheater ? 'p-4 lg:p-6' : 'p-4 sm:p-6 lg:p-8'
      }`}
    >
      {videoUrl && !hasError && connectionState !== 'disconnected' ? (
        <div className="relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-black shadow-2xl">
          <video
            key={videoUrl}
            ref={videoRef}
            src={videoUrl}
            muted
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            onLoadedMetadata={handleLoadedMetadata}
            onError={() => setHasError(true)}
            className={`aspect-video max-h-[34vh] w-full object-contain transition-opacity duration-300 lg:max-h-[72vh] ${
              isReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {!isTheater && (
            <div className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[11px] font-medium text-zinc-300 backdrop-blur-sm">
              <VolumeX className="h-3 w-3 text-zinc-400" aria-hidden="true" />
              Audio via VLC
            </div>
          )}
        </div>
      ) : (
        <div className="flex aspect-video max-h-[30vh] w-full max-w-xl flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#111318]/80 px-6 py-8 text-center lg:max-h-[55vh]">
          <Film className="mb-3 h-7 w-7 text-zinc-500" aria-hidden="true" />
          <p className="font-display text-sm font-semibold text-zinc-200">
            {hasError
              ? 'Video format not supported in Chrome'
              : connectionState === 'disconnected'
                ? 'Waiting for VLC bridge'
                : 'No video stream from bridge yet'}
          </p>
          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-500">
            {hasError
              ? 'Some .mkv codecs cannot decode in browsers, while .mp4 and .webm play smoothly.'
              : 'Update vlc-bridge.mjs with the /video route to mirror the playing VLC clip here.'}
          </p>
        </div>
      )}
    </div>
  );
}
