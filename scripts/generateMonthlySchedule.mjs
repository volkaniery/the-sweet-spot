import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DAILY_DIR = path.join(ROOT, 'public', 'daily');
const POOL_PATH = path.join(DATA_DIR, 'promptPool.json');
const USAGE_PATH = path.join(DATA_DIR, 'usageHistory.json');

const COOLDOWN_DAYS = 150;
const MAX_REPEATS_PER_DAY = 1;
const ROUNDS_PER_DAY = 5;
const MONTHS_AHEAD = 3; // Current month + 3 months ahead (4 months total)

function hashSeedString(str) {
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

function createMulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodeOptimalToken(promptId, entityId) {
  const seed = hashSeedString(`sweet-spot-token:${promptId}`);
  const bytes = new TextEncoder().encode(entityId);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    const mask = ((seed >>> ((i % 4) * 8)) ^ ((i * 31 + 17) & 0xff)) & 0xff;
    hex += (bytes[i] ^ mask).toString(16).padStart(2, '0');
  }
  return hex;
}

function daysBetween(earlierKey, laterKey) {
  const [y1, m1, d1] = earlierKey.split('-').map(Number);
  const [y2, m2, d2] = laterKey.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

function formatDateKey(year, month1, day) {
  return `${year}-${String(month1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatMonthKey(year, month1) {
  return `${year}-${String(month1).padStart(2, '0')}`;
}

function getDaysInMonth(year, month1) {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

async function loadBundle() {
  const entry = `
    export { ALL_CATEGORIES, CATEGORY_CONFIG, METRIC_CONFIGS } from './src/data/catalog.ts';
    export { buildPromptVariantsForMetric, buildRoundSpecFromVariant } from './src/utils/promptBuilder.ts';
  `;
  const result = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function readJsonIfExists(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DAILY_DIR, { recursive: true });

  const {
    ALL_CATEGORIES,
    CATEGORY_CONFIG,
    buildPromptVariantsForMetric,
    buildRoundSpecFromVariant,
  } = await loadBundle();

  // 1. Build full vetted exact-answer prompt pool across all 8 topics x 20 metrics x 6 styles
  const pool = [];
  for (const category of ALL_CATEGORIES) {
    const cat = CATEGORY_CONFIG[category];
    for (const metricId of cat.metrics) {
      const variants = buildPromptVariantsForMetric(category, metricId);
      for (const v of variants) {
        const spec = buildRoundSpecFromVariant(0, v);
        const optimalId = spec.topOptimal[0].entityId;
        pool.push({
          ...v,
          optimalToken: encodeOptimalToken(v.promptId, optimalId),
        });
      }
    }
  }

  fs.writeFileSync(POOL_PATH, JSON.stringify(pool, null, 2) + '\n', 'utf8');

  const poolByCategory = {};
  for (const cat of ALL_CATEGORIES) {
    poolByCategory[cat] = pool.filter((p) => p.category === cat);
  }

  console.log(
    `[sweet-spot] Vetted exact-answer prompt pool: ${pool.length} total (` +
      ALL_CATEGORIES.map((c) => `${c}: ${poolByCategory[c].length}`).join(', ') +
      ')',
  );

  // 2. Load usage ledger (seeded from existing monthly JSON files)
  const usageHistory = readJsonIfExists(USAGE_PATH, {});
  const existingFiles = fs
    .readdirSync(PUBLIC_DAILY_DIR)
    .filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
    .sort();

  for (const file of existingFiles) {
    const monthData = readJsonIfExists(path.join(PUBLIC_DAILY_DIR, file), {});
    for (const dateKey of Object.keys(monthData).sort()) {
      const rounds = monthData[dateKey];
      if (!Array.isArray(rounds)) continue;
      for (const r of rounds) {
        if (r?.promptId) {
          if (!usageHistory[r.promptId] || dateKey > usageHistory[r.promptId]) {
            usageHistory[r.promptId] = dateKey;
          }
        }
      }
    }
  }

  // 3. Target months: current local month + MONTHS_AHEAD
  const now = new Date();
  const baseYear = now.getFullYear();
  const baseMonth0 = now.getMonth();
  const targetMonths = [];
  for (let offset = 0; offset <= MONTHS_AHEAD; offset++) {
    const d = new Date(baseYear, baseMonth0 + offset, 1);
    targetMonths.push({ year: d.getFullYear(), month1: d.getMonth() + 1 });
  }

  let prevDayCategories = new Set();
  let totalNewlyScheduledDays = 0;

  for (const { year, month1 } of targetMonths) {
    const monthKey = formatMonthKey(year, month1);
    const monthPath = path.join(PUBLIC_DAILY_DIR, `${monthKey}.json`);
    const monthSchedule = readJsonIfExists(monthPath, {});
    const daysInMonth = getDaysInMonth(year, month1);
    let monthDirty = false;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = formatDateKey(year, month1, day);

      // Never overwrite already-scheduled live/past days
      if (
        Array.isArray(monthSchedule[dateKey]) &&
        monthSchedule[dateKey].length === ROUNDS_PER_DAY
      ) {
        prevDayCategories = new Set(monthSchedule[dateKey].map((r) => r.category));
        continue;
      }

      const rng = createMulberry32(hashSeedString(`sweet-spot-v3-schedule:${dateKey}`));

      // Pick 5 distinct categories, strongly preferring categories NOT played yesterday
      const freshCats = ALL_CATEGORIES.filter((c) => !prevDayCategories.has(c));
      const shuffle = (arr) => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };
      const pickedCategories = [
        ...shuffle(freshCats),
        ...shuffle(ALL_CATEGORIES.filter((c) => prevDayCategories.has(c))),
      ].slice(0, ROUNDS_PER_DAY);

      const usedStylesToday = new Set();
      const dayRounds = [];
      let repeatsUsedToday = 0;

      for (let roundIndex = 0; roundIndex < ROUNDS_PER_DAY; roundIndex++) {
        const category = pickedCategories[roundIndex];
        const candidates = poolByCategory[category];

        const unused = candidates.filter((p) => !usageHistory[p.promptId]);
        const eligibleRecycled = candidates
          .filter((p) => {
            const last = usageHistory[p.promptId];
            return last && daysBetween(last, dateKey) >= COOLDOWN_DAYS;
          })
          .sort((a, b) =>
            usageHistory[a.promptId].localeCompare(usageHistory[b.promptId]),
          );

        const pickStyled = (list) => {
          const freshStyle = list.filter((p) => !usedStylesToday.has(p.promptStyle));
          const stage1 = freshStyle.length > 0 ? freshStyle : list;
          const nonClassic = stage1.filter((p) => p.promptStyle !== 'classic');
          const finalPool =
            nonClassic.length > 0 && rng() < 0.72 ? nonClassic : stage1;
          return finalPool[Math.floor(rng() * finalPool.length)];
        };

        let chosen = null;
        if (unused.length > 0) {
          chosen = pickStyled(unused);
        } else if (repeatsUsedToday < MAX_REPEATS_PER_DAY && eligibleRecycled.length > 0) {
          const oldestBand = eligibleRecycled.slice(
            0,
            Math.max(1, Math.min(10, eligibleRecycled.length)),
          );
          chosen = pickStyled(oldestBand);
          repeatsUsedToday++;
        } else if (eligibleRecycled.length > 0) {
          const oldestBand = eligibleRecycled.slice(
            0,
            Math.max(1, Math.min(10, eligibleRecycled.length)),
          );
          chosen = pickStyled(oldestBand);
          repeatsUsedToday++;
        }

        if (!chosen) {
          throw new Error(`No eligible prompts for ${category} on ${dateKey}`);
        }

        usageHistory[chosen.promptId] = dateKey;
        usedStylesToday.add(chosen.promptStyle);

        dayRounds.push({
          roundIndex,
          promptId: chosen.promptId,
          category: chosen.category,
          metricId: chosen.metricId,
          target: chosen.target,
          promptStyle: chosen.promptStyle,
          promptText: chosen.promptText,
          ...(chosen.styleBadge ? { styleBadge: chosen.styleBadge } : {}),
          ...(chosen.excludedEntityIds?.length
            ? { excludedEntityIds: chosen.excludedEntityIds }
            : {}),
          optimalToken: chosen.optimalToken,
        });
      }

      prevDayCategories = new Set(pickedCategories);
      monthSchedule[dateKey] = dayRounds;
      monthDirty = true;
      totalNewlyScheduledDays++;
    }

    if (monthDirty || !fs.existsSync(monthPath)) {
      const sortedMonth = {};
      for (const k of Object.keys(monthSchedule).sort()) {
        sortedMonth[k] = monthSchedule[k];
      }
      fs.writeFileSync(monthPath, JSON.stringify(sortedMonth, null, 2) + '\n', 'utf8');
      console.log(`[sweet-spot] Wrote public/daily/${monthKey}.json`);
    }
  }

  const sortedUsage = {};
  for (const k of Object.keys(usageHistory).sort()) {
    sortedUsage[k] = usageHistory[k];
  }
  fs.writeFileSync(USAGE_PATH, JSON.stringify(sortedUsage, null, 2) + '\n', 'utf8');

  console.log(
    `[sweet-spot] Done. Newly scheduled days: ${totalNewlyScheduledDays}. Tracked prompts in ledger: ${Object.keys(sortedUsage).length}.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
