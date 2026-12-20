import { CATEGORY_CONFIG, METRIC_CONFIGS, ROUNDS_PER_GAME } from '../data/catalog';
import type {
  CategoryId,
  DailyPuzzle,
  MetricId,
  PromptStyle,
  RoundSpec,
} from '../types/game';
import {
  buildRankedOptimal,
  generateDailyPuzzle,
  getEditionNumber,
  isValidTarget,
} from './dailyGenerator';

export interface ScheduledRoundJson {
  roundIndex: number;
  promptId: string;
  category: CategoryId;
  metricId: MetricId;
  target: number;
  promptStyle: PromptStyle;
  promptText: string;
  styleBadge?: string;
  excludedEntityIds?: string[];
  optimalToken: string;
}

export type MonthlyScheduleMap = Record<string, ScheduledRoundJson[]>;

const monthCache = new Map<string, MonthlyScheduleMap | null>();

function hydrateScheduledRounds(
  entries: ScheduledRoundJson[],
): RoundSpec[] | null {
  if (!Array.isArray(entries) || entries.length !== ROUNDS_PER_GAME) return null;

  const hydrated: RoundSpec[] = [];
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    const cat = CATEGORY_CONFIG[item?.category];
    const metric = METRIC_CONFIGS[item?.metricId];
    if (!cat || !metric || typeof item.target !== 'number') return null;
    if (metric.category !== cat.id) return null;

    const excludedIds = new Set(item.excludedEntityIds ?? []);
    if (!isValidTarget(item.target, cat.dataset, metric, excludedIds)) return null;

    const { optimalMinDiff, topOptimal } = buildRankedOptimal(
      item.target,
      cat.dataset,
      metric,
      excludedIds,
    );

    const promptText =
      item.promptText || metric.buildPrompt(metric.formatExact(item.target));

    hydrated.push({
      roundIndex: i,
      category: cat.id,
      categoryTitle: cat.title,
      metricId: metric.id,
      target: item.target,
      promptStyle: item.promptStyle ?? 'direct',
      promptText,
      styleBadge: item.styleBadge,
      excludedEntityIds: item.excludedEntityIds ?? [],
      optimalMinDiff,
      topOptimal,
    });
  }

  return hydrated;
}

async function fetchMonthSchedule(
  monthKey: string,
): Promise<MonthlyScheduleMap | null> {
  if (monthCache.has(monthKey)) {
    return monthCache.get(monthKey) ?? null;
  }

  try {
    const base = import.meta.env.BASE_URL ?? '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    const res = await fetch(`${normalizedBase}daily/${monthKey}.json`, {
      cache: 'no-cache',
    });
    if (!res.ok) {
      monthCache.set(monthKey, null);
      return null;
    }
    const data = (await res.json()) as MonthlyScheduleMap;
    monthCache.set(monthKey, data);
    return data;
  } catch {
    return null;
  }
}

export async function loadDailyPuzzleForDate(
  dateKey: string,
): Promise<DailyPuzzle> {
  const monthKey = dateKey.slice(0, 7);
  const monthData = await fetchMonthSchedule(monthKey);
  const scheduled = monthData?.[dateKey];

  if (scheduled) {
    const rounds = hydrateScheduledRounds(scheduled);
    if (rounds) {
      return {
        mode: 'daily',
        dateKey,
        editionNumber: getEditionNumber(dateKey),
        seedKey: `sweet-spot-monthly:${dateKey}`,
        rounds,
      };
    }
  }

  return generateDailyPuzzle(dateKey);
}
