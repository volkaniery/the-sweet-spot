import { describe, expect, it } from 'vitest';
import { METRIC_CONFIGS } from '../../data/catalog';
import { COUNTRIES } from '../../data/countries';
import { MOVIES } from '../../data/movies';
import type { RoundSpec } from '../../types/game';
import {
  calculateBaseScore,
  computeRoundResult,
  createTimeoutShot,
  evaluateGuessShot,
} from '../scoring';

describe('Scoring, Accuracy Tiers & Bonuses', () => {
  it('computes exponential base scores across k=5, k=8, k=15, and releaseYear yearGap', () => {
    const popMetric = METRIC_CONFIGS.population; // k = 5
    expect(calculateBaseScore(20_000_000, 20_000_000, popMetric)).toBe(1000);
    // 10% off with k=5 -> round(1000 * exp(-0.5)) = 607
    expect(calculateBaseScore(22_000_000, 20_000_000, popMetric)).toBe(607);

    const runtimeMetric = METRIC_CONFIGS.runtime; // k = 15
    // 5% off with k=15 -> round(1000 * exp(-0.75)) = 472
    expect(calculateBaseScore(105, 100, runtimeMetric)).toBe(472);

    const yearMetric = METRIC_CONFIGS.releaseYear; // span=50, k=5
    expect(calculateBaseScore(1999, 1999, yearMetric)).toBe(1000);
    // 1 yr off -> err = 0.02 -> round(1000 * exp(-0.1)) = 905
    expect(calculateBaseScore(2000, 1999, yearMetric)).toBe(905);
    // 10 yrs off -> err = 0.20 -> round(1000 * exp(-1.0)) = 368
    expect(calculateBaseScore(2009, 1999, yearMetric)).toBe(368);
  });

  it('awards uncapped +50 Bullseye for #1 closest entity and +50 Sniper on Shot 1 within 2%', () => {
    const romania = COUNTRIES.find((c) => c.id === 'romania')!; // 19,056,000
    const chile = COUNTRIES.find((c) => c.id === 'chile')!; // 19,629,000
    const kazakhstan = COUNTRIES.find((c) => c.id === 'kazakhstan')!; // 19,900,000

    const spec: RoundSpec = {
      roundIndex: 0,
      category: 'geography',
      categoryTitle: 'GEOGRAPHY',
      metricId: 'population',
      target: 20_000_000,
      promptStyle: 'classic',
      promptText: 'Name a country with a population closest to 20,000,000',
      optimalMinDiff: 100_000, // Kazakhstan is 100k off
      topOptimal: [
        {
          entityId: kazakhstan.id,
          entityName: kazakhstan.name,
          value: kazakhstan.population,
          absDiff: 100_000,
          normalizedError: 0.005,
        },
      ],
    };

    // Kazakhstan is #1 closest -> Bullseye (+50 uncapped)
    const bullseyeShot = evaluateGuessShot(0, kazakhstan, spec);
    expect(bullseyeShot.isBullseye).toBe(true);
    expect(bullseyeShot.isSniperEligible).toBe(false);
    const bullseyeRes = computeRoundResult(spec, [bullseyeShot], false);
    expect(bullseyeRes.bonusType).toBe('bullseye');
    expect(bullseyeRes.totalScore).toBe(bullseyeShot.baseScore + 50);

    // Chile is 1.855% off on Shot 1 (not #1) -> Sniper eligible!
    const sniperShot = evaluateGuessShot(0, chile, spec);
    expect(sniperShot.isBullseye).toBe(false);
    expect(sniperShot.isSniperEligible).toBe(true);
    expect(sniperShot.tier).toBe('emerald');

    const sniperLockedRes = computeRoundResult(spec, [sniperShot], true);
    expect(sniperLockedRes.bonusType).toBe('sniper');
    expect(sniperLockedRes.totalScore).toBe(sniperShot.baseScore + 50);

    // Romania is 4.72% off -> Yellow tier, not Sniper
    const yellowShot = evaluateGuessShot(1, romania, spec);
    expect(yellowShot.tier).toBe('yellow');
    expect(yellowShot.isSniperEligible).toBe(false);

    // Best shot counts even if Shot 2 is worse and Shot 3 times out
    const multiRes = computeRoundResult(
      spec,
      [sniperShot, yellowShot, createTimeoutShot(2)],
      false,
    );
    expect(multiRes.bestShot?.entityId).toBe(chile.id);
    expect(multiRes.totalScore).toBe(sniperShot.baseScore);
  });

  it('supports Release Year Sniper eligibility at <= 1 year off', () => {
    const matrix = MOVIES.find((m) => m.id === 'the-matrix')!; // 1999
    const spec: RoundSpec = {
      roundIndex: 1,
      category: 'cinema',
      categoryTitle: 'CINEMA',
      metricId: 'releaseYear',
      target: 2000,
      promptStyle: 'classic',
      promptText: 'Name a movie released closest to 2000',
      optimalMinDiff: 0, // Gladiator is 2000
      topOptimal: [],
    };

    const shot = evaluateGuessShot(0, matrix, spec);
    expect(shot.isBullseye).toBe(false);
    expect(shot.isSniperEligible).toBe(true);
    expect(shot.displayDelta).toBe('1 YR');
  });
});
