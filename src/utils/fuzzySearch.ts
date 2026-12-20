import type { AnyEntity } from '../types/game';

const STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'de', 'to', 'for', 'on', 'at', 'by']);

const WRAPPER_WORDS = new Set([
  'invention',
  'invented',
  'inventor',
  'discovery',
  'discovered',
  'founded',
  'founding',
  'founder',
  'launch',
  'launched',
  'release',
  'released',
  'creation',
  'created',
  'start',
  'started',
  'began',
  'fall',
  'sinking',
  'event',
  'milestone',
  'history',
  'historical',
  'country',
  'republic',
  'kingdom',
  'nation',
  'animal',
  'bird',
  'fish',
  'mammal',
  'reptile',
  'insect',
  'pet',
  'wild',
  'food',
  'dish',
  'meal',
  'fruit',
  'vegetable',
  'raw',
  'cooked',
  'fresh',
  'baked',
  'fried',
  'roasted',
  'boiled',
  'grilled',
  'movie',
  'film',
  'cinema',
  'video',
  'game',
  'landmark',
  'monument',
  'element',
  'chemical',
  'atom',
  'metal',
  'gas',
]);

const ROMAN_TO_ARABIC: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
  xi: '11',
  xii: '12',
  xiii: '13',
  xiv: '14',
  xv: '15',
  xvi: '16',
  xvii: '17',
  xviii: '18',
  xix: '19',
  xx: '20',
};

const QWERTY_POS: Record<string, [number, number]> = {
  '1': [0, -1], '2': [1, -1], '3': [2, -1], '4': [3, -1], '5': [4, -1],
  '6': [5, -1], '7': [6, -1], '8': [7, -1], '9': [8, -1], '0': [9, -1],
  q: [0, 0], w: [1, 0], e: [2, 0], r: [3, 0], t: [4, 0],
  y: [5, 0], u: [6, 0], i: [7, 0], o: [8, 0], p: [9, 0],
  a: [0.25, 1], s: [1.25, 1], d: [2.25, 1], f: [3.25, 1], g: [4.25, 1],
  h: [5.25, 1], j: [6.25, 1], k: [7.25, 1], l: [8.25, 1],
  z: [0.75, 2], x: [1.75, 2], c: [2.75, 2], v: [3.75, 2], b: [4.75, 2],
  n: [5.75, 2], m: [6.75, 2],
};

function qwertySubCost(chA: string, chB: string): number {
  if (chA === chB) return 0;
  const pA = QWERTY_POS[chA];
  const pB = QWERTY_POS[chB];
  if (pA && pB) {
    const dx = pA[0] - pB[0];
    const dy = pA[1] - pB[1];
    if (dx * dx + dy * dy <= 1.65) return 0.5;
  }
  return 1.0;
}

function normalizeSearchToken(s: string): string {
  const cleaned = s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  // Normalize standalone Roman numerals (ii..xx -> 2..20)
  return cleaned
    .split(' ')
    .map((w) => ROMAN_TO_ARABIC[w] ?? w)
    .join(' ');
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

function stripWrapperWords(raw: string): string | null {
  const words = normalizeSearchToken(raw).split(' ').filter(Boolean);
  if (words.length < 2) return null;
  const filtered = words.filter((w) => !WRAPPER_WORDS.has(w) && !STOP_WORDS.has(w));
  if (filtered.length === 0 || filtered.length === words.length) return null;
  return filtered.join(' ');
}

/**
 * Phonetic + silent-letter folding for everyday misspellings:
 * "crypton" -> "kripton", "monk parraket" -> "monkparaket",
 * "elefant" -> "elefant", "phillipines" -> "filipines", "coloseum" -> "koloseum".
 */
function toPhoneticKey(s: string): string {
  const base = compactSearchToken(s);
  return base
    .replace(/^kn/, 'n')
    .replace(/^wr/, 'r')
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/gh/g, 'g')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Vowel-flex skeleton (keeps first character + all consonants, collapses doubles):
 * catches "avacado" == "avocado", "chocalate" == "chocolate", "columbia" == "colombia",
 * "parraket" == "parakeet", "brocoli" == "broccoli", "spagetti" == "spaghetti".
 */
function toConsonantSkeleton(s: string): string {
  const p = toPhoneticKey(s);
  if (p.length < 4) return p;
  return p[0] + p.slice(1).replace(/[aeiou]/g, '');
}

/**
 * Build initialism acronyms for multi-word labels (e.g. "World War 2" -> "ww2",
 * "Lord of the Rings" -> "lotr", "Grand Theft Auto 5" -> "gta5").
 */
function buildAcronyms(label: string): string[] {
  const rawWords = normalizeSearchToken(label).split(' ').filter(Boolean);
  if (rawWords.length < 2) return [];
  const full = rawWords.map((w) => (/^\d+$/.test(w) ? w : w[0])).join('');
  const meaningful = rawWords
    .filter((w) => !STOP_WORDS.has(w))
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join('');
  const out = new Set<string>();
  if (full.length >= 2) out.add(full);
  if (meaningful.length >= 2) out.add(meaningful);
  return [...out];
}

/**
 * QWERTY-weighted Optimal String Alignment (Damerau-Levenshtein) distance:
 * - adjacent QWERTY key substitution costs 0.5 ("facenook" -> "facebook" = 0.5)
 * - adjacent transposition costs 0.8 ("gremnay" -> "germany" = 1.6)
 * - other substitution / insertion / deletion costs 1.0
 */
function qwertyDamerauDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  // Quick lower-bound length-diff bailout for speed on large datasets
  if (Math.abs(m - n) > 4) return Math.abs(m - n);

  const d: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = qwertySubCost(a[i - 1], b[j - 1]);
      let best = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + subCost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        best = Math.min(best, d[i - 2][j - 2] + 0.8);
      }
      d[i][j] = best;
    }
  }
  return d[m][n];
}

interface PreparedLabel {
  label: string;
  norm: string;
  compact: string;
  singularCompact: string;
  phonetic: string;
  skeleton: string;
  words: string[];
  acronyms: string[];
  isAlias: boolean;
}

interface PreparedEntity {
  entity: AnyEntity;
  familiarity: number;
  labels: PreparedLabel[];
}

const preparedCache = new WeakMap<AnyEntity[], PreparedEntity[]>();

function getPreparedDataset(dataset: AnyEntity[]): PreparedEntity[] {
  const cached = preparedCache.get(dataset);
  if (cached) return cached;

  const prepared: PreparedEntity[] = dataset.map((entity) => {
    const rawLabels: Array<{ text: string; isAlias: boolean }> = [
      { text: entity.name, isAlias: false },
      ...(entity.aliases ?? []).map((a) => ({ text: a, isAlias: true })),
    ];
    const labels: PreparedLabel[] = rawLabels.map(({ text, isAlias }) => {
      const norm = stripLeadingArticle(normalizeSearchToken(text));
      const compact = norm.replace(/\s+/g, '');
      const words = toMeaningfulWords(text);
      return {
        label: text,
        norm,
        compact,
        singularCompact: words.join(''),
        phonetic: toPhoneticKey(text),
        skeleton: toConsonantSkeleton(text),
        words,
        acronyms: buildAcronyms(text),
        isAlias,
      };
    });
    return {
      entity,
      familiarity: entity.familiarity ?? 100,
      labels,
    };
  });

  preparedCache.set(dataset, prepared);
  return prepared;
}

function familiarityBonus(familiarity: number): number {
  return Math.min(0.24, (Math.max(0, familiarity) / 220) * 0.24);
}

function maxAllowedDistance(maxLen: number): number {
  if (maxLen <= 4) return 0.95;
  if (maxLen <= 6) return 1.55;
  if (maxLen <= 10) return 2.25;
  return Math.min(3.5, maxLen * 0.31);
}

interface ScoredCandidate {
  entity: AnyEntity;
  matchedLabel: string;
  score: number; // lower is better
  familiarity: number;
  isBroadMatch: boolean;
}

function scoreCandidatesPass(
  prepared: PreparedEntity[],
  rawQuery: string,
  extraPenalty: number,
): ScoredCandidate[] {
  const compactQuery = compactSearchToken(rawQuery);
  if (compactQuery.length < 2) return [];

  const queryPhonetic = toPhoneticKey(rawQuery);
  const querySkeleton = toConsonantSkeleton(rawQuery);
  const queryWords = toMeaningfulWords(rawQuery);

  const results: ScoredCandidate[] = [];

  for (const item of prepared) {
    let bestScore = Infinity;
    let bestLabel = item.entity.name;
    let bestIsBroad = false;

    for (const lbl of item.labels) {
      // Exact acronym match (e.g. "ww2", "lotr", "botw", "gta5")
      if (lbl.acronyms.includes(compactQuery)) {
        const s = 0.12 + (lbl.isAlias ? 0.05 : 0);
        if (s < bestScore) {
          bestScore = s;
          bestLabel = lbl.label;
          bestIsBroad = false;
        }
        continue;
      }

      if (compactQuery.length < 3 || lbl.compact.length < 3) continue;

      // A. Exact phonetic match ("crypton" -> "Krypton", "elefant" -> "Elephant")
      if (queryPhonetic.length >= 3 && queryPhonetic === lbl.phonetic) {
        const s = 0.06 + (lbl.isAlias ? 0.04 : 0);
        if (s < bestScore) {
          bestScore = s;
          bestLabel = lbl.label;
          bestIsBroad = false;
        }
        continue;
      }

      // B. Exact consonant skeleton match for >= 5 chars ("avacado" -> "Avocado", "brocoli" -> "Broccoli")
      if (
        compactQuery.length >= 5 &&
        querySkeleton.length >= 4 &&
        querySkeleton === lbl.skeleton &&
        Math.abs(compactQuery.length - lbl.compact.length) <= 2
      ) {
        const s = 0.22 + (lbl.isAlias ? 0.04 : 0);
        if (s < bestScore) {
          bestScore = s;
          bestLabel = lbl.label;
          bestIsBroad = false;
        }
      }

      // C. QWERTY-weighted Damerau-Levenshtein on compact string
      const maxLen = Math.max(compactQuery.length, lbl.compact.length);
      const allowed = maxAllowedDistance(maxLen);
      const qDist = qwertyDamerauDistance(compactQuery, lbl.compact);
      if (qDist <= allowed) {
        const s = qDist + (lbl.isAlias ? 0.06 : 0);
        if (s < bestScore) {
          bestScore = s;
          bestLabel = lbl.label;
          bestIsBroad = false;
        }
      }

      // D. Phonetic QWERTY-weighted Damerau-Levenshtein
      const pMaxLen = Math.max(queryPhonetic.length, lbl.phonetic.length);
      const pAllowed = maxAllowedDistance(pMaxLen);
      const pDist = qwertyDamerauDistance(queryPhonetic, lbl.phonetic);
      if (pDist <= pAllowed) {
        const s =
          pDist * 0.92 +
          Math.abs(compactQuery.length - lbl.compact.length) * 0.08 +
          (lbl.isAlias ? 0.06 : 0);
        if (s < bestScore) {
          bestScore = s;
          bestLabel = lbl.label;
          bestIsBroad = false;
        }
      }

      // E. Strong prefix match ("argentin" -> "Argentina", "eifel" -> "Eiffel Tower")
      if (
        compactQuery.length >= 4 &&
        (lbl.compact.startsWith(compactQuery) ||
          lbl.phonetic.startsWith(queryPhonetic))
      ) {
        const extraRatio =
          (lbl.compact.length - compactQuery.length) / Math.max(1, lbl.compact.length);
        if (extraRatio <= 0.62) {
          const s = 0.38 + extraRatio * 0.8 + (lbl.isAlias ? 0.05 : 0);
          if (s < bestScore) {
            bestScore = s;
            bestLabel = lbl.label;
            bestIsBroad = extraRatio > 0.35;
          }
        }
      }

      // F. Multi-word token fuzzy match (every typed word matches a word in the label)
      if (queryWords.length >= 1 && lbl.words.length >= queryWords.length) {
        let allWordsMatched = true;
        let totalWordErr = 0;

        for (const qw of queryWords) {
          if (qw.length < 3 && queryWords.length === 1) {
            allWordsMatched = false;
            break;
          }
          const qwp = toPhoneticKey(qw);
          const qws = toConsonantSkeleton(qw);
          let bestWordErr = Infinity;

          for (const lw of lbl.words) {
            const lwp = toPhoneticKey(lw);
            const lws = toConsonantSkeleton(lw);
            if (qw === lw || qwp === lwp) {
              bestWordErr = 0;
              break;
            }
            if (qw.length >= 5 && qws.length >= 4 && qws === lws && Math.abs(qw.length - lw.length) <= 2) {
              bestWordErr = Math.min(bestWordErr, 0.25);
              continue;
            }
            const wd = Math.min(
              qwertyDamerauDistance(qw, lw),
              qwertyDamerauDistance(qwp, lwp),
            );
            const wMax = Math.max(qw.length, lw.length);
            const wLimit = wMax <= 4 ? 0.85 : wMax <= 7 ? 1.55 : 2.1;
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
          const coverageGap = (lbl.words.length - queryWords.length) * 0.26;
          const s = 0.28 + totalWordErr / queryWords.length + coverageGap + (lbl.isAlias ? 0.05 : 0);
          if (s < bestScore) {
            bestScore = s;
            bestLabel = lbl.label;
            bestIsBroad = lbl.words.length > queryWords.length;
          }
        }
      }
    }

    if (bestScore < Infinity) {
      results.push({
        entity: item.entity,
        matchedLabel: bestLabel,
        score: bestScore + extraPenalty - familiarityBonus(item.familiarity),
        familiarity: item.familiarity,
        isBroadMatch: bestIsBroad,
      });
    }
  }

  results.sort((a, b) => {
    if (Math.abs(a.score - b.score) > 0.02) return a.score - b.score;
    if (b.familiarity !== a.familiarity) return b.familiarity - a.familiarity;
    return a.entity.name.localeCompare(b.entity.name);
  });

  return results;
}

export type AutocorrectResolution =
  | { status: 'empty' }
  | { status: 'exact'; entity: AnyEntity }
  | {
      status: 'corrected';
      entity: AnyEntity;
      matchedLabel: string;
      alternatives?: AnyEntity[];
    }
  | { status: 'excluded'; entity: AnyEntity }
  | { status: 'none' };

/**
 * Super-helpful forgiving autocorrect matcher:
 * - 'exact': exact name, alias, plural, Roman/Arabic numeral, or article-stripped match
 * - 'corrected': QWERTY typo, phonetic, vowel-flex, acronym, wrapper-stripped, or
 *   multi-word match — shown inline with optional disambiguation chips (never auto-submits mid-shot)
 * - 'excluded': matches an already-guessed or prompt anchor entity
 * - 'none': no confident match in dataset (triggers live encyclopedia fallback on Confirm)
 */
export function resolveAutocorrectEntity(
  dataset: AnyEntity[],
  rawQuery: string,
  excludedIds: Set<string>,
): AutocorrectResolution {
  const normQuery = stripLeadingArticle(normalizeSearchToken(rawQuery));
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return { status: 'empty' };

  const prepared = getPreparedDataset(dataset);
  const queryWords = toMeaningfulWords(rawQuery);
  const singularCompactQuery = queryWords.join('');

  // 1. Exact match pass (preferring highest familiarity if multiple aliases collide)
  let exactMatch: PreparedEntity | null = null;
  for (const item of prepared) {
    for (const lbl of item.labels) {
      if (
        lbl.norm === normQuery ||
        lbl.compact === compactQuery ||
        (singularCompactQuery.length >= 3 && lbl.singularCompact === singularCompactQuery)
      ) {
        if (!exactMatch || item.familiarity > exactMatch.familiarity) {
          exactMatch = item;
        }
        break;
      }
    }
  }

  if (exactMatch) {
    if (excludedIds.has(exactMatch.entity.id)) {
      return { status: 'excluded', entity: exactMatch.entity };
    }
    return { status: 'exact', entity: exactMatch.entity };
  }

  // 2. Fuzzy / phonetic / QWERTY / acronym / token pass
  let candidates = scoreCandidatesPass(prepared, rawQuery, 0);

  // 3. Secondary wrapper-word stripping pass ("facebook invention" -> "facebook", "raw avocado" -> "avocado")
  const stripped = stripWrapperWords(rawQuery);
  if (stripped && (candidates.length === 0 || candidates[0].score > 0.6)) {
    // Check if stripped query is an exact match
    const strippedNorm = stripLeadingArticle(normalizeSearchToken(stripped));
    const strippedCompact = compactSearchToken(stripped);
    let strippedExact: PreparedEntity | null = null;
    for (const item of prepared) {
      for (const lbl of item.labels) {
        if (lbl.norm === strippedNorm || lbl.compact === strippedCompact) {
          if (!strippedExact || item.familiarity > strippedExact.familiarity) {
            strippedExact = item;
          }
          break;
        }
      }
    }
    if (strippedExact) {
      if (excludedIds.has(strippedExact.entity.id)) {
        return { status: 'excluded', entity: strippedExact.entity };
      }
      return {
        status: 'corrected',
        entity: strippedExact.entity,
        matchedLabel: strippedExact.entity.name,
      };
    }

    const strippedCandidates = scoreCandidatesPass(prepared, stripped, 0.15);
    if (
      strippedCandidates.length > 0 &&
      (candidates.length === 0 || strippedCandidates[0].score < candidates[0].score)
    ) {
      candidates = strippedCandidates;
    }
  }

  if (candidates.length === 0) return { status: 'none' };

  // Filter out excluded entities unless the only match is excluded
  const available = candidates.filter((c) => !excludedIds.has(c.entity.id));
  if (available.length === 0) {
    return { status: 'excluded', entity: candidates[0].entity };
  }

  const top = available[0];

  // Collect up to 3 close mainstream disambiguation alternatives when the query is broad or ambiguous
  const closeAlts = available
    .filter((c) => c.score - top.score <= 0.48)
    .slice(0, 3)
    .map((c) => c.entity);

  const alternatives =
    closeAlts.length >= 2 && (top.isBroadMatch || available[1].score - top.score <= 0.25)
      ? closeAlts
      : undefined;

  return {
    status: 'corrected',
    entity: top.entity,
    matchedLabel: top.matchedLabel,
    alternatives,
  };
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
  const normQuery = stripLeadingArticle(normalizeSearchToken(rawQuery));
  const compactQuery = compactSearchToken(rawQuery);
  if (!compactQuery) return [];

  const prepared = getPreparedDataset(dataset);
  const scored: SearchMatchResult[] = [];

  for (const item of prepared) {
    let bestScore = 0;
    for (const lbl of item.labels) {
      if (lbl.compact.length === 1 && compactQuery.length > 1) continue;
      const aliasPenalty = lbl.isAlias ? 25 : 0;
      let s = 0;
      if (lbl.norm === normQuery || lbl.compact === compactQuery) {
        s = 1000 - aliasPenalty;
      } else if (lbl.norm.startsWith(normQuery) || lbl.compact.startsWith(compactQuery)) {
        s = 860 - Math.min(80, lbl.norm.length - normQuery.length) - aliasPenalty;
      } else if (lbl.compact.includes(compactQuery)) {
        s = 640 - aliasPenalty;
      } else if (compactQuery.length >= 3) {
        const dist = qwertyDamerauDistance(compactQuery, lbl.compact);
        if (dist <= maxAllowedDistance(Math.max(compactQuery.length, lbl.compact.length))) {
          s = Math.max(150, 540 - dist * 120 - aliasPenalty);
        }
      }
      if (s > bestScore) bestScore = s;
    }

    if (bestScore > 0) {
      scored.push({
        entity: item.entity,
        score: bestScore,
        alreadyGuessed: excludedIds.has(item.entity.id),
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
  const res = resolveAutocorrectEntity(dataset, rawQuery, excludedIds);
  return res.status === 'exact' ? res.entity : null;
}
