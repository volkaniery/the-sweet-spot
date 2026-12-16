import { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_CONFIG,
  MAX_BASE_SCORE,
  METRIC_CONFIGS,
} from '../data/catalog';
import type {
  DailyPuzzle,
  LifetimeStats,
  RoundResult,
  RoundSpec,
} from '../types/game';
import { retroAudio } from '../utils/audio';
import {
  createMulberry32,
  formatCountdownHMS,
  formatEditionTag,
  getLocalDateKey,
  getMsUntilLocalMidnight,
  hashSeedString,
} from '../utils/dailyGenerator';
import {
  calculateBaseScore,
  computeAverageErrorPercent,
  formatShotDelta,
  getNormalizedError,
} from '../utils/scoring';
import { buildShareText } from '../utils/shareText';
import { getTierColorVar } from './HudBar';
import { CategoryPixelIcon, DirectionPixelIcon } from './PixelIcons';

interface SummaryScreenProps {
  puzzle: DailyPuzzle;
  completedRounds: RoundResult[];
  lifetimeStats: LifetimeStats;
  onPlayPractice: () => void;
  onReturnToDaily: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to textarea copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Generates a realistic, deterministic community daily average (~1,940 - 2,320 / 3,000)
 * scaled gently by the day's metric strictness so players have a believable benchmark.
 */
function computeFeasibleDailyAverage(puzzle: DailyPuzzle): number {
  const rng = createMulberry32(hashSeedString(`sweet-spot-avg:${puzzle.seedKey}`));
  let total = 0;
  for (const round of puzzle.rounds) {
    const metric = METRIC_CONFIGS[round.metricId];
    // Tighter metrics (higher k) naturally average slightly lower than broad ones
    const baseMean = metric.k >= 12 ? 640 : metric.k >= 8 ? 690 : 735;
    const jitter = Math.round((rng() - 0.5) * 90);
    total += baseMean + jitter;
  }
  return Math.round(total / 5) * 5;
}

/* Lazy-loaded ranked list: computes & mounts ZERO rows until the user explicitly opens it */
function LazyRankedAnswers({
  spec,
  guessedIds,
}: {
  spec: RoundSpec;
  guessedIds: Set<string>;
}) {
  const cat = CATEGORY_CONFIG[spec.category];
  const metric = METRIC_CONFIGS[spec.metricId];

  const rankedAll = useMemo(() => {
    const excluded = new Set(spec.excludedEntityIds ?? []);
    return cat.dataset
      .filter((e) => !excluded.has(e.id))
      .map((entity) => {
        const value = metric.getValue(entity);
        const absDiff = Math.abs(value - spec.target);
        const normErr = getNormalizedError(value, spec.target, metric);
        const score = calculateBaseScore(value, spec.target, metric);
        const delta = formatShotDelta(absDiff, normErr, metric);
        return {
          id: entity.id,
          name: entity.name,
          value,
          absDiff,
          score,
          delta,
          isExact: absDiff <= 1e-7,
          isPlayerGuess: guessedIds.has(entity.id),
        };
      })
      .sort((a, b) => a.absDiff - b.absDiff || a.name.localeCompare(b.name));
  }, [cat.dataset, guessedIds, metric, spec.excludedEntityIds, spec.target]);

  return (
    <div className="mt-2 border-2 border-[var(--border-pixel)] bg-[var(--bg-panel-solid)] max-h-[260px] overflow-y-auto divide-y divide-[var(--border-pixel)]/60">
      {rankedAll.map((row, idx) => (
        <div
          key={row.id}
          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
            row.isPlayerGuess
              ? 'bg-[var(--cat-accent-tint)]'
              : idx === 0
                ? 'bg-[var(--tier-bullseye-tint)]'
                : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] tabular-nums text-[var(--text-muted)] w-7 shrink-0">
              #{idx + 1}
            </span>
            <span className="truncate text-[var(--text-primary)]">
              {row.name}
            </span>
            {row.isPlayerGuess && (
              <span className="px-1.5 py-0.5 text-[10px] bg-[var(--cat-accent)] text-[var(--cat-accent-ink)] font-bold shrink-0">
                YOU
              </span>
            )}
            {row.isExact && (
              <span className="px-1.5 py-0.5 text-[10px] bg-[var(--tier-bullseye)] text-[#141005] font-bold shrink-0">
                EXACT
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0 tabular-nums text-[11px]">
            <span className="text-[var(--text-secondary)]">
              {metric.formatExact(row.value)}
            </span>
            <span className="text-[var(--cat-accent)] font-bold w-11 text-right">
              {row.score}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SummaryScreen({
  puzzle,
  completedRounds,
  lifetimeStats,
  onPlayPractice,
  onReturnToDaily,
}: SummaryScreenProps) {
  const [copied, setCopied] = useState(false);
  const [openLists, setOpenLists] = useState<Record<number, boolean>>({});
  const [msToMidnight, setMsToMidnight] = useState(() =>
    getMsUntilLocalMidnight(),
  );
  const [liveDateKey, setLiveDateKey] = useState(() => getLocalDateKey());

  useEffect(() => {
    const id = window.setInterval(() => {
      setMsToMidnight(getMsUntilLocalMidnight());
      setLiveDateKey(getLocalDateKey());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const hasNewDailyAvailable = liveDateKey !== puzzle.dateKey;
  const totalScore = completedRounds.reduce((sum, r) => sum + r.totalScore, 0);
  const avgErr = computeAverageErrorPercent(completedRounds);
  const dailyAvg = useMemo(() => computeFeasibleDailyAverage(puzzle), [puzzle]);
  const vsAvgDiff = totalScore - dailyAvg;

  const avgScore =
    lifetimeStats.gamesPlayed > 0
      ? Math.round(lifetimeStats.totalScoreSum / lifetimeStats.gamesPlayed)
      : totalScore;

  const handleShare = async () => {
    retroAudio.playSelect();
    const text = buildShareText(puzzle, completedRounds, lifetimeStats);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const toggleRoundList = (roundIdx: number) => {
    retroAudio.playTap();
    setOpenLists((prev) => ({ ...prev, [roundIdx]: !prev[roundIdx] }));
  };

  const badgeLabel =
    puzzle.mode === 'daily'
      ? `DAILY ${formatEditionTag(puzzle.editionNumber)} COMPLETE`
      : 'PRACTICE COMPLETE';

  return (
    <section className="w-full max-w-[760px] mx-auto space-y-5 animate-stage-in">
      {/* Krillion-style Score vs Daily Average Hero */}
      <div className="pixel-panel p-5 space-y-4">
        <div className="text-center">
          <div className="inline-block px-3 py-0.5 text-[11px] tracking-widest bg-[var(--bg-elevated)] border border-[var(--border-pixel)] text-[var(--cat-accent)]">
            {badgeLabel}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-center">
          <div className="pixel-subpanel p-3.5">
            <div className="text-[11px] tracking-widest text-[var(--text-muted)] mb-1">
              YOUR SCORE
            </div>
            <div className="flex items-baseline justify-center gap-1.5">
              <span className="text-3xl sm:text-4xl tabular-nums text-[var(--text-primary)] font-bold">
                {totalScore.toLocaleString('en-US')}
              </span>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                / {MAX_BASE_SCORE.toLocaleString('en-US')}
              </span>
            </div>
            <div className="mt-1 text-xs tabular-nums text-[var(--text-secondary)]">
              AVG ERROR: {avgErr.toFixed(1)}%
            </div>
          </div>

          <div className="pixel-subpanel p-3.5">
            <div className="text-[11px] tracking-widest text-[var(--text-muted)] mb-1">
              DAILY AVG
            </div>
            <div className="flex items-baseline justify-center gap-1.5">
              <span className="text-3xl sm:text-4xl tabular-nums text-[var(--cat-accent)] font-bold">
                {dailyAvg.toLocaleString('en-US')}
              </span>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                / {MAX_BASE_SCORE.toLocaleString('en-US')}
              </span>
            </div>
            <div
              className={`mt-1 text-xs tabular-nums font-bold ${
                vsAvgDiff >= 0
                  ? 'text-[var(--state-correct)]'
                  : 'text-[var(--state-warn)]'
              }`}
            >
              {vsAvgDiff >= 0
                ? `+${vsAvgDiff.toLocaleString('en-US')} ABOVE AVG`
                : `${vsAvgDiff.toLocaleString('en-US')} BELOW AVG`}
            </div>
          </div>
        </div>

        {/* Action Buttons + Lifetime Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="pixel-btn pixel-btn-primary py-3 text-xs sm:text-sm tracking-widest font-bold"
          >
            {copied ? 'COPIED' : 'SHARE'}
          </button>

          <button
            type="button"
            onClick={onPlayPractice}
            className="pixel-btn pixel-btn-dark py-3 text-xs sm:text-sm tracking-widest"
          >
            {puzzle.mode === 'practice' ? 'NEW PRACTICE' : 'PLAY PRACTICE'}
          </button>
        </div>

        {puzzle.mode === 'practice' && (
          <button
            type="button"
            onClick={onReturnToDaily}
            className="pixel-btn pixel-btn-dark w-full py-2.5 text-xs tracking-widest text-[var(--cat-accent)]"
          >
            BACK TO DAILY
          </button>
        )}

        <div className="grid grid-cols-4 gap-2 text-center pt-1">
          {[
            { label: 'PLAYED', val: lifetimeStats.gamesPlayed },
            { label: 'STREAK', val: lifetimeStats.currentStreak },
            { label: 'BEST', val: lifetimeStats.bestStreak },
            { label: 'AVG', val: avgScore.toLocaleString('en-US') },
          ].map((stat) => (
            <div key={stat.label} className="pixel-subpanel py-2 px-1">
              <div className="text-sm sm:text-base tabular-nums text-[var(--text-primary)] font-bold">
                {stat.val}
              </div>
              <div className="text-[11px] tracking-wider text-[var(--text-muted)]">
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {hasNewDailyAvailable ? (
          <button
            type="button"
            onClick={onReturnToDaily}
            className="pixel-btn pixel-btn-gold w-full py-2.5 text-xs tracking-widest font-bold"
          >
            PLAY NEW DAILY
          </button>
        ) : (
          <div className="text-center text-xs tabular-nums text-[var(--text-muted)]">
            NEXT DAILY IN{' '}
            <span className="text-[var(--text-secondary)]">
              {formatCountdownHMS(msToMidnight)}
            </span>
          </div>
        )}
      </div>

      {/* Round-by-Round Guesses + Lazy-Loaded All Possible Answers */}
      <div className="space-y-3">
        {completedRounds.map((round, idx) => {
          const spec = puzzle.rounds[idx];
          const cat = CATEGORY_CONFIG[round.category];
          const metric = METRIC_CONFIGS[round.metricId];
          const opt1 = spec.topOptimal[0];
          const isOpen = Boolean(openLists[idx]);
          const totalPossible =
            cat.dataset.length - (spec.excludedEntityIds?.length ?? 0);
          const guessedIds = new Set(
            round.shots
              .map((s) => s.entityId)
              .filter((id): id is string => Boolean(id)),
          );

          return (
            <div key={round.roundIndex} className="pixel-panel p-4 space-y-3">
              {/* Round Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--cat-accent)] tracking-wider font-bold">
                    <CategoryPixelIcon
                      category={round.category}
                      className="w-4 h-4 shrink-0"
                    />
                    <span>
                      {cat.title} // {metric.shortLabel}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-primary)] m-0 leading-snug">
                    {spec.promptText}
                  </p>
                </div>
                <span className="text-base tabular-nums text-[var(--cat-accent)] font-bold shrink-0">
                  +{round.totalScore}
                </span>
              </div>

              {/* All Player Guesses for This Round */}
              <div className="space-y-1.5">
                {round.shots.map((shot) => {
                  const tierColor = getTierColorVar(shot.tier);
                  const isBest =
                    round.bestShot !== null &&
                    shot.shotIndex === round.bestShot.shotIndex;

                  if (shot.kind === 'timeout') {
                    return (
                      <div
                        key={shot.shotIndex}
                        className="pixel-subpanel px-2.5 py-1.5 flex items-center justify-between text-xs"
                      >
                        <span className="text-[var(--state-wrong)]">
                          SHOT {shot.shotIndex + 1}: TIME OUT
                        </span>
                        <span className="text-[var(--text-muted)]">0 PTS</span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={shot.shotIndex}
                      className={`pixel-subpanel px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
                        isBest ? 'border-[var(--cat-accent)]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-4 h-4 text-[11px] tabular-nums flex items-center justify-center shrink-0 border border-black/60 text-[#10100D] font-bold"
                          style={{ backgroundColor: tierColor }}
                        >
                          {shot.shotIndex + 1}
                        </span>
                        <span className="truncate text-[var(--text-primary)]">
                          {shot.entityName}
                        </span>
                        {isBest && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-[var(--cat-accent)] text-[var(--cat-accent-ink)] font-bold shrink-0">
                            BEST
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-[var(--text-secondary)]">
                          {metric.formatExact(shot.value!)}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border border-black/50 text-[#10100D] font-bold"
                          style={{ backgroundColor: tierColor }}
                        >
                          {shot.direction && (
                            <DirectionPixelIcon
                              direction={shot.direction}
                              className="w-2.5 h-2.5"
                            />
                          )}
                          <span>
                            {shot.direction === 'exact'
                              ? 'EXACT'
                              : shot.displayDelta}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* #1 Exact Optimal Answer + Lazy-Load Expand Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-pixel)] text-xs">
                <div className="text-[var(--text-secondary)]">
                  #1 EXACT:{' '}
                  <span className="text-[var(--tier-bullseye)] font-bold">
                    {opt1?.entityName}
                  </span>{' '}
                  <span className="tabular-nums text-[var(--text-muted)]">
                    ({opt1 ? metric.formatExact(opt1.value) : ''})
                  </span>
                </div>

                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleRoundList(idx)}
                  className="pixel-btn pixel-btn-dark px-3 py-1.5 text-[11px] tracking-wider text-[var(--cat-accent)]"
                >
                  {isOpen
                    ? 'HIDE ALL ANSWERS'
                    : `ALL ANSWERS (${totalPossible})`}
                </button>
              </div>

              {/* Lazy-mounted ONLY when user opens this round's answer list */}
              {isOpen && (
                <LazyRankedAnswers spec={spec} guessedIds={guessedIds} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
