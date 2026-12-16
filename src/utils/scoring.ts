import { METRIC_CONFIGS } from '../data/catalog';
import type {
  AccuracyTier,
  AnyEntity,
  MetricConfig,
  RoundResult,
  RoundSpec,
  ShotDirection,
  ShotRecord,
} from '../types/game';

export const BULLSEYE_BONUS = 50;
export const SNIPER_BONUS = 50;

export function getNormalizedError(
  value: number,
  target: number,
  metric: MetricConfig,
): number {
  const absDiff = Math.abs(value - target);
  if (metric.errorMode === 'yearGap') {
    const span = metric.yearGapSpan ?? 50;
    return absDiff / span;
  }
  const safeDenom = Math.max(1e-9, Math.abs(target));
  return absDiff / safeDenom;
}

export function calculateBaseScore(
  value: number,
  target: number,
  metric: MetricConfig,
): number {
  const err = getNormalizedError(value, target, metric);
  const raw = 1000 * Math.exp(-metric.k * err);
  return Math.max(0, Math.min(1000, Math.round(raw)));
}

export function getAccuracyTier(
  normalizedError: number,
  isBullseye: boolean,
  metric: MetricConfig,
  absDiff: number,
): AccuracyTier {
  if (isBullseye) return 'bullseye';
  if (metric.errorMode === 'yearGap') {
    const span = metric.yearGapSpan ?? 50;
    const yrs = Math.round(absDiff);
    if (yrs <= Math.max(1, Math.round(span * 0.03))) return 'emerald';
    if (yrs <= Math.round(span * 0.08)) return 'yellow';
    if (yrs <= Math.round(span * 0.20)) return 'orange';
    return 'red';
  }
  if (normalizedError <= 0.03) return 'emerald';
  if (normalizedError <= 0.10) return 'yellow';
  if (normalizedError <= 0.25) return 'orange';
  return 'red';
}

export function isShotSniperEligible(
  shotIndex: number,
  isBullseye: boolean,
  normalizedError: number,
  absDiff: number,
  metric: MetricConfig,
): boolean {
  if (shotIndex !== 0 || isBullseye) return false;
  if (metric.errorMode === 'yearGap') {
    const span = metric.yearGapSpan ?? 50;
    return Math.round(absDiff) <= Math.max(1, Math.round(span * 0.02));
  }
  return normalizedError <= 0.02;
}

export function formatShotDelta(
  absDiff: number,
  normalizedError: number,
  metric: MetricConfig,
): string {
  if (absDiff === 0) return '0.0%';
  if (metric.errorMode === 'yearGap') {
    const yrs = Math.round(absDiff);
    return yrs === 1 ? '1 YR' : `${yrs} YRS`;
  }
  const pct = normalizedError * 100;
  if (pct >= 100) return `${Math.round(pct)}%`;
  return `${pct.toFixed(1)}%`;
}

export function evaluateGuessShot(
  shotIndex: number,
  entity: AnyEntity,
  roundSpec: RoundSpec,
): ShotRecord {
  const metric = METRIC_CONFIGS[roundSpec.metricId];
  const value = metric.getValue(entity);
  const absDiff = Math.abs(value - roundSpec.target);
  const normalizedError = getNormalizedError(value, roundSpec.target, metric);
  const isBullseye =
    value === roundSpec.target || absDiff <= roundSpec.optimalMinDiff + 1e-7;
  const baseScore = calculateBaseScore(value, roundSpec.target, metric);
  const tier = getAccuracyTier(normalizedError, isBullseye, metric, absDiff);
  const isSniperEligible = isShotSniperEligible(
    shotIndex,
    isBullseye,
    normalizedError,
    absDiff,
    metric,
  );
  const direction: ShotDirection =
    value === roundSpec.target ? 'exact' : value > roundSpec.target ? 'high' : 'low';

  return {
    shotIndex,
    kind: 'guess',
    entityId: entity.id,
    entityName: entity.name,
    badgeTag: entity.badgeTag,
    value,
    absDiff,
    normalizedError,
    displayDelta: formatShotDelta(absDiff, normalizedError, metric),
    direction,
    baseScore,
    tier,
    isBullseye,
    isSniperEligible,
  };
}

export function createTimeoutShot(shotIndex: number): ShotRecord {
  return {
    shotIndex,
    kind: 'timeout',
    baseScore: 0,
    tier: 'timeout',
    isBullseye: false,
    isSniperEligible: false,
  };
}

export function pickBestShot(shots: ShotRecord[]): ShotRecord | null {
  const validGuesses = shots.filter((s) => s.kind === 'guess' && s.absDiff !== undefined);
  if (validGuesses.length === 0) return null;

  return validGuesses.reduce((best, curr) => {
    if ((curr.absDiff ?? Infinity) < (best.absDiff ?? Infinity) - 1e-9) {
      return curr;
    }
    if (Math.abs((curr.absDiff ?? Infinity) - (best.absDiff ?? Infinity)) <= 1e-9) {
      return curr.shotIndex < best.shotIndex ? curr : best;
    }
    return best;
  });
}

export function computeRoundResult(
  roundSpec: RoundSpec,
  shots: ShotRecord[],
  lockedSniper: boolean,
): RoundResult {
  const bestShot = pickBestShot(shots);
  if (!bestShot) {
    return {
      roundIndex: roundSpec.roundIndex,
      category: roundSpec.category,
      metricId: roundSpec.metricId,
      target: roundSpec.target,
      shots,
      bestShot: null,
      baseScore: 0,
      bonusType: 'none',
      bonusPoints: 0,
      totalScore: 0,
      bestNormalizedError: 1.0,
    };
  }

  const hitBullseye = shots.some((s) => s.isBullseye);
  let bonusType: RoundResult['bonusType'] = 'none';
  let bonusPoints = 0;

  if (hitBullseye) {
    bonusType = 'bullseye';
    bonusPoints = BULLSEYE_BONUS;
  } else if (lockedSniper && shots[0]?.isSniperEligible) {
    bonusType = 'sniper';
    bonusPoints = SNIPER_BONUS;
  }

  const baseScore = bestShot.baseScore;
  return {
    roundIndex: roundSpec.roundIndex,
    category: roundSpec.category,
    metricId: roundSpec.metricId,
    target: roundSpec.target,
    shots,
    bestShot,
    baseScore,
    bonusType,
    bonusPoints,
    totalScore: baseScore + bonusPoints,
    bestNormalizedError: bestShot.normalizedError ?? 0,
  };
}

export function computeAverageErrorPercent(rounds: RoundResult[]): number {
  if (rounds.length === 0) return 0;
  const sum = rounds.reduce((acc, r) => acc + r.bestNormalizedError * 100, 0);
  return Math.round((sum / rounds.length) * 10) / 10;
}
