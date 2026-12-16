import {
  ALL_CATEGORIES,
  CATEGORY_CONFIG,
} from '../data/catalog';
import type {
  AnyEntity,
  CategoryId,
  DailyPuzzle,
  MetricConfig,
  PromptStyle,
  RankedOptimalEntry,
  RoundSpec,
} from '../types/game';
import {
  buildPromptVariantsForMetric,
  buildRoundSpecFromVariant,
  type GeneratedPromptVariant,
} from './promptBuilder';
import { getNormalizedError } from './scoring';

export const LAUNCH_EPOCH_DATE = '2026-12-03';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKeyLocalNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function getEditionNumber(dateKey: string): number {
  const epoch = parseDateKeyLocalNoon(LAUNCH_EPOCH_DATE);
  const current = parseDateKeyLocalNoon(dateKey);
  const diffDays = Math.round((current.getTime() - epoch.getTime()) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

export function formatEditionTag(editionNumber: number): string {
  return `#${String(editionNumber).padStart(3, '0')}`;
}

export function getMsUntilLocalMidnight(now: Date = new Date()): number {
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(0, tomorrow.getTime() - now.getTime());
}

export function formatCountdownHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/* Deterministic 32-bit hash + Mulberry32 PRNG */
export function hashSeedString(str: string): number {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return (h1 ^ h2 ^ h3 ^ h4) >>> 0;
}

export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function isValidTarget(
  target: number,
  dataset: AnyEntity[],
  metric: MetricConfig,
  excludedIds: Set<string> = new Set(),
): boolean {
  if (!Number.isFinite(target) || target <= 0) return false;
  if (metric.minTargetValue !== undefined && target < metric.minTargetValue) {
    return false;
  }

  let within8Pct = 0;
  let within4Pct = 0;
  for (const entity of dataset) {
    if (excludedIds.has(entity.id)) continue;
    const val = metric.getValue(entity);
    const err = getNormalizedError(val, target, metric);
    if (err <= 0.08 + 1e-9) within8Pct++;
    if (err <= 0.04 + 1e-9) within4Pct++;
  }
  return within8Pct >= 2 && within4Pct >= 1;
}

export function buildRankedOptimal(
  target: number,
  dataset: AnyEntity[],
  metric: MetricConfig,
  excludedIds: Set<string> = new Set(),
): { optimalMinDiff: number; topOptimal: RankedOptimalEntry[] } {
  const ranked: RankedOptimalEntry[] = dataset
    .filter((entity) => !excludedIds.has(entity.id))
    .map((entity) => {
      const value = metric.getValue(entity);
      const absDiff = Math.abs(value - target);
      const normalizedError = getNormalizedError(value, target, metric);
      return {
        entityId: entity.id,
        entityName: entity.name,
        badgeTag: entity.badgeTag,
        value,
        absDiff,
        normalizedError,
      };
    })
    .sort((a, b) => a.absDiff - b.absDiff || a.entityName.localeCompare(b.entityName));

  return {
    optimalMinDiff: ranked[0]?.absDiff ?? 0,
    topOptimal: ranked.slice(0, 3),
  };
}

// Memoized full variant bank per category for instant local fallback & Practice mode
const cachedVariantsByCategory = new Map<CategoryId, GeneratedPromptVariant[]>();

function getCategoryVariants(category: CategoryId): GeneratedPromptVariant[] {
  const existing = cachedVariantsByCategory.get(category);
  if (existing) return existing;
  const cat = CATEGORY_CONFIG[category];
  const all: GeneratedPromptVariant[] = [];
  for (const metricId of cat.metrics) {
    all.push(...buildPromptVariantsForMetric(category, metricId));
  }
  cachedVariantsByCategory.set(category, all);
  return all;
}

function generateThreeVariedRounds(rng: () => number): RoundSpec[] {
  // Shuffle all 8 categories deterministically and pick 3 distinct topics
  const shuffledCats = [...ALL_CATEGORIES];
  for (let i = shuffledCats.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledCats[i], shuffledCats[j]] = [shuffledCats[j], shuffledCats[i]];
  }
  const pickedCategories = shuffledCats.slice(0, 3);
  const usedStyles = new Set<PromptStyle>();

  return pickedCategories.map((category, roundIndex) => {
    const variants = getCategoryVariants(category);
    // Prefer a prompt style not yet used in today's 3 rounds
    const freshStyleVariants = variants.filter((v) => !usedStyles.has(v.promptStyle));
    const pool = freshStyleVariants.length > 0 ? freshStyleVariants : variants;

    // Weight non-classic styles slightly higher so runs feel lively and varied
    const nonClassic = pool.filter((v) => v.promptStyle !== 'classic');
    const chosenPool =
      nonClassic.length > 0 && rng() < 0.72 ? nonClassic : pool;

    const chosen = chosenPool[Math.floor(rng() * chosenPool.length)];
    usedStyles.add(chosen.promptStyle);
    return buildRoundSpecFromVariant(roundIndex, chosen);
  });
}

export function generateDailyPuzzle(dateKey: string = getLocalDateKey()): DailyPuzzle {
  const seedKey = `sweet-spot-daily-v2:${dateKey}`;
  const rng = createMulberry32(hashSeedString(seedKey));
  const editionNumber = getEditionNumber(dateKey);

  return {
    mode: 'daily',
    dateKey,
    editionNumber,
    seedKey,
    rounds: generateThreeVariedRounds(rng),
  };
}

export function generatePracticePuzzle(seedHint?: string): DailyPuzzle {
  const dateKey = getLocalDateKey();
  const seedKey =
    seedHint ??
    `sweet-spot-practice:${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const rng = createMulberry32(hashSeedString(seedKey));

  return {
    mode: 'practice',
    dateKey,
    editionNumber: getEditionNumber(dateKey),
    seedKey,
    rounds: generateThreeVariedRounds(rng),
  };
}
