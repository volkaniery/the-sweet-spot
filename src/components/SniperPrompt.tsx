import { useEffect, useState } from 'react';
import type { ShotRecord } from '../types/game';
import { retroAudio } from '../utils/audio';
import { BoltPixelIcon } from './PixelIcons';

interface SniperPromptProps {
  shotOne: ShotRecord;
  onConfirmLockIn: () => void;
  onTakeShotTwo: () => void;
}

/* Inline 2-step confirmation (3.8s auto-revert) for One-Shot Sniper Lock-In */
export function SniperPrompt({
  shotOne,
  onConfirmLockIn,
  onTakeShotTwo,
}: SniperPromptProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const id = window.setTimeout(() => {
      setConfirming(false);
    }, 3800);
    return () => window.clearTimeout(id);
  }, [confirming]);

  return (
    <div className="pixel-subpanel p-3.5 border-[var(--tier-bullseye)] space-y-3 animate-stage-in">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs tracking-wider text-[var(--tier-bullseye)]">
          <BoltPixelIcon className="w-3.5 h-3.5" />
          ONE-SHOT SNIPER WINDOW
        </span>
        <span className="text-xs tabular-nums text-[var(--text-primary)]">
          {shotOne.baseScore} + 50 PTS
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] m-0">
        Shot 1 landed within {shotOne.displayDelta}. Lock in now for{' '}
        <span className="text-[var(--tier-bullseye)] tabular-nums">
          +50 BONUS
        </span>
        , or keep shooting for the #1 Bullseye.
      </p>

      {!confirming ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              retroAudio.playSelect();
              setConfirming(true);
            }}
            className="pixel-btn pixel-btn-gold py-2.5 px-3 text-xs tracking-wider font-bold"
          >
            LOCK IN (+50)
          </button>
          <button
            type="button"
            onClick={onTakeShotTwo}
            className="pixel-btn pixel-btn-dark py-2.5 px-3 text-xs tracking-wider"
          >
            TAKE SHOT 2
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onConfirmLockIn}
            className="pixel-btn pixel-btn-gold py-2.5 px-3 text-xs tracking-wider font-bold"
          >
            CONFIRM LOCK
          </button>
          <button
            type="button"
            onClick={() => {
              retroAudio.playTap();
              setConfirming(false);
            }}
            className="pixel-btn pixel-btn-dark py-2.5 px-3 text-xs tracking-wider"
          >
            CANCEL
          </button>
        </div>
      )}
    </div>
  );
}
