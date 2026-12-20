import { describe, expect, it } from 'vitest';
import { CATEGORY_CONFIG, METRIC_CONFIGS } from '../../data/catalog';
import { decodeOptimalToken, encodeOptimalToken } from '../answerToken';
import { buildRankedOptimal, isValidTarget } from '../dailyGenerator';
import type { MonthlyScheduleMap } from '../dailyLoader';

const DAILY_MONTH_FILES = import.meta.glob('/public/daily/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, MonthlyScheduleMap>;

const ENCYCLOPEDIC_DATASETS = import.meta.glob('/public/datasets/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown[]>;

function daysBetween(earlierKey: string, laterKey: string): number {
  const [y1, m1, d1] = earlierKey.split('-').map(Number);
  const [y2, m2, d2] = laterKey.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

describe('CI Daily Schedule Audit (public/daily/*.json)', () => {
  it('encodes and decodes optimalToken deterministically', () => {
    const token = encodeOptimalToken('geography:population:classic:canada', 'canada');
    expect(token).toMatch(/^[0-9a-f]+$/);
    expect(token).not.toContain('canada');
    expect(decodeOptimalToken('geography:population:classic:canada', token)).toBe(
      'canada',
    );
  });

  it('audits all generated monthly schedules for 3 distinct categories, exact 0% answers, 150-day cooldown, <=1 repeat/day, and valid tokens', () => {
    const monthEntries = Object.entries(DAILY_MONTH_FILES).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    expect(monthEntries.length).toBeGreaterThanOrEqual(4);

    const allDays: Array<{ dateKey: string; rounds: MonthlyScheduleMap[string] }> = [];
    for (const [, monthMap] of monthEntries) {
      for (const dateKey of Object.keys(monthMap).sort()) {
        allDays.push({ dateKey, rounds: monthMap[dateKey] });
      }
    }
    allDays.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    expect(allDays.length).toBeGreaterThanOrEqual(100);

    const emojiRegex = /\p{Extended_Pictographic}/u;
    const lastSeenByPromptId = new Map<string, string>();
    const seenCategories = new Set<string>();
    const seenStyles = new Set<string>();

    for (const { dateKey, rounds } of allDays) {
      expect(rounds, `Expected 5 rounds on ${dateKey}`).toHaveLength(5);
      // Every day must feature 5 distinct categories
      expect(
        new Set(rounds.map((r) => r.category)).size,
        `Duplicate category on ${dateKey}`,
      ).toBe(5);

      const seenToday = new Set<string>();
      let recycledToday = 0;

      for (const round of rounds) {
        seenCategories.add(round.category);
        seenStyles.add(round.promptStyle);
        expect(['direct', 'question', 'twice_half']).toContain(round.promptStyle);

        expect(seenToday.has(round.promptId), `Duplicate prompt on ${dateKey}`).toBe(
          false,
        );
        seenToday.add(round.promptId);

        const cat = CATEGORY_CONFIG[round.category];
        const metric = METRIC_CONFIGS[round.metricId];
        expect(cat).toBeDefined();
        expect(metric).toBeDefined();
        expect(metric.category).toBe(round.category);

        const excl = new Set(round.excludedEntityIds ?? []);
        expect(
          isValidTarget(round.target, cat.dataset, metric, excl),
          `Invalid target ${round.promptId} on ${dateKey}`,
        ).toBe(true);
        if (round.metricId === 'meltingPoint') {
          expect(round.target).toBeGreaterThanOrEqual(150);
        }

        // Short, natural mobile-safe prompt length (<= 78 chars) & zero emojis
        expect(round.promptText.length, `Prompt too long: "${round.promptText}"`).toBeLessThanOrEqual(78);
        expect(emojiRegex.test(round.promptText)).toBe(false);

        // Verify exact 0.0% on-point Bullseye answer exists & optimalToken decodes to an exact #1 entity
        const { optimalMinDiff } = buildRankedOptimal(
          round.target,
          cat.dataset,
          metric,
          excl,
        );
        expect(
          optimalMinDiff,
          `Missing exact 0% answer for ${round.promptId} on ${dateKey}`,
        ).toBe(0);
        const decodedId = decodeOptimalToken(round.promptId, round.optimalToken);
        const decodedEntity = cat.dataset.find((e) => e.id === decodedId);
        expect(decodedEntity, `Bad optimalToken on ${dateKey} ${round.promptId}`).toBeDefined();
        expect(
          Math.abs(metric.getValue(decodedEntity!) - round.target),
          `optimalToken entity not exact on ${dateKey} ${round.promptId}`,
        ).toBeLessThanOrEqual(optimalMinDiff + 1e-7);

        // Verify 150-day hard cooldown & <= 1 repeat per daily
        const prevDate = lastSeenByPromptId.get(round.promptId);
        if (prevDate) {
          const gapDays = daysBetween(prevDate, dateKey);
          expect(
            gapDays,
            `Repeat gap too short (${gapDays}d) for ${round.promptId} (${prevDate} -> ${dateKey})`,
          ).toBeGreaterThanOrEqual(150);
          recycledToday++;
        }
        lastSeenByPromptId.set(round.promptId, dateKey);
      }

      expect(
        recycledToday,
        `Too many recycled prompts (${recycledToday}) on ${dateKey}`,
      ).toBeLessThanOrEqual(1);
    }

    // Confirm real variety across the generated 4-month schedule
    expect(seenCategories.size).toBe(8);
    expect(seenStyles.size).toBe(3);

    // Confirm encyclopedic datasets are built and comprehensive
    expect(CATEGORY_CONFIG.science.dataset.length).toBe(118);
    expect(ENCYCLOPEDIC_DATASETS['/public/datasets/geography.json']?.length ?? 0).toBeGreaterThanOrEqual(210);
    expect(ENCYCLOPEDIC_DATASETS['/public/datasets/cinema.json']?.length ?? 0).toBeGreaterThanOrEqual(500);
    expect(ENCYCLOPEDIC_DATASETS['/public/datasets/history.json']?.length ?? 0).toBeGreaterThanOrEqual(200);
  });
});
