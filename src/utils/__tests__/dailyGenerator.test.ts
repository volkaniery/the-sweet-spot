import { describe, expect, it } from 'vitest';
import {
  ALL_CATEGORIES,
  CATEGORY_CONFIG,
  METRIC_CONFIGS,
} from '../../data/catalog';
import {
  formatEditionTag,
  generateDailyPuzzle,
  generatePracticePuzzle,
  getEditionNumber,
  getLocalDateKey,
  isValidTarget,
} from '../dailyGenerator';

describe('Datasets & Deterministic Daily Generator (8 Rotating Topics)', () => {
  it('ensures all 8 datasets exceed 50 unique, well-formed entries', () => {
    expect(ALL_CATEGORIES).toHaveLength(8);

    for (const catId of ALL_CATEGORIES) {
      const list = CATEGORY_CONFIG[catId].dataset;
      expect(list.length, `${catId} dataset too small`).toBeGreaterThanOrEqual(50);

      const ids = new Set(list.map((e) => e.id));
      const names = new Set(list.map((e) => e.name.toLowerCase()));
      expect(ids.size, `Duplicate ID in ${catId}`).toBe(list.length);
      expect(names.size, `Duplicate name in ${catId}`).toBe(list.length);
    }

    // Movie titles must not contain "(1999)" year spoilers
    for (const movie of CATEGORY_CONFIG.cinema.dataset) {
      expect(movie.name).not.toMatch(/\(\d{4}\)/);
    }
  });

  it('produces deterministic daily puzzles with 3 distinct categories and exact 0% answers', () => {
    expect(getEditionNumber('2026-12-03')).toBe(1);
    expect(formatEditionTag(getEditionNumber('2026-12-03'))).toBe('#001');
    expect(getEditionNumber('2026-12-12')).toBe(10);

    const p1 = generateDailyPuzzle('2026-12-16');
    const p2 = generateDailyPuzzle('2026-12-16');
    const pNext = generateDailyPuzzle('2026-12-17');

    expect(p1).toEqual(p2);
    expect(new Set(p1.rounds.map((r) => r.category)).size).toBe(3);
    expect(p1.rounds.map((r) => r.promptText)).not.toEqual(
      pNext.rounds.map((r) => r.promptText),
    );
    for (const round of p1.rounds) {
      expect(round.optimalMinDiff).toBe(0);
    }
  });

  it('passes exact-answer (optimalMinDiff === 0) and dead-zone validation across 400 consecutive days', () => {
    const start = new Date(2026, 11, 3, 12, 0, 0);
    const seenCategories = new Set<string>();
    const seenStyles = new Set<string>();

    for (let day = 0; day < 400; day++) {
      const d = new Date(start.getTime() + day * 86_400_000);
      const key = getLocalDateKey(d);
      const puzzle = generateDailyPuzzle(key);

      expect(puzzle.rounds).toHaveLength(3);
      expect(new Set(puzzle.rounds.map((r) => r.category)).size).toBe(3);

      for (const round of puzzle.rounds) {
        seenCategories.add(round.category);
        seenStyles.add(round.promptStyle);

        const cat = CATEGORY_CONFIG[round.category];
        const metric = METRIC_CONFIGS[round.metricId];
        const excl = new Set(round.excludedEntityIds ?? []);

        expect(isValidTarget(round.target, cat.dataset, metric, excl)).toBe(true);
        expect(round.optimalMinDiff).toBe(0);
        if (round.metricId === 'meltingPoint') {
          expect(round.target).toBeGreaterThanOrEqual(150);
        }
        expect(round.topOptimal).toHaveLength(3);
        expect(round.topOptimal[0].absDiff).toBe(0);
      }
    }

    // All 8 topics and all 6 styles appear naturally over time
    expect(seenCategories.size).toBe(8);
    expect(seenStyles.size).toBeGreaterThanOrEqual(5);
  });

  it('generates valid independent Practice Mode puzzles', () => {
    const practiceA = generatePracticePuzzle('seed-alpha');
    const practiceB = generatePracticePuzzle('seed-beta');
    expect(practiceA.mode).toBe('practice');
    expect(practiceA.rounds).toHaveLength(3);
    expect(practiceA.seedKey).not.toBe(practiceB.seedKey);
  });
});
