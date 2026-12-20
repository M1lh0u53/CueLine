import { useEffect, useState } from 'react';
import { Eye, EyeOff, RefreshCw, X } from 'lucide-react';
import type { ConnectionState } from '../types/lyrics';

interface ConnectionPanelProps {
  isOpen: boolean;
  bridgeUrl: string;
  vlcPassword: string;
  connectionState: ConnectionState;
  errorMessage: string | null;
  onSave: (bridgeUrl: string, vlcPassword: string) => void;
  onRetry: () => void;
  onClose: () => void;
}

const DEFAULT_BRIDGE_URL = 'http://localhost:3006/status';

export function ConnectionPanel({
  isOpen,
  bridgeUrl,
  vlcPassword,
  connectionState,
  errorMessage,
  onSave,
  onRetry,
  onClose,
}: ConnectionPanelProps) {
  const [draftUrl, setDraftUrl] = useState(bridgeUrl);
  const [draftPassword, setDraftPassword] = useState(vlcPassword);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setDraftUrl(bridgeUrl);
    setDraftPassword(vlcPassword);
  }, [bridgeUrl, vlcPassword, isOpen]);

  if (!isOpen) return null;

  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isHttpTarget = /^http:\/\//i.test(draftUrl.trim());
  const isNonLocalhostHttp =
    isHttpTarget && !/^http:\/\/(localhost|127\.0\.0\.1|\[\:\:1\])(?::|\/|$)/i.test(draftUrl.trim());

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = draftUrl.trim() || DEFAULT_BRIDGE_URL;
    onSave(cleaned, draftPassword);
  };

  return (
    <section
      aria-label="VLC Bridge Connection Settings"
      className="relative z-20 shrink-0 border-b border-white/[0.08] bg-[#111318] px-4 py-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-5xl">
        <div className="mb-3 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-white">VLC Bridge Connection</h2>
            <p className="text-xs text-zinc-400">
              Polled every 500ms · Expected JSON fields:{' '}
              <span className="font-mono text-zinc-300">
                isPlaying, title, artist, currentTime, duration, filename
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label="Close bridge settings"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-6">
            <label htmlFor="bridge-url-input" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Bridge URL
            </label>
            <input
              id="bridge-url-input"
              type="url"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder={DEFAULT_BRIDGE_URL}
              className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0a0b0e] px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="vlc-password-input" className="mb-1.5 block text-xs font-medium text-zinc-300">
              VLC Password <span className="font-normal text-zinc-500">(optional)</span>
            </label>
            <div className="relative">
              <input
                id="vlc-password-input"
                type={showPassword ? 'text' : 'password'}
                value={draftPassword}
                onChange={(e) => setDraftPassword(e.target.value)}
                placeholder="Blank if none"
                autoComplete="off"
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#0a0b0e] pl-3 pr-9 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 transition-colors hover:text-zinc-200"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:col-span-3">
            <button
              type="submit"
              className="h-10 flex-1 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] text-zinc-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
              aria-label="Retry connection now"
              title="Retry now"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>

        {(connectionState === 'disconnected' && errorMessage) || (isHttpsPage && isNonLocalhostHttp) ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
            {connectionState === 'disconnected' && errorMessage && (
              <span className="text-amber-300/90">{errorMessage}</span>
            )}
            {isHttpsPage && isNonLocalhostHttp && (
              <span>
                Note: Browsers block plain HTTP requests to LAN IPs from HTTPS pages. Use{' '}
                <span className="font-mono text-zinc-300">localhost</span> or HTTPS for the bridge URL.
              </span>
            )}
            {connectionState === 'disconnected' && !isNonLocalhostHttp && (
              <span>Ensure your local bridge enables CORS for this origin.</span>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
