import { ROUNDS_PER_GAME } from '../data/catalog';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';
import type {
  AccuracyTier,
  GamePhase,
  RoundResult,
  ShotRecord,
} from '../types/game';

interface HudBarProps {
  phase: GamePhase;
  currentRoundIndex: number;
  currentRoundShots: ShotRecord[];
  completedRounds: RoundResult[];
  confirmedTotalScore: number;
}

export function getTierColorVar(tier: AccuracyTier | 'empty'): string {
  switch (tier) {
    case 'bullseye':
      return 'var(--tier-bullseye)';
    case 'emerald':
      return 'var(--tier-emerald)';
    case 'yellow':
      return 'var(--tier-yellow)';
    case 'orange':
      return 'var(--tier-orange)';
    case 'red':
      return 'var(--tier-red)';
    case 'timeout':
      return 'var(--tier-timeout)';
    case 'skipped':
      return 'var(--tier-skipped)';
    default:
      return 'transparent';
  }
}

/* Compact centered HUD bar inspired by roughly.is top progress dots */
export function HudBar({
  phase,
  currentRoundIndex,
  currentRoundShots,
  completedRounds,
  confirmedTotalScore,
}: HudBarProps) {
  const animatedScore = useAnimatedNumber(confirmedTotalScore, 420);

  return (
    <div className="w-full max-w-[540px] mx-auto pixel-panel px-3.5 py-2 flex items-center justify-between gap-3">
      {/* 5 round clusters x 3 shot squares */}
      <div
        className="flex items-center gap-2 sm:gap-2.5 flex-wrap"
        aria-label="Round and shot progress"
      >
        {Array.from({ length: ROUNDS_PER_GAME }, (_, rIdx) => {
          const completed = completedRounds[rIdx];
          const isCurrentRound =
            !completed && rIdx === currentRoundIndex && phase !== 'summary';

          return (
            <div key={rIdx} className="flex items-center gap-0.5 sm:gap-1">
              {[0, 1, 2].map((sIdx) => {
                let tier: AccuracyTier | 'empty' = 'empty';
                let isActiveSlot = false;

                if (completed) {
                  const shot = completed.shots[sIdx];
                  tier = shot ? shot.tier : 'skipped';
                } else if (isCurrentRound) {
                  const shot = currentRoundShots[sIdx];
                  if (shot) {
                    tier = shot.tier;
                  } else if (
                    sIdx === currentRoundShots.length &&
                    phase === 'active_shot'
                  ) {
                    isActiveSlot = true;
                  }
                }

                return (
                  <span
                    key={sIdx}
                    style={{
                      backgroundColor: getTierColorVar(tier),
                    }}
                    className={`w-2.5 h-2.5 sm:w-3 sm:h-3 inline-block border ${
                      isActiveSlot
                        ? 'border-[var(--cat-accent)] scale-110'
                        : tier === 'empty'
                          ? 'border-[var(--border-pixel)] bg-[var(--bg-panel-solid)]'
                          : 'border-black/45'
                    }`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Animated tabular score counter */}
      <div className="flex items-baseline gap-1.5 shrink-0">
        <span className="text-[10px] tracking-wider text-[var(--text-muted)]">
          PTS
        </span>
        <span className="text-sm sm:text-base tabular-nums text-[var(--text-primary)]">
          {animatedScore.toLocaleString('en-US')}
        </span>
      </div>
    </div>
  );
}
