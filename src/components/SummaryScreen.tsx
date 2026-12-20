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
  formatCountdownHMS,
  formatEditionTag,
  getLocalDateKey,
  getMsUntilLocalMidnight,
} from '../utils/dailyGenerator';
import {
  filterDatasetForMetric,
  getLoadedCategoryDataset,
} from '../utils/datasetLoader';
import {
  calculateBaseScore,
  computeAverageErrorPercent,
  formatShotDelta,
  getNormalizedError,
} from '../utils/scoring';
import {
  buildShareText,
  computeFeasibleDailyAverage,
  copyShareText,
  trackScoreSharedEvent,
} from '../utils/shareText';
import { getTierColorVar } from './HudBar';
import { CategoryPixelIcon, DirectionPixelIcon } from './PixelIcons';

interface SummaryScreenProps {
  puzzle: DailyPuzzle;
  completedRounds: RoundResult[];
  lifetimeStats: LifetimeStats;
  onLoadNewDaily: () => void;
}

const RANKED_PAGE_SIZE = 80;

/* Lazy-loaded ranked list: computes & mounts ZERO rows until the user explicitly opens it,
   pins the player's own guesses + rank at top, and paginates in 80-row slices for 60fps mobile scrolling */
function LazyRankedAnswers({
  spec,
  guessedIds,
}: {
  spec: RoundSpec;
  guessedIds: Set<string>;
}) {
  const metric = METRIC_CONFIGS[spec.metricId];
  const [visibleCount, setVisibleCount] = useState(RANKED_PAGE_SIZE);

  const rankedAll = useMemo(() => {
    const excluded = new Set(spec.excludedEntityIds ?? []);
    const full = filterDatasetForMetric(
      getLoadedCategoryDataset(spec.category),
      metric,
    );
    return full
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
  }, [guessedIds, metric, spec.category, spec.excludedEntityIds, spec.target]);

  const playerRanks = useMemo(
    () =>
      rankedAll
        .map((row, idx) => ({ row, rank: idx + 1 }))
        .filter((x) => x.row.isPlayerGuess),
    [rankedAll],
  );

  const visibleRows = rankedAll.slice(0, visibleCount);
  const remainingCount = Math.max(0, rankedAll.length - visibleCount);

  return (
    <div className="mt-2 border-2 border-[var(--border-pixel)] bg-[var(--bg-panel-solid)] max-h-[280px] overflow-y-auto divide-y divide-[var(--border-pixel)]/60">
      {playerRanks.length > 0 && (
        <div className="px-2.5 py-1.5 bg-[var(--bg-elevated)] text-[11px] text-[var(--cat-accent)] flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold tracking-wider">YOUR RANK:</span>
          {playerRanks.map(({ row, rank }) => (
            <span key={row.id} className="tabular-nums text-[var(--text-primary)]">
              #{rank} / {rankedAll.length} {row.name}
            </span>
          ))}
        </div>
      )}
      {visibleRows.map((row, idx) => (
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
            <span className="text-[11px] tabular-nums text-[var(--text-muted)] w-8 shrink-0">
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
      {remainingCount > 0 && (
        <div className="p-2 text-center bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + RANKED_PAGE_SIZE)}
            className="pixel-btn pixel-btn-dark px-3 py-1 text-[11px] text-[var(--cat-accent)] tracking-wider"
          >
            SHOW MORE ({remainingCount} LEFT)
          </button>
        </div>
      )}
    </div>
  );
}

export function SummaryScreen({
  puzzle,
  completedRounds,
  lifetimeStats,
  onLoadNewDaily,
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
    const text = buildShareText(puzzle, completedRounds, lifetimeStats);
    const ok = await copyShareText(text);
    if (ok) {
      retroAudio.playCopySuccess();
      trackScoreSharedEvent({
        mode: puzzle.mode,
        editionNumber: puzzle.editionNumber,
        totalScore,
      });
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const toggleRoundList = (roundIdx: number) => {
    retroAudio.playTap();
    setOpenLists((prev) => ({ ...prev, [roundIdx]: !prev[roundIdx] }));
  };

  const badgeLabel = `DAILY ${formatEditionTag(puzzle.editionNumber)} COMPLETE`;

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

        {/* Primary Share CTA + Lifetime Stats */}
        <button
          type="button"
          onClick={handleShare}
          style={
            copied
              ? {
                  backgroundColor: 'var(--state-correct)',
                  borderColor: 'var(--state-correct)',
                  color: '#08180E',
                  boxShadow: '0 4px 0 var(--state-correct-shadow)',
                }
              : undefined
          }
          className="pixel-btn pixel-btn-primary w-full py-3 text-xs sm:text-sm tracking-widest font-bold"
        >
          {copied ? 'COPIED' : 'SHARE'}
        </button>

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
            onClick={onLoadNewDaily}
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
            filterDatasetForMetric(
              getLoadedCategoryDataset(round.category),
              metric,
            ).length - (spec.excludedEntityIds?.length ?? 0);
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
