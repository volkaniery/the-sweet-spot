import { useEffect } from 'react';
import { retroAudio } from '../utils/audio';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    step: '01',
    title: '5 ROUNDS X 3 SHOTS',
    desc: 'Calibrate toward an exact target across 5 rotating topics every day.',
  },
  {
    step: '02',
    title: 'TYPE & CONFIRM (20S)',
    desc: 'Type an answer before the bar drains. Typos show an inline autocorrect you can apply.',
  },
  {
    step: '03',
    title: 'DIAL IN ON THE SCALE',
    desc: 'Every shot drops a pin on the scale. Only your single closest shot scores (0-1000).',
  },
  {
    step: '04',
    title: 'BULLSEYE & SNIPER (+50)',
    desc: 'Hit the exact 0.0% Bullseye for +50, or lock in Shot 1 within 2% for +50 Sniper.',
  },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      onClick={() => {
        retroAudio.playTap();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div
        className="pixel-panel w-full max-w-[440px] max-h-[90dvh] overflow-y-auto p-4 sm:p-5 animate-stage-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b-2 border-[var(--border-pixel)]">
          <h2
            id="rules-modal-title"
            className="text-sm tracking-widest text-[var(--cat-accent)]"
          >
            HOW TO PLAY
          </h2>
          <button
            type="button"
            onClick={() => {
              retroAudio.playTap();
              onClose();
            }}
            className="pixel-btn pixel-btn-dark px-2.5 py-1 text-xs"
          >
            CLOSE
          </button>
        </div>

        <div className="space-y-2.5">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="pixel-subpanel p-2.5 flex items-start gap-3"
            >
              <span className="text-xs tabular-nums px-1.5 py-0.5 bg-[var(--bg-panel-solid)] border border-[var(--border-pixel)] text-[var(--cat-accent)] shrink-0">
                {item.step}
              </span>
              <div className="min-w-0">
                <div className="text-xs text-[var(--text-primary)] mb-0.5">
                  {item.title}
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] m-0">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Tier color key */}
        <div className="mt-3 pt-3 border-t-2 border-[var(--border-pixel)] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[var(--tier-bullseye)]" />
            #1
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[var(--tier-emerald)]" />
            &lt;=3%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[var(--tier-yellow)]" />
            &lt;=10%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[var(--tier-orange)]" />
            &lt;=25%
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[var(--tier-red)]" />
            &gt;25%
          </span>
        </div>
      </div>
    </div>
  );
}
