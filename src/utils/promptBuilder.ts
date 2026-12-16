import { CATEGORY_CONFIG, METRIC_CONFIGS } from '../data/catalog';
import type {
  AnyEntity,
  CategoryId,
  MetricConfig,
  MetricId,
  PromptStyle,
  RoundSpec,
} from '../types/game';
import { getNormalizedError } from './scoring';

export interface GeneratedPromptVariant {
  promptId: string;
  category: CategoryId;
  metricId: MetricId;
  target: number; // Always matches at least one real entity's exact value (0.0% Bullseye!)
  promptStyle: PromptStyle;
  promptText: string;
  styleBadge?: string;
  excludedEntityIds: string[];
}

function formatOffsetAmount(diff: number, metric: MetricConfig): string {
  if (metric.errorMode === 'yearGap') {
    const yrs = Math.round(diff);
    return yrs === 1 ? '1 year' : `${yrs} years`;
  }
  if (metric.id === 'atomicNumber') {
    return `${Math.round(diff)}`;
  }
  return metric.formatExact(diff);
}

function getOffsetAdjectives(metric: MetricConfig): { more: string; less: string } {
  if (metric.errorMode === 'yearGap') return { more: 'AFTER', less: 'BEFORE' };
  switch (metric.id) {
    case 'height':
    case 'highestPeak':
      return { more: 'TALLER than', less: 'SHORTER than' };
    case 'runtime':
    case 'storyHours':
    case 'lifespan':
      return { more: 'LONGER than', less: 'SHORTER than' };
    case 'topSpeed':
      return { more: 'FASTER than', less: 'SLOWER than' };
    case 'weight':
      return { more: 'HEAVIER than', less: 'LIGHTER than' };
    case 'meltingPoint':
      return { more: 'HOTTER than', less: 'COOLER than' };
    default:
      return { more: 'MORE than', less: 'LESS than' };
  }
}

function buildMysteryPrompt(
  entityNoun: string,
  metric: MetricConfig,
  formattedTarget: string,
): string {
  if (metric.errorMode === 'yearGap') {
    return `Which ${entityNoun} belongs to the exact year ${formattedTarget}?`;
  }
  switch (metric.id) {
    case 'meltingPoint':
      return `Which element melts at exactly ${formattedTarget}?`;
    case 'runtime':
      return `Which movie runs for exactly ${formattedTarget}?`;
    case 'topSpeed':
      return `Which animal tops out at exactly ${formattedTarget}?`;
    case 'height':
      return `Which landmark stands exactly ${formattedTarget} tall?`;
    case 'calories':
      return `Which food has exactly ${formattedTarget} per 100g?`;
    case 'highestPeak':
      return `Which country's highest peak reaches exactly ${formattedTarget}?`;
    default:
      return `Pinpoint the exact ${entityNoun} with ${metric.label.toLowerCase()} of ${formattedTarget}`;
  }
}

/**
 * Checks that excluding any anchor entities, at least 1 exact target (0% error)
 * AND at least 1 other neighbor within 8% error exist in the dataset.
 */
export function hasExactAndNeighbors(
  target: number,
  dataset: AnyEntity[],
  metric: MetricConfig,
  excludedIds: Set<string>,
): boolean {
  if (!Number.isFinite(target) || target <= 0) return false;
  if (metric.minTargetValue !== undefined && target < metric.minTargetValue) {
    return false;
  }
  let exactCount = 0;
  let within8Count = 0;
  for (const entity of dataset) {
    if (excludedIds.has(entity.id)) continue;
    const val = metric.getValue(entity);
    if (Math.abs(val - target) <= 1e-7) exactCount++;
    const err = getNormalizedError(val, target, metric);
    if (err <= 0.08 + 1e-9) within8Count++;
  }
  return exactCount >= 1 && within8Count >= 2;
}

/**
 * Generates a rich bank of exact-answer calibration prompts across up to 6 distinct
 * question styles for a given category + metric.
 */
export function buildPromptVariantsForMetric(
  category: CategoryId,
  metricId: MetricId,
): GeneratedPromptVariant[] {
  const cat = CATEGORY_CONFIG[category];
  const metric = METRIC_CONFIGS[metricId];
  const dataset = cat.dataset;

  const sorted = [...dataset]
    .filter((e) => {
      const v = metric.getValue(e);
      if (!Number.isFinite(v) || v <= 0) return false;
      if (metric.minTargetValue !== undefined && v < metric.minTargetValue) return false;
      return true;
    })
    .sort((a, b) => metric.getValue(a) - metric.getValue(b));

  if (sorted.length < 6) return [];

  const p15Idx = Math.floor((sorted.length - 1) * 0.12);
  const p85Idx = Math.ceil((sorted.length - 1) * 0.88);
  const coreEntities = sorted.slice(p15Idx, p85Idx + 1);

  const variants: GeneratedPromptVariant[] = [];
  const seenIds = new Set<string>();

  const pushVariant = (v: GeneratedPromptVariant) => {
    if (v.promptText.length > 145) return;
    if (seenIds.has(v.promptId)) return;
    const excl = new Set(v.excludedEntityIds);
    if (!hasExactAndNeighbors(v.target, dataset, metric, excl)) return;
    seenIds.add(v.promptId);
    variants.push(v);
  };

  const isSingleMetricCategory = cat.metrics.length === 1;

  for (let i = 0; i < coreEntities.length; i++) {
    const targetEntity = coreEntities[i];
    const targetVal = metric.getValue(targetEntity);
    const formattedTarget = metric.formatExact(targetVal);

    // Style 1: Classic Exact Target / Style 2: Mystery Stat
    if (isSingleMetricCategory || i % 2 === 0) {
      pushVariant({
        promptId: `${category}:${metricId}:classic:${targetEntity.id}`,
        category,
        metricId,
        target: targetVal,
        promptStyle: 'classic',
        promptText: metric.buildPrompt(formattedTarget),
        excludedEntityIds: [],
      });
    }
    if (isSingleMetricCategory || i % 2 === 1) {
      pushVariant({
        promptId: `${category}:${metricId}:mystery:${targetEntity.id}`,
        category,
        metricId,
        target: targetVal,
        promptStyle: 'mystery_stat',
        promptText: buildMysteryPrompt(cat.entityNoun, metric, formattedTarget),
        styleBadge: 'EXACT STAT',
        excludedEntityIds: [],
      });
    }

    // Style 3: Anchor Ratio (DOUBLE / HALF) — only when an anchor is within 2.5% of exact 2x or 0.5x!
    if (metric.supportsRatio && metric.buildRatioPrompt) {
      for (const ratio of [2, 0.5] as const) {
        const idealAnchorVal = targetVal / ratio;
        let bestAnchor: AnyEntity | null = null;
        let bestRelDiff = Infinity;
        for (const cand of sorted) {
          if (cand.id === targetEntity.id) continue;
          const cv = metric.getValue(cand);
          const relDiff = Math.abs(cv - idealAnchorVal) / Math.max(1e-9, idealAnchorVal);
          if (relDiff < bestRelDiff) {
            bestRelDiff = relDiff;
            bestAnchor = cand;
          }
        }
        if (bestAnchor && bestRelDiff <= 0.025) {
          const ratioWord = ratio === 2 ? 'DOUBLE' : 'HALF';
          pushVariant({
            promptId: `${category}:${metricId}:ratio${ratio}:${bestAnchor.id}:${targetEntity.id}`,
            category,
            metricId,
            target: targetVal,
            promptStyle: 'anchor_ratio',
            promptText: metric.buildRatioPrompt(
              ratioWord,
              bestAnchor.name,
              metric.formatExact(metric.getValue(bestAnchor)),
            ),
            styleBadge: ratio === 2 ? 'DOUBLE ANCHOR' : 'HALF ANCHOR',
            excludedEntityIds: [bestAnchor.id],
          });
          break; // at most 1 ratio variant per target entity
        }
      }
    }

    // Style 4: Gap Offset (+/- exact difference from a nearby recognizable anchor)
    if (isSingleMetricCategory || i % 2 === 1) {
      const partnerOffsets = isSingleMetricCategory ? [4, -5] : [4];
      for (const deltaIdx of partnerOffsets) {
        const partnerIdx =
          i + deltaIdx >= 0 && i + deltaIdx < sorted.length
            ? i + deltaIdx
            : i - deltaIdx;
        const anchor = sorted[partnerIdx];
        if (anchor && anchor.id !== targetEntity.id) {
          const anchorVal = metric.getValue(anchor);
          const rawDiff = targetVal - anchorVal;
          const absDiff = Math.abs(rawDiff);
          if (absDiff > 0) {
            const adj = getOffsetAdjectives(metric);
            const dirWord = rawDiff > 0 ? adj.more : adj.less;
            const formattedDiff = formatOffsetAmount(absDiff, metric);
            const anchorFmt = metric.formatExact(anchorVal);
            const text =
              metric.errorMode === 'yearGap'
                ? `Name a ${cat.entityNoun} ${formattedDiff} ${dirWord} ${anchor.name} (${anchorFmt})`
                : `Name a ${cat.entityNoun} with ${formattedDiff} ${dirWord} ${anchor.name} (${anchorFmt})`;

            pushVariant({
              promptId: `${category}:${metricId}:offset:${anchor.id}:${targetEntity.id}`,
              category,
              metricId,
              target: targetVal,
              promptStyle: 'gap_offset',
              promptText: text,
              styleBadge: rawDiff > 0 ? 'OFFSET +' : 'OFFSET -',
              excludedEntityIds: [anchor.id],
            });
          }
        }
      }
    }

    // Style 6: Midpoint (dead center between A and B)
    if (i % 3 === 0) {
      // Look for A < target < B where (A+B)/2 is within 2.5% of targetVal
      let foundMid: { low: AnyEntity; high: AnyEntity } | null = null;
      const targetPosInSorted = sorted.findIndex((e) => e.id === targetEntity.id);
      for (let step = 3; step <= 10 && !foundMid; step++) {
        const low = sorted[targetPosInSorted - step];
        const high = sorted[targetPosInSorted + step];
        if (!low || !high) continue;
        const mid = (metric.getValue(low) + metric.getValue(high)) / 2;
        const err = getNormalizedError(mid, targetVal, metric);
        if (err <= 0.025) {
          foundMid = { low, high };
        }
      }
      if (foundMid) {
        const lowFmt = metric.formatCompact(metric.getValue(foundMid.low));
        const highFmt = metric.formatCompact(metric.getValue(foundMid.high));
        pushVariant({
          promptId: `${category}:${metricId}:mid:${foundMid.low.id}:${foundMid.high.id}:${targetEntity.id}`,
          category,
          metricId,
          target: targetVal,
          promptStyle: 'midpoint',
          promptText: `Name a ${cat.entityNoun} halfway in ${metric.label.toLowerCase()} between ${foundMid.low.name} (${lowFmt}) and ${foundMid.high.name} (${highFmt})`,
          styleBadge: 'MIDPOINT',
          excludedEntityIds: [foundMid.low.id, foundMid.high.id],
        });
      }
    }
  }

  return variants;
}

export function buildRoundSpecFromVariant(
  roundIndex: number,
  variant: GeneratedPromptVariant,
): RoundSpec {
  const cat = CATEGORY_CONFIG[variant.category];
  const metric = METRIC_CONFIGS[variant.metricId];
  const excludedSet = new Set(variant.excludedEntityIds);

  const ranked = cat.dataset
    .filter((e) => !excludedSet.has(e.id))
    .map((entity) => {
      const value = metric.getValue(entity);
      const absDiff = Math.abs(value - variant.target);
      const normalizedError = getNormalizedError(value, variant.target, metric);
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
    roundIndex,
    category: variant.category,
    categoryTitle: cat.title,
    metricId: variant.metricId,
    target: variant.target,
    promptStyle: variant.promptStyle,
    promptText: variant.promptText,
    styleBadge: variant.styleBadge,
    excludedEntityIds: variant.excludedEntityIds,
    optimalMinDiff: ranked[0]?.absDiff ?? 0,
    topOptimal: ranked.slice(0, 3),
  };
}
