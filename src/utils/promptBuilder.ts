import { CATEGORY_CONFIG, METRIC_CONFIGS } from '../data/catalog';
import type {
  AnyEntity,
  CategoryId,
  MetricConfig,
  MetricId,
  PromptStyle,
  RoundSpec,
} from '../types/game';
import { hasValidMetricValue } from './datasetLoader';
import { getNormalizedError } from './scoring';

export const MAX_PROMPT_LENGTH = 78;

export interface GeneratedPromptVariant {
  promptId: string;
  category: CategoryId;
  metricId: MetricId;
  target: number; // Always matches at least one real mainstream entity's exact value (0.0% Bullseye!)
  promptStyle: PromptStyle;
  promptText: string;
  excludedEntityIds: string[];
}

/**
 * Formats target numbers cleanly and naturally for short prompts:
 * e.g. 20,000,000 -> "20M", 130 min -> "2h 10m", 790 ($M) -> "$790M".
 */
function formatNaturalTarget(value: number, metric: MetricConfig): string {
  switch (metric.id) {
    case 'population':
    case 'landArea':
    case 'boxOffice':
    case 'weight':
    case 'annualVisitors':
    case 'copiesSold':
      return metric.formatCompact(value);
    case 'runtime': {
      const mins = Math.round(value);
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      if (h > 0 && m > 0) return `${h}h ${m}m`;
      if (h > 0) return `${h}h`;
      return `${mins} min`;
    }
    case 'lifespan':
      return `${Math.round(value)} years`;
    case 'storyHours':
      return `${Math.round(value)} hours`;
    case 'atomicMass':
      return `${Math.round(value)} u`;
    case 'meltingPoint':
      return `${Math.round(value)} C`;
    default:
      return metric.formatExact(value);
  }
}

function buildDirectPrompt(metric: MetricConfig, t: string): string {
  switch (metric.id) {
    case 'population':
      return `Name a country with a population near ${t}`;
    case 'landArea':
      return `Name a country with a land area near ${t}`;
    case 'highestPeak':
      return `Name a country whose highest peak is near ${t}`;
    case 'runtime':
      return `Name a movie around ${t} long`;
    case 'releaseYear':
      return `Name a movie released around ${t}`;
    case 'boxOffice':
      return `Name a movie that grossed near ${t}`;
    case 'atomicMass':
      return `Name an element with atomic mass near ${t}`;
    case 'meltingPoint':
      return `Name an element that melts near ${t}`;
    case 'atomicNumber':
      return `Name an element near atomic number ${t}`;
    case 'topSpeed':
      return `Name an animal with a top speed near ${t}`;
    case 'lifespan':
      return `Name an animal that lives about ${t}`;
    case 'weight':
      return `Name an animal weighing around ${t}`;
    case 'height':
      return `Name a famous landmark about ${t} tall`;
    case 'yearOpened':
      return `Name a famous landmark built around ${t}`;
    case 'annualVisitors':
      return `Name a landmark with about ${t} visitors/yr`;
    case 'copiesSold':
      return `Name a video game with sales near ${t} copies`;
    case 'storyHours':
      return `Name a video game taking about ${t} to beat`;
    case 'gameReleaseYear':
      return `Name a video game released around ${t}`;
    case 'calories':
      return `Name a food with about ${t} per 100g`;
    case 'protein':
      return `Name a food with about ${t} protein per 100g`;
    case 'carbs':
      return `Name a food with about ${t} carbs per 100g`;
    case 'eventYear':
      return `Name a historical event or invention near ${t}`;
  }
}

function buildQuestionPrompt(metric: MetricConfig, t: string): string {
  switch (metric.id) {
    case 'population':
      return `Which country has about ${t} people?`;
    case 'landArea':
      return `Which country covers about ${t}?`;
    case 'highestPeak':
      return `Which country's tallest peak is near ${t}?`;
    case 'runtime':
      return `Which movie runs for about ${t}?`;
    case 'releaseYear':
      return `Which movie came out in ${t}?`;
    case 'boxOffice':
      return `Which movie made around ${t} worldwide?`;
    case 'atomicMass':
      return `Which element has an atomic mass near ${t}?`;
    case 'meltingPoint':
      return `Which element melts around ${t}?`;
    case 'atomicNumber':
      return `Which element is atomic number ${t}?`;
    case 'topSpeed':
      return `Which animal tops out near ${t}?`;
    case 'lifespan':
      return `Which animal lives around ${t}?`;
    case 'weight':
      return `Which animal weighs about ${t}?`;
    case 'height':
      return `Which landmark stands about ${t} tall?`;
    case 'yearOpened':
      return `Which famous landmark opened in ${t}?`;
    case 'annualVisitors':
      return `Which landmark draws about ${t} visitors/yr?`;
    case 'copiesSold':
      return `Which game sold around ${t} copies?`;
    case 'storyHours':
      return `Which game takes about ${t} to beat?`;
    case 'gameReleaseYear':
      return `Which video game launched in ${t}?`;
    case 'calories':
      return `Which food has about ${t} per 100g?`;
    case 'protein':
      return `Which food packs about ${t} protein per 100g?`;
    case 'carbs':
      return `Which food has about ${t} carbs per 100g?`;
    case 'eventYear':
      return `What major event or invention happened in ${t}?`;
  }
}

function buildTwiceHalfPrompt(
  metric: MetricConfig,
  ratio: 2 | 0.5,
  anchorName: string,
): string | null {
  const word = ratio === 2 ? 'twice' : 'half';
  switch (metric.id) {
    case 'population':
      return `Name a country with ${word} the population of ${anchorName}`;
    case 'landArea':
      return `Name a country ${word} the size of ${anchorName}`;
    case 'highestPeak':
      return `Name a country with a peak ${word} as tall as ${anchorName}'s`;
    case 'boxOffice':
      return `Name a movie that earned ${word} as much as ${anchorName}`;
    case 'atomicMass':
      return `Name an element with ${word} the atomic mass of ${anchorName}`;
    case 'atomicNumber':
      return `Name an element with ${word} the atomic number of ${anchorName}`;
    case 'topSpeed':
      return `Name an animal ${word} as fast as a ${anchorName}`;
    case 'lifespan':
      return `Name an animal that lives ${word} as long as a ${anchorName}`;
    case 'weight':
      return `Name an animal ${word} the weight of a ${anchorName}`;
    case 'height':
      return `Name a landmark ${word} as tall as ${anchorName}`;
    case 'annualVisitors':
      return `Name a landmark with ${word} the visitors of ${anchorName}`;
    case 'copiesSold':
      return `Name a game with ${word} the sales of ${anchorName}`;
    case 'storyHours':
      return `Name a game ${word} as long as ${anchorName}`;
    case 'calories':
      return `Name a food with ${word} the calories of ${anchorName}`;
    case 'protein':
      return `Name a food with ${word} the protein of ${anchorName}`;
    case 'carbs':
      return `Name a food with ${word} the carbs of ${anchorName}`;
    default:
      return null;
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
    if (!hasValidMetricValue(entity, metric)) continue;
    const val = metric.getValue(entity);
    if (Math.abs(val - target) <= 1e-7) exactCount++;
    const err = getNormalizedError(val, target, metric);
    if (err <= 0.08 + 1e-9) within8Count++;
  }
  return exactCount >= 1 && within8Count >= 2;
}

/**
 * Generates short, natural, exact-answer calibration prompts across 3 clean styles:
 * - direct ("Name a country with a population near 40M")
 * - question ("Which country has about 40M people?")
 * - twice_half ("Name a country twice the size of France")
 *
 * All prompts are strictly <= 78 chars and target mainstream (coreTarget !== false) entities.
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
      if (e.coreTarget === false) return false;
      if (!hasValidMetricValue(e, metric)) return false;
      const v = metric.getValue(e);
      if (v <= 0) return false;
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
    if (v.promptText.length > MAX_PROMPT_LENGTH) return;
    if (seenIds.has(v.promptId)) return;
    const excl = new Set(v.excludedEntityIds);
    if (!hasExactAndNeighbors(v.target, dataset, metric, excl)) return;
    seenIds.add(v.promptId);
    variants.push(v);
  };

  for (let i = 0; i < coreEntities.length; i++) {
    const targetEntity = coreEntities[i];
    const targetVal = metric.getValue(targetEntity);
    const naturalTarget = formatNaturalTarget(targetVal, metric);

    // Style 1: Direct
    pushVariant({
      promptId: `${category}:${metricId}:direct:${targetEntity.id}`,
      category,
      metricId,
      target: targetVal,
      promptStyle: 'direct',
      promptText: buildDirectPrompt(metric, naturalTarget),
      excludedEntityIds: [],
    });

    // Style 2: Question
    pushVariant({
      promptId: `${category}:${metricId}:question:${targetEntity.id}`,
      category,
      metricId,
      target: targetVal,
      promptStyle: 'question',
      promptText: buildQuestionPrompt(metric, naturalTarget),
      excludedEntityIds: [],
    });

    // Style 3: Twice / Half (natural, short comparison without parenthetical math)
    if (metric.supportsRatio) {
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
          const text = buildTwiceHalfPrompt(metric, ratio, bestAnchor.name);
          if (text) {
            pushVariant({
              promptId: `${category}:${metricId}:ratio${ratio}:${bestAnchor.id}:${targetEntity.id}`,
              category,
              metricId,
              target: targetVal,
              promptStyle: 'twice_half',
              promptText: text,
              excludedEntityIds: [bestAnchor.id],
            });
            break;
          }
        }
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
    .filter((e) => !excludedSet.has(e.id) && hasValidMetricValue(e, metric))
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
    excludedEntityIds: variant.excludedEntityIds,
    optimalMinDiff: ranked[0]?.absDiff ?? 0,
    topOptimal: ranked.slice(0, 3),
  };
}
