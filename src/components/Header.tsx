import { useEffect } from 'react';
import { formatEditionTag } from '../utils/dailyGenerator';
import {
  BrandCrosshairIcon,
  HelpPixelIcon,
  ResetPixelIcon,
  SoundPixelIcon,
} from './PixelIcons';

interface HeaderProps {
  mode: 'daily' | 'practice';
  editionNumber: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenRules: () => void;
  onReturnToDaily?: () => void;
  onDevReset?: () => void;
}

/* Sticky top bar attaching cleanly to the viewport on scroll with 40x40px tap targets */
export function Header({
  mode,
  editionNumber,
  muted,
  onToggleMute,
  onOpenRules,
  onReturnToDaily,
  onDevReset,
}: HeaderProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        onToggleMute();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onToggleMute]);

  const tagLabel =
    mode === 'daily' ? formatEditionTag(editionNumber) : 'PRACTICE';

  return (
    <header className="sticky top-0 z-30 w-full bg-[var(--bg-canvas)]/95 border-b-2 border-[var(--border-pixel)]">
      <div className="w-full max-w-[1040px] mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BrandCrosshairIcon className="w-5 h-5 shrink-0 text-[var(--text-primary)]" />
          <span className="text-xs sm:text-sm tracking-wider text-[var(--text-primary)] truncate">
            SWEET SPOT
          </span>
          <span className="px-2 py-0.5 text-[11px] tabular-nums bg-[var(--bg-elevated)] border border-[var(--border-pixel)] text-[var(--cat-accent)]">
            {tagLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mode === 'practice' && onReturnToDaily && (
            <button
              type="button"
              onClick={onReturnToDaily}
              title="Return to today's Daily puzzle"
              className="pixel-btn pixel-btn-dark h-10 px-3 flex items-center text-[11px] tracking-wider text-[var(--cat-accent)]"
            >
              DAILY
            </button>
          )}

          {import.meta.env.DEV && onDevReset && (
            <button
              type="button"
              onClick={onDevReset}
              aria-label="Dev reset progress"
              title="Dev Reset (clear daily run & stats)"
              className="pixel-btn pixel-btn-dark h-10 px-2.5 flex items-center gap-1.5 text-[11px] tracking-wider text-[var(--state-warn)]"
            >
              <ResetPixelIcon className="w-4 h-4" />
              <span className="hidden sm:inline">DEV RESET</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRules}
            aria-label="How to play"
            title="How to play"
            className="pixel-btn pixel-btn-dark w-10 h-10 flex items-center justify-center"
          >
            <HelpPixelIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            className="pixel-btn pixel-btn-dark w-10 h-10 flex items-center justify-center"
          >
            <SoundPixelIcon muted={muted} className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
