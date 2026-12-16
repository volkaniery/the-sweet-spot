import { METRIC_CONFIGS } from '../data/catalog';
import type { RoundResult, RoundSpec } from '../types/game';
import { getTierColorVar } from './HudBar';
import {
  BoltPixelIcon,
  BullseyePixelIcon,
  DirectionPixelIcon,
} from './PixelIcons';

interface RoundRecapProps {
  roundSpec: RoundSpec;
  result: RoundResult;
  isFinalRound: boolean;
  onAdvance: () => void;
}

/* Shows ONLY the player's best guess + score; full answer reveal is saved for End-of-Game Summary */
export function RoundRecap({
  roundSpec,
  result,
  isFinalRound,
  onAdvance,
}: RoundRecapProps) {
  const metric = METRIC_CONFIGS[roundSpec.metricId];
  const best = result.bestShot;
  const bestColor = best ? getTierColorVar(best.tier) : 'var(--state-wrong)';

  return (
    <div className="space-y-3.5 animate-stage-in">
      {/* Round Score & Bonus header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b-2 border-[var(--border-pixel)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs tracking-wider text-[var(--text-secondary)]">
            ROUND SCORE
          </span>
          {result.bonusType === 'bullseye' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[var(--tier-bullseye)] text-[#141005] font-bold">
              <BullseyePixelIcon className="w-3 h-3" />
              BULLSEYE +50
            </span>
          )}
          {result.bonusType === 'sniper' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[var(--tier-bullseye)] text-[#141005] font-bold">
              <BoltPixelIcon className="w-3 h-3" />
              SNIPER +50
            </span>
          )}
        </div>
        <span className="text-base sm:text-lg tabular-nums text-[var(--cat-accent)] font-bold">
          +{result.totalScore} PTS
        </span>
      </div>

      {/* Player's Best Guess Card */}
      <div className="pixel-subpanel p-3 space-y-1.5">
        <div className="text-[11px] tracking-widest text-[var(--text-muted)]">
          YOUR BEST GUESS
        </div>
        {best ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm sm:text-base text-[var(--text-primary)] truncate">
                {best.entityName}
              </div>
              <div className="text-xs tabular-nums text-[var(--text-secondary)]">
                {metric.formatExact(best.value!)}
              </div>
            </div>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs tabular-nums border border-black/60 text-[#10100D] font-bold shrink-0"
              style={{ backgroundColor: bestColor }}
            >
              {best.direction && (
                <DirectionPixelIcon
                  direction={best.direction}
                  className="w-3 h-3"
                />
              )}
              <span>
                {best.direction === 'exact'
                  ? 'EXACT 0.0%'
                  : `${best.displayDelta} ${best.direction === 'high' ? 'HIGH' : 'LOW'}`}
              </span>
            </span>
          </div>
        ) : (
          <div className="text-sm text-[var(--state-wrong)]">
            NO VALID GUESS PLACED (0 PTS)
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onAdvance}
        className="pixel-btn pixel-btn-primary w-full py-3 text-xs sm:text-sm tracking-widest font-bold"
      >
        {isFinalRound ? 'VIEW SUMMARY' : 'NEXT ROUND'}
      </button>
    </div>
  );
}
