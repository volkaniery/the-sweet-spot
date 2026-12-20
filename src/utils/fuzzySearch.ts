import type { AnyEntity } from '../types/game';

const STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'de', 'to']);

function normalizeSearchToken(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLeadingArticle(s: string): string {
  return s.replace(/^(the|a|an)\s+/, '');
}

function singularizeWord(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('es') && !w.endsWith('ees')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) {
    return w.slice(0, -1);
  }
  return w;
}

function compactSearchToken(s: string): string {
  return stripLeadingArticle(normalizeSearchToken(s)).replace(/\s+/g, '');
}

function toMeaningfulWords(s: string): string[] {
  const words = normalizeSearchToken(s)
    .split(' ')
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w))
    .map(singularizeWord);
  return words.length > 0 ? words : normalizeSearchToken(s).split(' ').filter(Boolean);
}

/**
 * Lightweight phonetic folding so everyday misspellings like "crypton",
 * "monk parraket", "quaker parot", "elefant", "brocoli", "coloseum" match cleanly.
 */
function toPhoneticKey(s: string): string {
  const base = compactSearchToken(s);
  return base
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance:
 * treats adjacent transpositions ("gremany" -> "germany", "incpetion" -> "inception") as 1 edit.
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const d: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        best = Math.min(best, d[i - 2][j - 2] + 1);
      }
      d[i][j] = best;
    }
  }
  return d[m][n];
}

function scoreStringMatch(
  normQuery: string,
  compactQuery: string,
  candidate: string,
  isAlias: boolean,
): number {
  const normCand = normalizeSearchToken(candidate);
  const compactCand = compactSearchToken(candidate);
  if (!normCand || !compactQuery) return 0;

  const aliasPenalty = isAlias ? 25 : 0;

  if (normCand === normQuery || compactCand === compactQuery) {
    return 1000 - aliasPenalty;
  }
  if (normCand.startsWith(normQuery) || compactCand.startsWith(compactQuery)) {
    return 860 - Math.min(80, normCand.length - normQuery.length) - aliasPenalty;
  }

  const words = normCand.split(' ');
  for (let i = 0; i < words.length; i++) {
    if (words[i].startsWith(normQuery)) {
      return 760 - i * 15 - aliasPenalty;
    }
  }

  const subIdx = compactCand.indexOf(compactQuery);
  if (subIdx !== -1) {
    return 640 - Math.min(100, subIdx * 8) - aliasPenalty;
  }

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
      if (gapCount <= Math.max(2, Math.floor(compactQuery.length * 0.8))) {
        return Math.max(
          120,
          420 + consecutiveBonus - gapCount * 28 - firstMatch * 10 - aliasPenalty,
        );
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
  const normQuery = stripLeadingArticle(normalizeSearchToken(rawQuery));
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return null;

  for (const entity of dataset) {
    if (excludedIds.has(entity.id)) continue;
    const labels = [entity.name, ...(entity.aliases ?? [])];
    for (const label of labels) {
      if (
        stripLeadingArticle(normalizeSearchToken(label)) === normQuery ||
        compactSearchToken(label) === compactQuery
      ) {
        return entity;
      }
    }
  }
  return null;
}

export type AutocorrectResolution =
  | { status: 'empty' }
  | { status: 'exact'; entity: AnyEntity }
  | { status: 'corrected'; entity: AnyEntity; matchedLabel: string }
  | { status: 'excluded'; entity: AnyEntity }
  | { status: 'none' };

/**
 * Forgiving autocorrect matcher (no dropdown):
 * - 'exact': exact name, alias, plural, or article-stripped match (ready to submit)
 * - 'corrected': phonetic, transposition, typo, prefix, or multi-word token match
 *   (shown inline; waits for user confirmation mid-shot)
 * - 'excluded': matches an already-guessed or prompt anchor entity
 * - 'none': no confident match in dataset
 */
export function resolveAutocorrectEntity(
  dataset: AnyEntity[],
  rawQuery: string,
  excludedIds: Set<string>,
): AutocorrectResolution {
  const normQuery = stripLeadingArticle(normalizeSearchToken(rawQuery));
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return { status: 'empty' };

  const queryWords = toMeaningfulWords(rawQuery);
  const singularCompactQuery = queryWords.join('');

  // 1. Exact match (name, alias, article-stripped, or simple plural)
  for (const entity of dataset) {
    const labels = [entity.name, ...(entity.aliases ?? [])];
    for (const label of labels) {
      const normLabel = stripLeadingArticle(normalizeSearchToken(label));
      const compactLabel = compactSearchToken(label);
      const singularCompactLabel = toMeaningfulWords(label).join('');

      if (
        normLabel === normQuery ||
        compactLabel === compactQuery ||
        (singularCompactQuery.length >= 3 && singularCompactLabel === singularCompactQuery)
      ) {
        if (excludedIds.has(entity.id)) {
          return { status: 'excluded', entity };
        }
        return { status: 'exact', entity };
      }
    }
  }

  // Require at least 3 chars for typo/phonetic autocorrect
  if (compactQuery.length < 3) return { status: 'none' };

  const queryPhonetic = toPhoneticKey(rawQuery);

  let bestEntity: AnyEntity | null = null;
  let bestLabel = '';
  let bestScore = Infinity; // lower is better

  for (const entity of dataset) {
    const labels = [entity.name, ...(entity.aliases ?? [])];
    for (const label of labels) {
      const compactLabel = compactSearchToken(label);
      if (compactLabel.length < 3) continue;

      const labelPhonetic = toPhoneticKey(label);
      const labelWords = toMeaningfulWords(label);

      // A. Exact phonetic match (e.g. "crypton" -> "Krypton", "monk parraket" -> "Monk Parakeet", "elefant" -> "Elephant")
      if (queryPhonetic.length >= 3 && queryPhonetic === labelPhonetic) {
        const s = 0.05;
        if (s < bestScore) {
          bestScore = s;
          bestEntity = entity;
          bestLabel = label;
        }
        continue;
      }

      // B. Phonetic Damerau-Levenshtein (catches double letters + c/k + ph/f + vowel typos simultaneously)
      const pDist = damerauLevenshtein(queryPhonetic, labelPhonetic);
      const pMaxLen = Math.max(queryPhonetic.length, labelPhonetic.length);
      const pAllowed =
        pMaxLen <= 5 ? 1 : pMaxLen <= 9 ? 2 : Math.min(4, Math.floor(pMaxLen * 0.34));
      if (pDist <= pAllowed) {
        const s = pDist * 0.9 + Math.abs(compactQuery.length - compactLabel.length) * 0.08;
        if (s < bestScore) {
          bestScore = s;
          bestEntity = entity;
          bestLabel = label;
        }
      }

      // C. Standard Damerau-Levenshtein on compact string
      const dist = damerauLevenshtein(compactQuery, compactLabel);
      const maxLen = Math.max(compactQuery.length, compactLabel.length);
      const maxAllowed =
        maxLen <= 5 ? 1 : maxLen <= 9 ? 2 : Math.min(4, Math.floor(maxLen * 0.32));
      if (dist <= maxAllowed && dist < bestScore) {
        bestScore = dist;
        bestEntity = entity;
        bestLabel = label;
      }

      // D. Strong prefix match (e.g. "argentin" -> "Argentina", "eifel" -> "Eiffel Tower")
      if (
        compactQuery.length >= 4 &&
        (compactLabel.startsWith(compactQuery) ||
          labelPhonetic.startsWith(queryPhonetic))
      ) {
        const extraRatio =
          (compactLabel.length - compactQuery.length) / Math.max(1, compactLabel.length);
        if (extraRatio <= 0.55) {
          const s = 0.4 + extraRatio;
          if (s < bestScore) {
            bestScore = s;
            bestEntity = entity;
            bestLabel = label;
          }
        }
      }

      // E. Multi-word token fuzzy match (every typed word closely matches a word in the label, e.g. "quaker parot", "statue liberty")
      if (queryWords.length >= 1 && labelWords.length >= queryWords.length) {
        let allWordsMatched = true;
        let totalWordErr = 0;

        for (const qw of queryWords) {
          if (qw.length < 3 && queryWords.length === 1) {
            allWordsMatched = false;
            break;
          }
          const qwp = toPhoneticKey(qw);
          let bestWordErr = Infinity;
          for (const lw of labelWords) {
            const lwp = toPhoneticKey(lw);
            const wd = Math.min(
              damerauLevenshtein(qw, lw),
              damerauLevenshtein(qwp, lwp),
            );
            const wLimit =
              Math.max(qw.length, lw.length) <= 4
                ? 1
                : Math.min(2, Math.floor(Math.max(qw.length, lw.length) * 0.34));
            if (wd <= wLimit && wd < bestWordErr) {
              bestWordErr = wd;
            }
          }
          if (bestWordErr === Infinity) {
            allWordsMatched = false;
            break;
          }
          totalWordErr += bestWordErr;
        }

        if (allWordsMatched) {
          const coverageGap = (labelWords.length - queryWords.length) * 0.35;
          const s = 0.3 + totalWordErr / queryWords.length + coverageGap;
          if (s < bestScore) {
            bestScore = s;
            bestEntity = entity;
            bestLabel = label;
          }
        }
      }
    }
  }

  if (!bestEntity) return { status: 'none' };
  if (excludedIds.has(bestEntity.id)) {
    return { status: 'excluded', entity: bestEntity };
  }
  return { status: 'corrected', entity: bestEntity, matchedLabel: bestLabel };
}
