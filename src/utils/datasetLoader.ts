import { CATEGORY_CONFIG } from '../data/catalog';
import type { AnyEntity, CategoryId, MetricConfig } from '../types/game';

const loadedDatasets = new Map<CategoryId, AnyEntity[]>();
const inflightLoads = new Map<CategoryId, Promise<AnyEntity[]>>();
const runtimeInjected = new Map<CategoryId, AnyEntity[]>();

/**
 * Checks whether an entity has a valid, usable numeric value for a given metric.
 * Allows harvested encyclopedic entities to participate in metrics they have data for
 * (e.g. a Wikidata film with releaseYear + runtime, without boxOffice).
 */
export function hasValidMetricValue(entity: AnyEntity, metric: MetricConfig): boolean {
  const val = metric.getValue(entity);
  if (typeof val !== 'number' || !Number.isFinite(val)) return false;

  // Negative/zero values are valid for melting points, historical/landmark years, and nutrition macros
  if (
    metric.id === 'meltingPoint' ||
    metric.id === 'eventYear' ||
    metric.id === 'yearOpened'
  ) {
    return true;
  }
  if (metric.id === 'calories' || metric.id === 'protein' || metric.id === 'carbs') {
    return val >= 0;
  }
  return val > 0;
}

export function filterDatasetForMetric(
  dataset: AnyEntity[],
  metric: MetricConfig,
): AnyEntity[] {
  return dataset.filter((e) => hasValidMetricValue(e, metric));
}

function combineWithRuntime(category: CategoryId, base: AnyEntity[]): AnyEntity[] {
  const injected = runtimeInjected.get(category);
  if (!injected || injected.length === 0) return base;
  const seen = new Set(base.map((e) => e.id));
  const extra = injected.filter((e) => !seen.has(e.id));
  return extra.length > 0 ? [...base, ...extra] : base;
}

/**
 * Synchronous accessor: returns the loaded encyclopedic dataset if available,
 * otherwise the instant bundled core dataset (plus any live-resolved entities).
 */
export function getLoadedCategoryDataset(category: CategoryId): AnyEntity[] {
  const base = loadedDatasets.get(category) ?? CATEGORY_CONFIG[category].dataset;
  return combineWithRuntime(category, base);
}

/**
 * Injects a live-resolved entity (e.g. from Wikidata / OpenFoodFacts) into the
 * category's runtime dataset so it can be confirmed, scored, and ranked.
 */
export function injectRuntimeEntity(category: CategoryId, entity: AnyEntity): AnyEntity[] {
  const existing = runtimeInjected.get(category) ?? [];
  if (!existing.some((e) => e.id === entity.id)) {
    runtimeInjected.set(category, [...existing, entity]);
  }
  return getLoadedCategoryDataset(category);
}

/**
 * Lazily fetches /datasets/<category>.json once per session and caches it.
 * Falls back cleanly to the bundled core dataset if offline or unavailable.
 */
export async function loadCategoryDataset(category: CategoryId): Promise<AnyEntity[]> {
  const cached = loadedDatasets.get(category);
  if (cached) return combineWithRuntime(category, cached);

  const pending = inflightLoads.get(category);
  if (pending) return pending;

  const core = CATEGORY_CONFIG[category].dataset;
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return combineWithRuntime(category, core);
  }

  const promise = (async () => {
    try {
      const res = await fetch(`/datasets/${category}.json`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return combineWithRuntime(category, core);
      const parsed = (await res.json()) as unknown;
      if (!Array.isArray(parsed) || parsed.length < core.length) {
        return combineWithRuntime(category, core);
      }
      loadedDatasets.set(category, parsed as AnyEntity[]);
      return combineWithRuntime(category, parsed as AnyEntity[]);
    } catch {
      return combineWithRuntime(category, core);
    } finally {
      inflightLoads.delete(category);
    }
  })();

  inflightLoads.set(category, promise);
  return promise;
}
