import { Upload } from 'lucide-react';

interface DropOverlayProps {
  visible: boolean;
}

export function DropOverlay({ visible }: DropOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0a0b0e]/85 p-6 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="flex w-full max-w-md flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-400/70 bg-[#111318]/90 px-8 py-12 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
          <Upload className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="font-display text-lg font-semibold text-white">Drop lyrics file to load</p>
        <p className="mt-1.5 text-sm text-zinc-400">Supports synced .lrc and plain .txt files</p>
      </div>
    </div>
  );
}
