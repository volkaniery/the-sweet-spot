import { describe, expect, it } from 'vitest';
import { ANIMALS } from '../../data/animals';
import { COUNTRIES } from '../../data/countries';
import { ELEMENTS } from '../../data/elements';
import { FOODS } from '../../data/foods';
import { LANDMARKS } from '../../data/landmarks';
import { MOVIES } from '../../data/movies';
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

    // Autocorrect catches phonetic/typo/plural/article guesses without matching gibberish
    const kryptonFix = resolveAutocorrectEntity(ELEMENTS, 'crypton', new Set());
    expect(kryptonFix.status).toBe('corrected');
    if (kryptonFix.status === 'corrected') expect(kryptonFix.entity.id).toBe('krypton');

    // Quaker parrot / monk parraket / quaker parot
    const quakerExact = resolveAutocorrectEntity(ANIMALS, 'quaker parrot', new Set());
    expect(quakerExact.status).toBe('exact');
    if (quakerExact.status === 'exact') expect(quakerExact.entity.id).toBe('monk-parakeet');

    const monkTypo = resolveAutocorrectEntity(ANIMALS, 'monk parraket', new Set());
    expect(monkTypo.status).toBe('corrected');
    if (monkTypo.status === 'corrected') expect(monkTypo.entity.id).toBe('monk-parakeet');

    const quakerTypo = resolveAutocorrectEntity(ANIMALS, 'quaker parot', new Set());
    expect(quakerTypo.status).toBe('corrected');
    if (quakerTypo.status === 'corrected') expect(quakerTypo.entity.id).toBe('monk-parakeet');

    // Phonetic, plural, partial, and article-stripped matches across categories
    const elefantFix = resolveAutocorrectEntity(ANIMALS, 'elefant', new Set());
    expect(elefantFix.status).toBe('corrected');
    if (elefantFix.status === 'corrected') expect(elefantFix.entity.id).toBe('african-elephant');

    const tigersPlural = resolveAutocorrectEntity(ANIMALS, 'tigers', new Set());
    expect(tigersPlural.status).toBe('exact');

    const godfatherNoThe = resolveAutocorrectEntity(MOVIES, 'godfather', new Set());
    expect(godfatherNoThe.status).toBe('exact');

    const statueLiberty = resolveAutocorrectEntity(LANDMARKS, 'statue liberty', new Set());
    expect(statueLiberty.status).toBe('exact');
    if (statueLiberty.status === 'exact') expect(statueLiberty.entity.id).toBe('statue-of-liberty');

    const statueTypo = resolveAutocorrectEntity(LANDMARKS, 'statue libery', new Set());
    expect(statueTypo.status).toBe('corrected');
    if (statueTypo.status === 'corrected') expect(statueTypo.entity.id).toBe('statue-of-liberty');

    const brocoliFix = resolveAutocorrectEntity(FOODS, 'brocoli', new Set());
    expect(brocoliFix.status).toBe('corrected');
    if (brocoliFix.status === 'corrected') expect(brocoliFix.entity.id).toBe('broccoli');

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

  it('formats WhatsApp share card with narrow <=22-char monospace block for full and partial runs', () => {
    const puzzle = generateDailyPuzzle('2026-12-03');
    const fullRounds = [
      {
        roundIndex: 0,
        category: 'geography' as const,
        metricId: 'population' as const,
        target: 20_000_000,
        shots: [
          { shotIndex: 0, kind: 'guess' as const, baseScore: 600, tier: 'orange' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 1, kind: 'guess' as const, baseScore: 820, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 2, kind: 'guess' as const, baseScore: 1000, tier: 'bullseye' as const, isBullseye: true, isSniperEligible: false },
        ],
        bestShot: null,
        baseScore: 1000,
        bonusType: 'bullseye' as const,
        bonusPoints: 50,
        totalScore: 1050,
        bestNormalizedError: 0,
      },
      {
        roundIndex: 1,
        category: 'cinema' as const,
        metricId: 'runtime' as const,
        target: 120,
        shots: [
          { shotIndex: 0, kind: 'guess' as const, baseScore: 960, tier: 'emerald' as const, isBullseye: false, isSniperEligible: true },
        ],
        bestShot: null,
        baseScore: 960,
        bonusType: 'sniper' as const,
        bonusPoints: 50,
        totalScore: 1010,
        bestNormalizedError: 0.015,
      },
      {
        roundIndex: 2,
        category: 'science' as const,
        metricId: 'atomicMass' as const,
        target: 65,
        shots: [
          { shotIndex: 0, kind: 'timeout' as const, baseScore: 0, tier: 'timeout' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 1, kind: 'guess' as const, baseScore: 885, tier: 'emerald' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 2, kind: 'guess' as const, baseScore: 710, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
        ],
        bestShot: null,
        baseScore: 885,
        bonusType: 'none' as const,
        bonusPoints: 0,
        totalScore: 885,
        bestNormalizedError: 0.019,
      },
      {
        roundIndex: 3,
        category: 'wildlife' as const,
        metricId: 'topSpeed' as const,
        target: 80,
        shots: [
          { shotIndex: 0, kind: 'guess' as const, baseScore: 750, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 1, kind: 'guess' as const, baseScore: 920, tier: 'emerald' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 2, kind: 'guess' as const, baseScore: 920, tier: 'emerald' as const, isBullseye: false, isSniperEligible: false },
        ],
        bestShot: null,
        baseScore: 920,
        bonusType: 'none' as const,
        bonusPoints: 0,
        totalScore: 920,
        bestNormalizedError: 0.01,
      },
      {
        roundIndex: 4,
        category: 'history' as const,
        metricId: 'eventYear' as const,
        target: 1969,
        shots: [
          { shotIndex: 0, kind: 'guess' as const, baseScore: 810, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 1, kind: 'guess' as const, baseScore: 810, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
          { shotIndex: 2, kind: 'guess' as const, baseScore: 810, tier: 'yellow' as const, isBullseye: false, isSniperEligible: false },
        ],
        bestShot: null,
        baseScore: 810,
        bonusType: 'none' as const,
        bonusPoints: 0,
        totalScore: 810,
        bestNormalizedError: 0.04,
      },
    ];

    const share = buildShareText(puzzle, fullRounds, {
      gamesPlayed: 5,
      currentStreak: 4,
      bestStreak: 4,
      totalScoreSum: 20000,
      lastCompletedDate: '2026-12-03',
    });

    expect(share).toContain('*THE SWEET SPOT* #001');
    expect(share).toContain('2026-12-03 \u00B7 COMPLETED 5/5');
    expect(share).toContain('FINAL SCORE  4675/5000');
    expect(share).toContain('BULLSEYES    1/5');
    expect(share).toContain('STREAK       4');

    const codeBlockMatch = share.match(/```\n([\s\S]*?)\n```/);
    expect(codeBlockMatch).not.toBeNull();
    for (const line of codeBlockMatch![1].split('\n')) {
      expect(line.length, `Line too wide for mobile WhatsApp: "${line}"`).toBeLessThanOrEqual(22);
    }

    // Also verify early-exit formatting
    const partialShare = buildShareText(puzzle, fullRounds.slice(0, 2));
    expect(partialShare).toContain('2026-12-03 \u00B7 ENDED @ R2');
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
