import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../../data/countries';
import { ELEMENTS } from '../../data/elements';
import { generateDailyPuzzle } from '../dailyGenerator';
import {
  findExactAvailableEntity,
  resolveAutocorrectEntity,
  searchEntities,
} from '../fuzzySearch';
import { computeNumberLineLayout } from '../numberLineScale';
import { buildShareText } from '../shareText';

const UI_RAW_SOURCES = import.meta.glob(
  ['../../App.tsx', '../../components/*.tsx'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('Fuzzy Autocomplete, Symmetric-Log Number Line & Share Guardrails', () => {
  it('matches aliases, chemical symbols, substrings, and minor typos while excluding duplicates', () => {
    const usa = searchEntities(COUNTRIES, 'USA', new Set());
    expect(usa[0]?.entity.id).toBe('united-states');

    const gold = searchEntities(ELEMENTS, 'Au', new Set());
    expect(gold[0]?.entity.id).toBe('gold');

    const typo = searchEntities(COUNTRIES, 'germny', new Set());
    expect(typo[0]?.entity.id).toBe('germany');

    const excluded = new Set(['germany']);
    expect(findExactAvailableEntity(COUNTRIES, 'Germany', excluded)).toBeNull();
    expect(findExactAvailableEntity(COUNTRIES, 'Atlantis', new Set())).toBeNull();

    // Autocorrect catches phonetic/typo guesses (e.g. crypton -> Krypton) without matching gibberish
    const kryptonFix = resolveAutocorrectEntity(ELEMENTS, 'crypton', new Set());
    expect(kryptonFix.status).toBe('corrected');
    if (kryptonFix.status === 'corrected') {
      expect(kryptonFix.entity.id).toBe('krypton');
    }
    expect(resolveAutocorrectEntity(ELEMENTS, 'xyzqwert', new Set()).status).toBe(
      'none',
    );
  });

  it('keeps close shots readable alongside extreme 70x outliers on the symmetric-log scale', () => {
    const layout = computeNumberLineLayout(20_000_000, 'population', [
      {
        id: 'shot-0',
        label: 'China',
        valueLabel: '1.41B',
        value: 1_410_710_000,
        tier: 'red',
        shotNumber: 1,
      },
      {
        id: 'shot-1',
        label: 'Australia',
        valueLabel: '26.6M',
        value: 26_638_000,
        tier: 'red',
        shotNumber: 2,
      },
      {
        id: 'shot-2',
        label: 'Romania',
        valueLabel: '19.1M',
        value: 19_056_000,
        tier: 'yellow',
        shotNumber: 3,
      },
    ]);

    expect(layout.targetPercent).toBe(50);
    const china = layout.pins.find((p) => p.id === 'shot-0')!;
    const australia = layout.pins.find((p) => p.id === 'shot-1')!;
    const romania = layout.pins.find((p) => p.id === 'shot-2')!;

    expect(china.percent).toBeLessThanOrEqual(94);
    expect(romania.percent).toBeLessThan(50);
    expect(australia.percent).toBeGreaterThan(50);
    // Close shots stay visually separated from 50% despite China's 1.41B outlier!
    expect(australia.percent - romania.percent).toBeGreaterThan(10);
  });

  it('formats WhatsApp share card with narrow <=22-char monospace block', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const share = buildShareText(
      puzzle,
      [
        {
          roundIndex: 0,
          category: 'geography',
          metricId: 'population',
          target: 20_000_000,
          shots: [
            { shotIndex: 0, kind: 'guess', baseScore: 600, tier: 'orange', isBullseye: false, isSniperEligible: false },
            { shotIndex: 1, kind: 'guess', baseScore: 820, tier: 'yellow', isBullseye: false, isSniperEligible: false },
            { shotIndex: 2, kind: 'guess', baseScore: 945, tier: 'bullseye', isBullseye: true, isSniperEligible: false },
          ],
          bestShot: null,
          baseScore: 945,
          bonusType: 'bullseye',
          bonusPoints: 50,
          totalScore: 995,
          bestNormalizedError: 0.011,
        },
        {
          roundIndex: 1,
          category: 'cinema',
          metricId: 'runtime',
          target: 120,
          shots: [
            { shotIndex: 0, kind: 'guess', baseScore: 960, tier: 'emerald', isBullseye: false, isSniperEligible: true },
          ],
          bestShot: null,
          baseScore: 960,
          bonusType: 'sniper',
          bonusPoints: 50,
          totalScore: 1010,
          bestNormalizedError: 0.015,
        },
        {
          roundIndex: 2,
          category: 'science',
          metricId: 'atomicMass',
          target: 65,
          shots: [
            { shotIndex: 0, kind: 'timeout', baseScore: 0, tier: 'timeout', isBullseye: false, isSniperEligible: false },
            { shotIndex: 1, kind: 'guess', baseScore: 885, tier: 'emerald', isBullseye: false, isSniperEligible: false },
            { shotIndex: 2, kind: 'guess', baseScore: 710, tier: 'yellow', isBullseye: false, isSniperEligible: false },
          ],
          bestShot: null,
          baseScore: 885,
          bonusType: 'none',
          bonusPoints: 0,
          totalScore: 885,
          bestNormalizedError: 0.019,
        },
      ],
      {
        gamesPlayed: 5,
        currentStreak: 4,
        bestStreak: 4,
        totalScoreSum: 14000,
        lastCompletedDate: '2026-12-03',
      },
    );

    expect(share).toContain('*SWEET SPOT* #001');
    const codeBlockMatch = share.match(/```\n([\s\S]*?)\n```/);
    expect(codeBlockMatch).not.toBeNull();
    const codeLines = codeBlockMatch![1].split('\n');
    for (const line of codeLines) {
      expect(line.length).toBeLessThanOrEqual(22);
    }
  });

  it('enforces ZERO emojis across all rendered React UI source files', () => {
    const entries = Object.entries(UI_RAW_SOURCES);
    expect(entries.length).toBeGreaterThanOrEqual(10);

    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const [filePath, content] of entries) {
      expect(
        emojiRegex.test(content),
        `Found forbidden emoji in ${filePath}`,
      ).toBe(false);
    }
  });
});
