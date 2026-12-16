import type { AnyEntity } from '../types/game';

function normalizeSearchToken(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactSearchToken(s: string): string {
  return normalizeSearchToken(s).replace(/\s+/g, '');
}

/**
 * Scores how well `query` matches `candidate` (higher is better, 0 = no match).
 * Supports exact match, prefix, word-boundary prefix, substring, and ordered fuzzy subsequence.
 */
function scoreStringMatch(
  normQuery: string,
  compactQuery: string,
  candidate: string,
  isAlias: boolean,
): number {
  const normCand = normalizeSearchToken(candidate);
  const compactCand = normCand.replace(/\s+/g, '');
  if (!normCand || !compactQuery) return 0;

  const aliasPenalty = isAlias ? 25 : 0;

  // 1. Exact full match
  if (normCand === normQuery || compactCand === compactQuery) {
    return 1000 - aliasPenalty;
  }

  // 2. Starts with query
  if (normCand.startsWith(normQuery) || compactCand.startsWith(compactQuery)) {
    return 860 - Math.min(80, normCand.length - normQuery.length) - aliasPenalty;
  }

  // 3. Word-boundary prefix (e.g. "dark knight" in "the dark knight", "zealand" in "new zealand")
  const words = normCand.split(' ');
  for (let i = 0; i < words.length; i++) {
    if (words[i].startsWith(normQuery)) {
      return 760 - i * 15 - aliasPenalty;
    }
  }

  // 4. Direct substring match
  const subIdx = compactCand.indexOf(compactQuery);
  if (subIdx !== -1) {
    return 640 - Math.min(100, subIdx * 8) - aliasPenalty;
  }

  // 5. Ordered fuzzy character subsequence (forgiving minor typos / missing letters for queries >= 2 chars)
  if (compactQuery.length >= 2) {
    let qIdx = 0;
    let firstMatch = -1;
    let lastMatch = -1;
    let consecutiveBonus = 0;

    for (let cIdx = 0; cIdx < compactCand.length && qIdx < compactQuery.length; cIdx++) {
      if (compactCand[cIdx] === compactQuery[qIdx]) {
        if (firstMatch === -1) firstMatch = cIdx;
        if (lastMatch === cIdx - 1) consecutiveBonus += 18;
        lastMatch = cIdx;
        qIdx++;
      }
    }

    if (qIdx === compactQuery.length) {
      const span = lastMatch - firstMatch + 1;
      const gapCount = span - compactQuery.length;
      // Reject super-loose scattered character matches across long titles
      if (gapCount <= Math.max(2, Math.floor(compactQuery.length * 0.8))) {
        return Math.max(120, 420 + consecutiveBonus - gapCount * 28 - firstMatch * 10 - aliasPenalty);
      }
    }
  }

  return 0;
}

export interface SearchMatchResult {
  entity: AnyEntity;
  score: number;
  alreadyGuessed: boolean;
}

export function searchEntities(
  dataset: AnyEntity[],
  rawQuery: string,
  excludedIds: Set<string>,
  limit = 6,
): SearchMatchResult[] {
  const normQuery = normalizeSearchToken(rawQuery);
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return [];

  const scored: SearchMatchResult[] = [];

  for (const entity of dataset) {
    let bestScore = scoreStringMatch(normQuery, compactQuery, entity.name, false);

    if (entity.aliases) {
      for (const alias of entity.aliases) {
        // Avoid matching single-letter element symbols inside fuzzy mode unless exact/prefix
        if (alias.length === 1 && compactQuery.length > 1) continue;
        const aliasScore = scoreStringMatch(normQuery, compactQuery, alias, true);
        if (aliasScore > bestScore) bestScore = aliasScore;
      }
    }

    if (bestScore > 0) {
      scored.push({
        entity,
        score: bestScore,
        alreadyGuessed: excludedIds.has(entity.id),
      });
    }
  }

  scored.sort((a, b) => {
    // Prefer available guesses over already-guessed ones unless exact match
    if (a.alreadyGuessed !== b.alreadyGuessed && Math.abs(a.score - b.score) < 250) {
      return a.alreadyGuessed ? 1 : -1;
    }
    if (b.score !== a.score) return b.score - a.score;
    return a.entity.name.localeCompare(b.entity.name);
  });

  return scored.slice(0, limit);
}

export function findExactAvailableEntity(
  dataset: AnyEntity[],
  rawQuery: string,
  excludedIds: Set<string>,
): AnyEntity | null {
  const normQuery = normalizeSearchToken(rawQuery);
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return null;

  for (const entity of dataset) {
    if (excludedIds.has(entity.id)) continue;
    if (
      normalizeSearchToken(entity.name) === normQuery ||
      compactSearchToken(entity.name) === compactQuery
    ) {
      return entity;
    }
    if (entity.aliases) {
      for (const alias of entity.aliases) {
        if (
          normalizeSearchToken(alias) === normQuery ||
          compactSearchToken(alias) === compactQuery
        ) {
          return entity;
        }
      }
    }
  }
  return null;
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export type AutocorrectResolution =
  | { status: 'empty' }
  | { status: 'exact'; entity: AnyEntity }
  | { status: 'corrected'; entity: AnyEntity }
  | { status: 'excluded'; entity: AnyEntity }
  | { status: 'none' };

/**
 * Resolves free-typed user input without a suggestion dropdown:
 * - 'exact': verbatim name or alias match (ready to submit)
 * - 'corrected': close typo/fuzzy autocorrect match (shown inline, never auto-submitted silently)
 * - 'excluded': matches an already-guessed or anchor entity
 * - 'none': no confident match in dataset
 */
export function resolveAutocorrectEntity(
  dataset: AnyEntity[],
  rawQuery: string,
  excludedIds: Set<string>,
): AutocorrectResolution {
  const normQuery = normalizeSearchToken(rawQuery);
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return { status: 'empty' };

  // 1. Check exact name or alias match first
  for (const entity of dataset) {
    const names = [entity.name, ...(entity.aliases ?? [])];
    for (const label of names) {
      if (
        normalizeSearchToken(label) === normQuery ||
        compactSearchToken(label) === compactQuery
      ) {
        if (excludedIds.has(entity.id)) {
          return { status: 'excluded', entity };
        }
        return { status: 'exact', entity };
      }
    }
  }

  // Require at least 3 chars for typo autocorrect (single/2-letter symbols already matched above)
  if (compactQuery.length < 3) return { status: 'none' };

  // 2. Find closest typo match via Levenshtein distance or strong prefix/substring match
  let bestEntity: AnyEntity | null = null;
  let bestScore = Infinity; // lower is better

  for (const entity of dataset) {
    const labels = [entity.name, ...(entity.aliases ?? [])];
    for (const label of labels) {
      const compactLabel = compactSearchToken(label);
      if (compactLabel.length < 3) continue;

      // Exact prefix on >= 4 chars (e.g. "argentin" -> "Argentina", "incpet" handled by Levenshtein)
      if (
        compactQuery.length >= 4 &&
        compactLabel.startsWith(compactQuery) &&
        compactLabel.length - compactQuery.length <= 4
      ) {
        const prefixPenalty = (compactLabel.length - compactQuery.length) * 0.25;
        if (prefixPenalty < bestScore) {
          bestScore = prefixPenalty;
          bestEntity = entity;
        }
      }

      const dist = levenshteinDistance(compactQuery, compactLabel);
      const maxLen = Math.max(compactQuery.length, compactLabel.length);
      const maxAllowedDist =
        maxLen <= 5 ? 1 : maxLen <= 9 ? 2 : Math.min(4, Math.floor(maxLen * 0.3));

      if (dist <= maxAllowedDist && dist < bestScore) {
        bestScore = dist;
        bestEntity = entity;
      }
    }
  }

  if (!bestEntity) return { status: 'none' };
  if (excludedIds.has(bestEntity.id)) {
    return { status: 'excluded', entity: bestEntity };
  }
  return { status: 'corrected', entity: bestEntity };
}
