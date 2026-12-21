import type { AnyEntity, CategoryId, MetricId } from '../types/game';

export interface LiveResolveResult {
  found: boolean;
  entity?: AnyEntity;
  source?: 'wikidata' | 'openfoodfacts';
}

const TIMEOUT_MS = 1800;

async function fetchJsonWithTimeout(url: string, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function slugifyLive(prefix: string, name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `live-${prefix}-${slug || 'entity'}`;
}

function stripWrapperWordsForLive(raw: string): string {
  return raw
    .trim()
    .replace(
      /\b(invention|invented|discovery|discovered|founded|founding|launch|launched|release|released|creation|created|event|milestone|animal|bird|fish|movie|film|video game|game|food|landmark)\b/gi,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------------- OPEN FOOD FACTS (FOOD) ---------------- */
async function resolveFromOpenFoodFacts(
  query: string,
  metricId: MetricId,
): Promise<LiveResolveResult> {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    query,
  )}&search_simple=1&action=process&json=1&page_size=6&fields=product_name,nutriments`;

  const data = (await fetchJsonWithTimeout(url)) as {
    products?: Array<{
      product_name?: string;
      nutriments?: Record<string, unknown>;
    }>;
  } | null;

  const products = data?.products;
  if (!Array.isArray(products) || products.length === 0) return { found: false };

  for (const p of products) {
    const name = typeof p.product_name === 'string' ? p.product_name.trim() : '';
    if (!name || name.length < 2 || name.length > 60) continue;
    const n = p.nutriments ?? {};
    const kcal = Number(n['energy-kcal_100g']);
    const protein = Number(n['proteins_100g']);
    const carbs = Number(n['carbohydrates_100g']);

    const hasMetric =
      (metricId === 'calories' && Number.isFinite(kcal) && kcal >= 0 && kcal <= 950) ||
      (metricId === 'protein' && Number.isFinite(protein) && protein >= 0 && protein <= 100) ||
      (metricId === 'carbs' && Number.isFinite(carbs) && carbs >= 0 && carbs <= 100);

    if (!hasMetric) continue;

    return {
      found: true,
      source: 'openfoodfacts',
      entity: {
        id: slugifyLive('off', name),
        name,
        familiarity: 60,
        coreTarget: false,
        calories: Number.isFinite(kcal) ? Math.round(kcal) : Number.NaN,
        protein: Number.isFinite(protein) ? Math.round(protein * 10) / 10 : Number.NaN,
        carbs: Number.isFinite(carbs) ? Math.round(carbs * 10) / 10 : Number.NaN,
      },
    };
  }
  return { found: false };
}

/* ---------------- WIKIDATA CORS API ---------------- */
type WdClaim = {
  mainsnak?: {
    datavalue?: {
      value?: {
        amount?: string;
        time?: string;
        id?: string;
      };
    };
  };
};

function readWdQuantity(claims: Record<string, WdClaim[]>, prop: string): number | undefined {
  const list = claims[prop];
  if (!Array.isArray(list)) return undefined;
  for (const c of list) {
    const raw = c?.mainsnak?.datavalue?.value?.amount;
    if (typeof raw === 'string') {
      const n = Number(raw);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function readWdYear(claims: Record<string, WdClaim[]>, props: string[]): number | undefined {
  for (const prop of props) {
    const list = claims[prop];
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      const raw = c?.mainsnak?.datavalue?.value?.time;
      if (typeof raw === 'string') {
        const match = raw.match(/^([+-]\d{4,})-/);
        if (match) {
          const yr = Number(match[1]);
          if (Number.isFinite(yr) && yr >= -3500 && yr <= 2026) return yr;
        }
      }
    }
  }
  return undefined;
}

function readWdInstanceIds(claims: Record<string, WdClaim[]>): Set<string> {
  const out = new Set<string>();
  const list = claims.P31;
  if (!Array.isArray(list)) return out;
  for (const c of list) {
    const id = c?.mainsnak?.datavalue?.value?.id;
    if (typeof id === 'string') out.add(id);
  }
  return out;
}

async function resolveFromWikidata(
  query: string,
  category: CategoryId,
  metricId: MetricId,
): Promise<LiveResolveResult> {
  const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    query,
  )}&language=en&format=json&limit=5&origin=*`;

  const searchRes = (await fetchJsonWithTimeout(searchUrl)) as {
    search?: Array<{ id?: string; label?: string; description?: string }>;
  } | null;

  const hits = searchRes?.search;
  if (!Array.isArray(hits) || hits.length === 0) return { found: false };

  const ids = hits
    .map((h) => h.id)
    .filter((id): id is string => typeof id === 'string' && /^Q\d+$/.test(id));
  if (ids.length === 0) return { found: false };

  const entityUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join(
    '|',
  )}&props=labels|claims&languages=en&format=json&origin=*`;

  const entityRes = (await fetchJsonWithTimeout(entityUrl)) as {
    entities?: Record<
      string,
      {
        id?: string;
        labels?: { en?: { value?: string } };
        claims?: Record<string, WdClaim[]>;
      }
    >;
  } | null;

  const entitiesMap = entityRes?.entities;
  if (!entitiesMap) return { found: false };

  for (const qid of ids) {
    const item = entitiesMap[qid];
    if (!item?.claims) continue;
    const label = item.labels?.en?.value?.trim();
    if (!label || label.length > 68) continue;

    const claims = item.claims;
    const p31 = readWdInstanceIds(claims);

    if (category === 'geography') {
      const pop = readWdQuantity(claims, 'P1082');
      const area = readWdQuantity(claims, 'P2046');
      const isPlace = p31.has('Q3624078') || p31.has('Q6256') || p31.has('Q161243');
      if (!isPlace) continue;
      if (metricId === 'population' && pop && pop > 500) {
        return {
          found: true,
          source: 'wikidata',
          entity: {
            id: `live-wd-${qid}`,
            name: label,
            familiarity: 65,
            coreTarget: false,
            population: Math.round(pop),
            landArea: area ? Math.round(area) : Number.NaN,
            highestPeak: Number.NaN,
          },
        };
      }
      if (metricId === 'landArea' && area && area > 1) {
        return {
          found: true,
          source: 'wikidata',
          entity: {
            id: `live-wd-${qid}`,
            name: label,
            familiarity: 65,
            coreTarget: false,
            population: pop ? Math.round(pop) : Number.NaN,
            landArea: Math.round(area),
            highestPeak: Number.NaN,
          },
        };
      }
    }

    if (category === 'cinema') {
      if (!p31.has('Q11424') && !p31.has('Q24862') && !p31.has('Q202866')) continue;
      const releaseYear = readWdYear(claims, ['P577']);
      const runtime = readWdQuantity(claims, 'P2047');
      const boRaw = readWdQuantity(claims, 'P2142');
      const boxOffice = boRaw && boRaw >= 1_000_000 ? Math.round(boRaw / 1_000_000) : Number.NaN;

      const valid =
        (metricId === 'releaseYear' && releaseYear !== undefined && releaseYear >= 1900) ||
        (metricId === 'runtime' && runtime !== undefined && runtime >= 40 && runtime <= 360) ||
        (metricId === 'boxOffice' && Number.isFinite(boxOffice) && boxOffice > 0);
      if (!valid) continue;

      return {
        found: true,
        source: 'wikidata',
        entity: {
          id: `live-wd-${qid}`,
          name: label,
          familiarity: 65,
          coreTarget: false,
          releaseYear: releaseYear ?? Number.NaN,
          runtime: runtime ? Math.round(runtime) : Number.NaN,
          boxOffice,
        },
      };
    }

    if (category === 'gaming') {
      if (!p31.has('Q7889')) continue;
      const releaseYear = readWdYear(claims, ['P577']);
      const unitsRaw = readWdQuantity(claims, 'P2664');
      const copiesSold =
        unitsRaw && unitsRaw >= 50_000
          ? Math.round((unitsRaw / 1_000_000) * 10) / 10
          : Number.NaN;
      const valid =
        (metricId === 'gameReleaseYear' && releaseYear !== undefined && releaseYear >= 1970) ||
        (metricId === 'copiesSold' && Number.isFinite(copiesSold) && copiesSold > 0);
      if (valid) {
        return {
          found: true,
          source: 'wikidata',
          entity: {
            id: `live-wd-${qid}`,
            name: label,
            familiarity: 65,
            coreTarget: false,
            releaseYear: releaseYear ?? Number.NaN,
            copiesSold,
            storyHours: Number.NaN,
          },
        };
      }
    }

    if (category === 'wildlife') {
      if (!p31.has('Q16521') && !p31.has('Q38829')) continue;
      const lifespan = readWdQuantity(claims, 'P2250');
      const weight = readWdQuantity(claims, 'P2067');
      const speed = readWdQuantity(claims, 'P2052');
      const valid =
        (metricId === 'lifespan' && lifespan !== undefined && lifespan >= 1 && lifespan <= 250) ||
        (metricId === 'weight' && weight !== undefined && weight > 0.001 && weight <= 200000) ||
        (metricId === 'topSpeed' && speed !== undefined && speed > 0.5 && speed <= 400);
      if (!valid) continue;

      return {
        found: true,
        source: 'wikidata',
        entity: {
          id: `live-wd-${qid}`,
          name: label,
          familiarity: 65,
          coreTarget: false,
          lifespan: lifespan ? Math.round(lifespan) : Number.NaN,
          weight: weight ? Math.round(weight * 100) / 100 : Number.NaN,
          topSpeed: speed ? Math.round(speed * 10) / 10 : Number.NaN,
        },
      };
    }

    if (category === 'landmarks') {
      // Reject human biographies (Q5)
      if (p31.has('Q5')) continue;
      const heightRaw = readWdQuantity(claims, 'P2048') ?? readWdQuantity(claims, 'P2044');
      const yearOpened = readWdYear(claims, ['P1619', 'P571', 'P580']);
      const visitorsRaw = readWdQuantity(claims, 'P1174');
      const annualVisitors =
        visitorsRaw && visitorsRaw >= 10_000
          ? Math.round((visitorsRaw / 1_000_000) * 100) / 100
          : Number.NaN;
      const valid =
        (metricId === 'height' && heightRaw !== undefined && heightRaw >= 3 && heightRaw <= 9000) ||
        (metricId === 'yearOpened' && yearOpened !== undefined && yearOpened >= -3500) ||
        (metricId === 'annualVisitors' && Number.isFinite(annualVisitors) && annualVisitors > 0);
      if (!valid) continue;

      return {
        found: true,
        source: 'wikidata',
        entity: {
          id: `live-wd-${qid}`,
          name: label,
          familiarity: 65,
          coreTarget: false,
          height: heightRaw ? Math.round(heightRaw) : Number.NaN,
          yearOpened: yearOpened ?? Number.NaN,
          annualVisitors,
        },
      };
    }

    if (category === 'history') {
      // Reject human biographies (Q5) unless it's a clearly dated event/organization/invention
      if (p31.has('Q5')) continue;
      const eventYear = readWdYear(claims, ['P585', 'P580', 'P575', 'P571', 'P577']);
      if (eventYear !== undefined && eventYear >= 1000 && eventYear <= 2026) {
        return {
          found: true,
          source: 'wikidata',
          entity: {
            id: `live-wd-${qid}`,
            name: label,
            familiarity: 65,
            coreTarget: false,
            eventYear,
          },
        };
      }
    }
  }

  return { found: false };
}

/**
 * Live zero-key encyclopedia fallback (Wikidata CORS + OpenFoodFacts CORS).
 * Called ONLY when the player presses CONFIRM on an unrecognized answer.
 */
export async function resolveLiveEntity(
  rawQuery: string,
  category: CategoryId,
  metricId: MetricId,
): Promise<LiveResolveResult> {
  const cleaned = stripWrapperWordsForLive(rawQuery) || rawQuery.trim();
  if (cleaned.length < 2) return { found: false };

  // All 118 IUPAC chemical elements are already bundled locally.
  if (category === 'science') return { found: false };

  if (category === 'food') {
    return resolveFromOpenFoodFacts(cleaned, metricId);
  }

  return resolveFromWikidata(cleaned, category, metricId);
}
