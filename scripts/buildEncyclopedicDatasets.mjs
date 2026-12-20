#!/usr/bin/env node
/**
 * Encyclopedic Dataset Harvester for The Sweet Spot.
 *
 * Merges our hand-verified core TypeScript datasets (src/data/*.ts) with:
 *   1. Live Wikidata SPARQL queries (ranked by Wikipedia sitelinks = familiarity)
 *      with English skos:altLabel aliases.
 *   2. Curated everyday expansions for Wildlife (pets, birds, zoo animals, sea life)
 *      and Food (USDA everyday foods, dishes, snacks, drinks).
 *
 * Outputs compact JSON banks to public/datasets/<category>.json for lazy client loading.
 * Core entries always keep `coreTarget: true` and authoritative numbers.
 * Harvested extras default to `coreTarget: false` (valid player guesses, never obscure #1 targets).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ANIMALS } from '../src/data/animals.ts';
import { COUNTRIES } from '../src/data/countries.ts';
import { ELEMENTS } from '../src/data/elements.ts';
import { FOODS } from '../src/data/foods.ts';
import { VIDEO_GAMES } from '../src/data/games.ts';
import { HISTORY_EVENTS } from '../src/data/history.ts';
import { LANDMARKS } from '../src/data/landmarks.ts';
import { MOVIES } from '../src/data/movies.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'datasets');

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'TheSweetSpotHarvester/1.0 (https://the-sweet-spot-volkaniery.vercel.app)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normKey(str) {
  return String(str ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugify(prefix, name) {
  const slug = normKey(name).replace(/\s+/g, '-').slice(0, 48);
  return `${prefix}-${slug || 'item'}`;
}

function cleanLabel(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  // Reject Q-IDs, bare URLs, or overly long/noisy titles
  if (/^Q\d+$/.test(trimmed)) return '';
  if (trimmed.length < 2 || trimmed.length > 72) return '';
  // Strip emoji / non-printable chars
  const cleaned = trimmed
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

function parseAliases(rawAlt, primaryName) {
  if (!rawAlt) return [];
  const primaryNorm = normKey(primaryName);
  const seen = new Set([primaryNorm]);
  const out = [];
  for (const part of String(rawAlt).split('|')) {
    const cleaned = cleanLabel(part);
    if (!cleaned || cleaned.length > 56) continue;
    const nk = normKey(cleaned);
    if (!nk || nk.length < 2 || seen.has(nk)) continue;
    seen.add(nk);
    out.push(cleaned);
    if (out.length >= 10) break;
  }
  return out;
}

function parseNum(binding, field) {
  const val = binding?.[field]?.value;
  if (val === undefined || val === null || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

async function querySparql(sparql, label) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
    try {
      const url = `${SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(sparql)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/sparql-results+json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`[${label}] HTTP ${res.status} on attempt ${attempt}`);
        if (attempt === 1) {
          await sleep(2500);
          continue;
        }
        return [];
      }
      const json = await res.json();
      const rows = json?.results?.bindings ?? [];
      console.log(`[${label}] fetched ${rows.length} rows from Wikidata`);
      return rows;
    } catch (err) {
      clearTimeout(timer);
      console.warn(`[${label}] attempt ${attempt} failed: ${err?.message ?? err}`);
      if (attempt === 1) await sleep(2500);
    }
  }
  return [];
}

/**
 * Merge core entities (authoritative) with harvested extras.
 * - Matches by normalized name OR alias so we enrich existing core entries with
 *   extra Wikidata aliases and familiarity without overriding verified core stats.
 * - Deduplicates harvested entries by normalized name.
 */
function mergeEntities(coreList, extraList) {
  const merged = coreList.map((e, idx) => ({
    ...e,
    aliases: [...(e.aliases ?? [])],
    familiarity: e.familiarity ?? Math.max(80, 180 - idx),
    coreTarget: e.coreTarget !== false,
  }));

  const byNorm = new Map();
  for (const item of merged) {
    byNorm.set(normKey(item.name), item);
    for (const a of item.aliases ?? []) {
      const ak = normKey(a);
      if (ak && !byNorm.has(ak)) byNorm.set(ak, item);
    }
  }

  const usedIds = new Set(merged.map((e) => e.id));

  for (const ext of extraList) {
    const nk = normKey(ext.name);
    if (!nk) continue;
    const existing = byNorm.get(nk);
    if (existing) {
      // Enrich core entry with extra aliases & higher familiarity
      const aliasSet = new Set([normKey(existing.name), ...(existing.aliases ?? []).map(normKey)]);
      for (const a of [ext.name, ...(ext.aliases ?? [])]) {
        const ak = normKey(a);
        if (ak && !aliasSet.has(ak) && (existing.aliases?.length ?? 0) < 14) {
          aliasSet.add(ak);
          existing.aliases.push(a);
        }
      }
      if (typeof ext.familiarity === 'number' && ext.familiarity > (existing.familiarity ?? 0)) {
        existing.familiarity = ext.familiarity;
      }
      continue;
    }

    let id = ext.id;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${ext.id}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);

    const cleanExt = {
      ...ext,
      id,
      coreTarget: ext.coreTarget === true,
    };
    if (!cleanExt.aliases || cleanExt.aliases.length === 0) {
      delete cleanExt.aliases;
    }
    merged.push(cleanExt);
    byNorm.set(nk, cleanExt);
  }

  return merged;
}

/* ============================================================================
 * 1. COUNTRIES (All 220+ UN states & major territories via Wikidata)
 * ========================================================================== */
async function harvestCountries() {
  const sparql = `
SELECT ?item ?itemLabel
  (MAX(?pop) AS ?population)
  (MAX(?area) AS ?landArea)
  (MAX(?elev) AS ?highestPeak)
  (MAX(?sitelinks) AS ?fam)
  (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts)
WHERE {
  { ?item wdt:P31 wd:Q3624078. }
  UNION
  { ?item wdt:P31 wd:Q6256. }
  UNION
  { ?item wdt:P31 wd:Q161243. }
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved. }
  ?item wdt:P1082 ?pop.
  ?item wdt:P2046 ?area.
  OPTIONAL { ?item wdt:P610/wdt:P2044 ?elev. }
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 40)
  OPTIONAL { ?item skos:altLabel ?alt. FILTER(LANG(?alt) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
ORDER BY DESC(?fam)
LIMIT 320
`;
  const rows = await querySparql(sparql, 'countries');
  const extras = [];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const population = parseNum(r, 'population');
    const landArea = parseNum(r, 'landArea');
    const highestPeak = parseNum(r, 'highestPeak');
    const fam = parseNum(r, 'fam') ?? 50;
    if (!name || !population || population < 1000 || !landArea || landArea < 1) continue;
    const entry = {
      id: slugify('wd-co', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
      population: Math.round(population),
      landArea: Math.round(landArea),
    };
    if (highestPeak && highestPeak > 0 && highestPeak < 9000) {
      entry.highestPeak = Math.round(highestPeak);
    }
    extras.push(entry);
  }
  return mergeEntities(COUNTRIES, extras);
}

/* ============================================================================
 * 2. CINEMA (Top ~1,000 films via Wikidata)
 * ========================================================================== */
async function harvestMovies() {
  const sparql = `
SELECT ?item ?itemLabel
  (MIN(YEAR(?pub)) AS ?releaseYear)
  (MAX(?dur) AS ?runtime)
  (MAX(?bo) AS ?boxOfficeRaw)
  (MAX(?sitelinks) AS ?fam)
WHERE {
  ?item wdt:P2142 ?bo.
  FILTER(?bo >= 10000000 && ?bo <= 4000000000)
  ?item wdt:P31 wd:Q11424.
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 30)
  ?item wdt:P577 ?pub.
  OPTIONAL { ?item wdt:P2047 ?dur. FILTER(?dur >= 45 && ?dur <= 360) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
LIMIT 1200
`;
  const rows = await querySparql(sparql, 'cinema');
  const extras = [];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const releaseYear = parseNum(r, 'releaseYear');
    const runtime = parseNum(r, 'runtime');
    const boRaw = parseNum(r, 'boxOfficeRaw');
    const fam = parseNum(r, 'fam') ?? 45;
    if (!name || !releaseYear || releaseYear < 1900 || releaseYear > 2026) continue;
    const entry = {
      id: slugify('wd-mv', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
      releaseYear: Math.round(releaseYear),
    };
    if (runtime && runtime >= 45 && runtime <= 360) {
      entry.runtime = Math.round(runtime);
    }
    if (boRaw && boRaw >= 1_000_000) {
      entry.boxOffice = Math.round(boRaw / 1_000_000);
    }
    extras.push(entry);
  }
  return mergeEntities(MOVIES, extras);
}

/* ============================================================================
 * 3. GAMING (Top ~800 video games via Wikidata)
 * ========================================================================== */
async function harvestGames() {
  const sparql = `
SELECT ?item ?itemLabel
  (MIN(YEAR(?pub)) AS ?releaseYear)
  (MAX(?sitelinks) AS ?fam)
WHERE {
  ?item wdt:P166 ?award.
  ?item wdt:P31 wd:Q7889.
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 18)
  ?item wdt:P577 ?pub.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
LIMIT 900
`;
  const rows = await querySparql(sparql, 'gaming');
  const extras = [];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const releaseYear = parseNum(r, 'releaseYear');
    const fam = parseNum(r, 'fam') ?? 30;
    if (!name || !releaseYear || releaseYear < 1970 || releaseYear > 2026) continue;
    extras.push({
      id: slugify('wd-gm', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
      releaseYear: Math.round(releaseYear),
    });
  }
  return mergeEntities(VIDEO_GAMES, extras);
}

/* ============================================================================
 * 4. WILDLIFE (Curated pets/birds/zoo/sea life + Wikidata animal taxa)
 * ========================================================================== */
const CURATED_WILDLIFE_EXTRAS = [
  // Parrots & Pet Birds (including Quaker Parrot / Monk Parakeet!)
  { id: 'an-quaker-parrot', name: 'Quaker Parrot', aliases: ['Monk Parakeet', 'Quaker Parakeet', 'Green Parakeet', 'Myiopsitta monachus'], topSpeed: 55, lifespan: 25, weight: 0.12, familiarity: 95 },
  { id: 'an-budgerigar', name: 'Budgerigar', aliases: ['Budgie', 'Parakeet', 'Common Parakeet', 'Shell Parakeet'], topSpeed: 48, lifespan: 10, weight: 0.035, familiarity: 115 },
  { id: 'an-cockatiel', name: 'Cockatiel', aliases: ['Weiro', 'Quarrion', 'Nymphicus hollandicus'], topSpeed: 50, lifespan: 20, weight: 0.095, familiarity: 105 },
  { id: 'an-african-grey', name: 'African Grey Parrot', aliases: ['African Grey', 'Grey Parrot', 'Congo African Grey'], topSpeed: 55, lifespan: 50, weight: 0.45, familiarity: 110 },
  { id: 'an-scarlet-macaw', name: 'Scarlet Macaw', aliases: ['Macaw', 'Red Macaw', 'Blue and Gold Macaw', 'Parrot'], topSpeed: 56, lifespan: 50, weight: 1.0, familiarity: 120 },
  { id: 'an-lovebird', name: 'Lovebird', aliases: ['Peach Faced Lovebird', 'Agapornis'], topSpeed: 58, lifespan: 15, weight: 0.055, familiarity: 95 },
  { id: 'an-canary', name: 'Canary', aliases: ['Domestic Canary', 'Atlantic Canary'], topSpeed: 35, lifespan: 10, weight: 0.02, familiarity: 105 },
  { id: 'an-cockatoo', name: 'Sulphur-Crested Cockatoo', aliases: ['Cockatoo', 'Umbrella Cockatoo', 'White Cockatoo'], topSpeed: 60, lifespan: 55, weight: 0.85, familiarity: 105 },
  { id: 'an-conure', name: 'Sun Conure', aliases: ['Conure', 'Green Cheek Conure', 'Sun Parakeet'], topSpeed: 50, lifespan: 25, weight: 0.11, familiarity: 90 },
  { id: 'an-toucan', name: 'Toco Toucan', aliases: ['Toucan'], topSpeed: 64, lifespan: 20, weight: 0.65, familiarity: 115 },
  { id: 'an-flamingo', name: 'Greater Flamingo', aliases: ['Flamingo', 'Pink Flamingo'], topSpeed: 56, lifespan: 30, weight: 3.2, familiarity: 125 },
  { id: 'an-peacock', name: 'Indian Peafowl', aliases: ['Peacock', 'Peafowl', 'Peahen'], topSpeed: 16, lifespan: 20, weight: 4.5, familiarity: 125 },
  { id: 'an-pelican', name: 'Great White Pelican', aliases: ['Pelican', 'Brown Pelican'], topSpeed: 65, lifespan: 25, weight: 10, familiarity: 115 },
  { id: 'an-albatross', name: 'Wandering Albatross', aliases: ['Albatross'], topSpeed: 127, lifespan: 50, weight: 9, familiarity: 115 },
  { id: 'an-puffin', name: 'Atlantic Puffin', aliases: ['Puffin'], topSpeed: 88, lifespan: 20, weight: 0.45, familiarity: 110 },
  { id: 'an-kiwi-bird', name: 'Kiwi', aliases: ['Kiwi Bird', 'Brown Kiwi'], topSpeed: 19, lifespan: 30, weight: 2.5, familiarity: 115 },
  { id: 'an-emu', name: 'Emu', aliases: ['Australian Emu'], topSpeed: 50, lifespan: 15, weight: 40, familiarity: 115 },
  { id: 'an-cassowary', name: 'Southern Cassowary', aliases: ['Cassowary'], topSpeed: 50, lifespan: 40, weight: 55, familiarity: 100 },
  { id: 'an-raven', name: 'Common Raven', aliases: ['Raven'], topSpeed: 60, lifespan: 15, weight: 1.2, familiarity: 120 },
  { id: 'an-crow', name: 'American Crow', aliases: ['Crow', 'Carrion Crow'], topSpeed: 55, lifespan: 8, weight: 0.45, familiarity: 125 },
  { id: 'an-pigeon', name: 'Rock Pigeon', aliases: ['Pigeon', 'Rock Dove', 'Homing Pigeon', 'Dove'], topSpeed: 93, lifespan: 6, weight: 0.35, familiarity: 130 },
  { id: 'an-sparrow', name: 'House Sparrow', aliases: ['Sparrow'], topSpeed: 46, lifespan: 3, weight: 0.03, familiarity: 120 },
  { id: 'an-robin', name: 'European Robin', aliases: ['Robin', 'American Robin'], topSpeed: 40, lifespan: 2, weight: 0.02, familiarity: 110 },
  { id: 'an-duck', name: 'Mallard Duck', aliases: ['Duck', 'Mallard'], topSpeed: 88, lifespan: 10, weight: 1.1, familiarity: 130 },
  { id: 'an-goose', name: 'Canada Goose', aliases: ['Goose', 'Geese'], topSpeed: 70, lifespan: 24, weight: 4.5, familiarity: 125 },
  { id: 'an-swan', name: 'Mute Swan', aliases: ['Swan', 'White Swan'], topSpeed: 80, lifespan: 20, weight: 11, familiarity: 125 },
  { id: 'an-chicken', name: 'Domestic Chicken', aliases: ['Chicken', 'Hen', 'Rooster'], topSpeed: 14, lifespan: 8, weight: 2.5, familiarity: 135 },
  { id: 'an-turkey', name: 'Wild Turkey', aliases: ['Turkey'], topSpeed: 40, lifespan: 10, weight: 7.5, familiarity: 120 },
  { id: 'an-hummingbird', name: 'Ruby-Throated Hummingbird', aliases: ['Hummingbird'], topSpeed: 55, lifespan: 5, weight: 0.004, familiarity: 125 },
  { id: 'an-woodpecker', name: 'Pileated Woodpecker', aliases: ['Woodpecker'], topSpeed: 40, lifespan: 10, weight: 0.3, familiarity: 110 },
  { id: 'an-seagull', name: 'Herring Gull', aliases: ['Seagull', 'Gull'], topSpeed: 45, lifespan: 15, weight: 1.1, familiarity: 125 },
  { id: 'an-barn-owl', name: 'Barn Owl', aliases: ['Owl', 'Snowy Owl', 'Great Horned Owl'], topSpeed: 64, lifespan: 10, weight: 0.5, familiarity: 130 },
  { id: 'an-golden-eagle', name: 'Golden Eagle', aliases: ['Eagle'], topSpeed: 240, lifespan: 30, weight: 4.5, familiarity: 130 },
  { id: 'an-vulture', name: 'Griffon Vulture', aliases: ['Vulture', 'Turkey Vulture', 'Condor'], topSpeed: 60, lifespan: 35, weight: 8, familiarity: 115 },
  // Common Pets & Farm Animals
  { id: 'an-dog', name: 'Domestic Dog', aliases: ['Dog', 'Puppy', 'Labrador', 'Golden Retriever', 'German Shepherd'], topSpeed: 45, lifespan: 13, weight: 22, familiarity: 150 },
  { id: 'an-cat', name: 'Domestic Cat', aliases: ['Cat', 'House Cat', 'Kitten'], topSpeed: 48, lifespan: 15, weight: 4.5, familiarity: 150 },
  { id: 'an-hamster', name: 'Syrian Hamster', aliases: ['Hamster', 'Golden Hamster', 'Dwarf Hamster'], topSpeed: 10, lifespan: 3, weight: 0.13, familiarity: 125 },
  { id: 'an-guinea-pig', name: 'Guinea Pig', aliases: ['Cavy', 'Domestic Guinea Pig'], topSpeed: 10, lifespan: 6, weight: 1.0, familiarity: 120 },
  { id: 'an-rabbit', name: 'European Rabbit', aliases: ['Rabbit', 'Bunny', 'Hare'], topSpeed: 56, lifespan: 9, weight: 2.0, familiarity: 135 },
  { id: 'an-ferret', name: 'Domestic Ferret', aliases: ['Ferret'], topSpeed: 24, lifespan: 8, weight: 1.2, familiarity: 110 },
  { id: 'an-chinchilla', name: 'Chinchilla', aliases: ['Long-Tailed Chinchilla'], topSpeed: 24, lifespan: 15, weight: 0.6, familiarity: 100 },
  { id: 'an-mouse', name: 'House Mouse', aliases: ['Mouse', 'Field Mouse'], topSpeed: 13, lifespan: 2, weight: 0.025, familiarity: 135 },
  { id: 'an-rat', name: 'Brown Rat', aliases: ['Rat', 'Norway Rat', 'Pet Rat'], topSpeed: 13, lifespan: 3, weight: 0.35, familiarity: 135 },
  { id: 'an-cow', name: 'Domestic Cow', aliases: ['Cow', 'Cattle', 'Bull', 'Ox'], topSpeed: 40, lifespan: 20, weight: 720, familiarity: 145 },
  { id: 'an-pig', name: 'Domestic Pig', aliases: ['Pig', 'Hog', 'Swine', 'Wild Boar', 'Boar'], topSpeed: 18, lifespan: 15, weight: 150, familiarity: 140 },
  { id: 'an-sheep', name: 'Domestic Sheep', aliases: ['Sheep', 'Ram', 'Lamb'], topSpeed: 40, lifespan: 12, weight: 75, familiarity: 140 },
  { id: 'an-goat', name: 'Domestic Goat', aliases: ['Goat', 'Mountain Goat'], topSpeed: 27, lifespan: 15, weight: 65, familiarity: 135 },
  { id: 'an-donkey', name: 'Donkey', aliases: ['Burro', 'Ass', 'Mule'], topSpeed: 50, lifespan: 30, weight: 250, familiarity: 130 },
  { id: 'an-llama', name: 'Llama', aliases: ['Alpaca'], topSpeed: 56, lifespan: 20, weight: 150, familiarity: 125 },
  // Popular Wild Mammals
  { id: 'an-capybara', name: 'Capybara', aliases: ['Water Hog'], topSpeed: 35, lifespan: 10, weight: 50, familiarity: 130 },
  { id: 'an-red-panda', name: 'Red Panda', aliases: ['Lesser Panda', 'Firefox'], topSpeed: 38, lifespan: 12, weight: 5.0, familiarity: 125 },
  { id: 'an-quokka', name: 'Quokka', aliases: ['Short-Tailed Scrub Wallaby'], topSpeed: 28, lifespan: 10, weight: 3.5, familiarity: 110 },
  { id: 'an-pangolin', name: 'Giant Pangolin', aliases: ['Pangolin', 'Scaly Anteater'], topSpeed: 5, lifespan: 15, weight: 25, familiarity: 110 },
  { id: 'an-raccoon', name: 'Raccoon', aliases: ['Common Raccoon', 'Trash Panda'], topSpeed: 24, lifespan: 5, weight: 7.5, familiarity: 130 },
  { id: 'an-red-fox', name: 'Red Fox', aliases: ['Fox', 'Arctic Fox', 'Fennec Fox'], topSpeed: 50, lifespan: 5, weight: 6.5, familiarity: 135 },
  { id: 'an-coyote', name: 'Coyote', aliases: ['Prairie Wolf'], topSpeed: 64, lifespan: 10, weight: 15, familiarity: 120 },
  { id: 'an-hyena', name: 'Spotted Hyena', aliases: ['Hyena', 'Laughing Hyena'], topSpeed: 60, lifespan: 12, weight: 60, familiarity: 125 },
  { id: 'an-meerkat', name: 'Meerkat', aliases: ['Suricate'], topSpeed: 32, lifespan: 10, weight: 0.75, familiarity: 125 },
  { id: 'an-lemur', name: 'Ring-Tailed Lemur', aliases: ['Lemur'], topSpeed: 20, lifespan: 18, weight: 2.5, familiarity: 120 },
  { id: 'an-baboon', name: 'Olive Baboon', aliases: ['Baboon', 'Mandrill'], topSpeed: 48, lifespan: 25, weight: 24, familiarity: 120 },
  { id: 'an-squirrel', name: 'Eastern Gray Squirrel', aliases: ['Squirrel', 'Red Squirrel'], topSpeed: 32, lifespan: 6, weight: 0.5, familiarity: 135 },
  { id: 'an-beaver', name: 'North American Beaver', aliases: ['Beaver'], topSpeed: 10, lifespan: 12, weight: 20, familiarity: 125 },
  { id: 'an-porcupine', name: 'North American Porcupine', aliases: ['Porcupine'], topSpeed: 5, lifespan: 15, weight: 9, familiarity: 115 },
  { id: 'an-hedgehog', name: 'European Hedgehog', aliases: ['Hedgehog'], topSpeed: 10, lifespan: 5, weight: 0.9, familiarity: 125 },
  { id: 'an-badger', name: 'Honey Badger', aliases: ['Badger', 'European Badger', 'Ratel'], topSpeed: 30, lifespan: 10, weight: 11, familiarity: 120 },
  { id: 'an-wolverine', name: 'Wolverine', aliases: ['Glutton'], topSpeed: 48, lifespan: 10, weight: 16, familiarity: 115 },
  { id: 'an-skunk', name: 'Striped Skunk', aliases: ['Skunk'], topSpeed: 16, lifespan: 3, weight: 3.5, familiarity: 115 },
  { id: 'an-opossum', name: 'Virginia Opossum', aliases: ['Opossum', 'Possum'], topSpeed: 7, lifespan: 2, weight: 3.5, familiarity: 115 },
  { id: 'an-deer', name: 'White-Tailed Deer', aliases: ['Deer', 'Red Deer', 'Stag', 'Buck', 'Doe'], topSpeed: 58, lifespan: 10, weight: 80, familiarity: 135 },
  { id: 'an-reindeer', name: 'Reindeer', aliases: ['Caribou'], topSpeed: 80, lifespan: 15, weight: 160, familiarity: 130 },
  { id: 'an-moose', name: 'Moose', aliases: ['Eurasian Elk'], topSpeed: 56, lifespan: 18, weight: 500, familiarity: 130 },
  { id: 'an-elk', name: 'Elk', aliases: ['Wapiti'], topSpeed: 72, lifespan: 15, weight: 320, familiarity: 120 },
  { id: 'an-gazelle', name: 'Thomson Gazelle', aliases: ['Gazelle', 'Antelope', 'Impala'], topSpeed: 80, lifespan: 12, weight: 25, familiarity: 125 },
  { id: 'an-bison', name: 'American Bison', aliases: ['Bison', 'Buffalo', 'Water Buffalo'], topSpeed: 56, lifespan: 20, weight: 800, familiarity: 130 },
  { id: 'an-cougar', name: 'Cougar', aliases: ['Mountain Lion', 'Puma', 'Panther'], topSpeed: 80, lifespan: 12, weight: 65, familiarity: 130 },
  { id: 'an-jaguar', name: 'Jaguar', aliases: ['Black Panther'], topSpeed: 80, lifespan: 15, weight: 95, familiarity: 130 },
  { id: 'an-leopard', name: 'Leopard', aliases: ['African Leopard', 'Snow Leopard'], topSpeed: 58, lifespan: 15, weight: 60, familiarity: 130 },
  { id: 'an-lynx', name: 'Eurasian Lynx', aliases: ['Lynx', 'Bobcat'], topSpeed: 80, lifespan: 14, weight: 22, familiarity: 115 },
  { id: 'an-platypus', name: 'Platypus', aliases: ['Duck-Billed Platypus'], topSpeed: 10, lifespan: 17, weight: 1.5, familiarity: 130 },
  { id: 'an-wombat', name: 'Common Wombat', aliases: ['Wombat'], topSpeed: 40, lifespan: 15, weight: 27, familiarity: 115 },
  { id: 'an-tasmanian-devil', name: 'Tasmanian Devil', aliases: ['Tassie Devil'], topSpeed: 24, lifespan: 6, weight: 8, familiarity: 115 },
  { id: 'an-armadillo', name: 'Nine-Banded Armadillo', aliases: ['Armadillo'], topSpeed: 48, lifespan: 12, weight: 5, familiarity: 115 },
  { id: 'an-anteater', name: 'Giant Anteater', aliases: ['Anteater'], topSpeed: 48, lifespan: 15, weight: 40, familiarity: 115 },
  { id: 'an-bat', name: 'Fruit Bat', aliases: ['Bat', 'Flying Fox', 'Vampire Bat'], topSpeed: 60, lifespan: 20, weight: 0.6, familiarity: 130 },
  { id: 'an-sea-otter', name: 'Sea Otter', aliases: ['Otter', 'River Otter'], topSpeed: 12, lifespan: 15, weight: 28, familiarity: 125 },
  // Sea Life, Amphibians, Reptiles & Insects
  { id: 'an-axolotl', name: 'Axolotl', aliases: ['Mexican Walking Fish'], topSpeed: 17, lifespan: 12, weight: 0.15, familiarity: 120 },
  { id: 'an-goldfish', name: 'Goldfish', aliases: ['Common Goldfish'], topSpeed: 8, lifespan: 15, weight: 0.2, familiarity: 130 },
  { id: 'an-koi', name: 'Koi Fish', aliases: ['Koi', 'Carp'], topSpeed: 10, lifespan: 40, weight: 6, familiarity: 115 },
  { id: 'an-clownfish', name: 'Clownfish', aliases: ['Anemonefish', 'Nemo'], topSpeed: 6, lifespan: 8, weight: 0.1, familiarity: 125 },
  { id: 'an-betta', name: 'Betta Fish', aliases: ['Siamese Fighting Fish', 'Betta'], topSpeed: 5, lifespan: 4, weight: 0.005, familiarity: 110 },
  { id: 'an-hammerhead', name: 'Hammerhead Shark', aliases: ['Great Hammerhead'], topSpeed: 40, lifespan: 30, weight: 230, familiarity: 120 },
  { id: 'an-whale-shark', name: 'Whale Shark', aliases: ['Rhincodon typus'], topSpeed: 5, lifespan: 70, weight: 19000, familiarity: 125 },
  { id: 'an-manta-ray', name: 'Giant Manta Ray', aliases: ['Manta Ray', 'Stingray'], topSpeed: 24, lifespan: 40, weight: 1600, familiarity: 120 },
  { id: 'an-narwhal', name: 'Narwhal', aliases: ['Unicorn Whale'], topSpeed: 20, lifespan: 50, weight: 1200, familiarity: 120 },
  { id: 'an-beluga', name: 'Beluga Whale', aliases: ['Beluga', 'White Whale'], topSpeed: 22, lifespan: 40, weight: 1400, familiarity: 120 },
  { id: 'an-manatee', name: 'West Indian Manatee', aliases: ['Manatee', 'Sea Cow', 'Dugong'], topSpeed: 24, lifespan: 40, weight: 500, familiarity: 120 },
  { id: 'an-seal', name: 'Harbor Seal', aliases: ['Seal', 'Sea Lion', 'Elephant Seal'], topSpeed: 35, lifespan: 25, weight: 100, familiarity: 130 },
  { id: 'an-walrus', name: 'Walrus', aliases: ['Pacific Walrus'], topSpeed: 35, lifespan: 40, weight: 1000, familiarity: 125 },
  { id: 'an-salmon', name: 'Atlantic Salmon', aliases: ['Salmon'], topSpeed: 35, lifespan: 6, weight: 5, familiarity: 125 },
  { id: 'an-tuna', name: 'Bluefin Tuna', aliases: ['Tuna'], topSpeed: 70, lifespan: 20, weight: 250, familiarity: 125 },
  { id: 'an-lobster', name: 'American Lobster', aliases: ['Lobster'], topSpeed: 18, lifespan: 50, weight: 2, familiarity: 125 },
  { id: 'an-crab', name: 'Japanese Spider Crab', aliases: ['Crab', 'King Crab', 'Blue Crab'], topSpeed: 6, lifespan: 30, weight: 15, familiarity: 125 },
  { id: 'an-squid', name: 'Giant Squid', aliases: ['Squid', 'Colossal Squid'], topSpeed: 40, lifespan: 5, weight: 275, familiarity: 125 },
  { id: 'an-jellyfish', name: 'Box Jellyfish', aliases: ['Jellyfish', 'Moon Jellyfish'], topSpeed: 7, lifespan: 1, weight: 2, familiarity: 125 },
  { id: 'an-starfish', name: 'Common Starfish', aliases: ['Starfish', 'Sea Star'], topSpeed: 0.2, lifespan: 10, weight: 0.5, familiarity: 120 },
  { id: 'an-alligator', name: 'American Alligator', aliases: ['Alligator', 'Gator'], topSpeed: 32, lifespan: 45, weight: 360, familiarity: 130 },
  { id: 'an-anaconda', name: 'Green Anaconda', aliases: ['Anaconda', 'Boa Constrictor', 'Python'], topSpeed: 16, lifespan: 15, weight: 100, familiarity: 125 },
  { id: 'an-cobra', name: 'King Cobra', aliases: ['Cobra', 'Rattlesnake', 'Viper', 'Snake'], topSpeed: 19, lifespan: 20, weight: 6, familiarity: 130 },
  { id: 'an-chameleon', name: 'Veiled Chameleon', aliases: ['Chameleon'], topSpeed: 3, lifespan: 6, weight: 0.2, familiarity: 125 },
  { id: 'an-iguana', name: 'Green Iguana', aliases: ['Iguana'], topSpeed: 35, lifespan: 15, weight: 4, familiarity: 120 },
  { id: 'an-gecko', name: 'Leopard Gecko', aliases: ['Gecko', 'Bearded Dragon'], topSpeed: 20, lifespan: 15, weight: 0.07, familiarity: 120 },
  { id: 'an-sea-turtle', name: 'Green Sea Turtle', aliases: ['Sea Turtle', 'Turtle', 'Leatherback Turtle'], topSpeed: 35, lifespan: 70, weight: 160, familiarity: 130 },
  { id: 'an-frog', name: 'American Bullfrog', aliases: ['Frog', 'Bullfrog', 'Tree Frog', 'Toad'], topSpeed: 17, lifespan: 8, weight: 0.5, familiarity: 130 },
  { id: 'an-tarantula', name: 'Mexican Redknee Tarantula', aliases: ['Tarantula', 'Spider', 'Black Widow'], topSpeed: 2, lifespan: 25, weight: 0.08, familiarity: 120 },
  { id: 'an-scorpion', name: 'Emperor Scorpion', aliases: ['Scorpion'], topSpeed: 19, lifespan: 8, weight: 0.03, familiarity: 120 },
  { id: 'an-honeybee', name: 'Honeybee', aliases: ['Bee', 'Honey Bee', 'Bumblebee'], topSpeed: 24, lifespan: 1, weight: 0.0001, familiarity: 135 },
  { id: 'an-dragonfly', name: 'Dragonfly', aliases: ['Emperor Dragonfly'], topSpeed: 55, lifespan: 1, weight: 0.001, familiarity: 120 },
  { id: 'an-butterfly', name: 'Monarch Butterfly', aliases: ['Butterfly', 'Monarch'], topSpeed: 20, lifespan: 1, weight: 0.0005, familiarity: 130 },
  { id: 'an-ant', name: 'Black Garden Ant', aliases: ['Ant', 'Fire Ant', 'Carpenter Ant'], topSpeed: 0.3, lifespan: 3, weight: 0.000005, familiarity: 135 },
  { id: 'an-mantis', name: 'Praying Mantis', aliases: ['Mantis'], topSpeed: 5, lifespan: 1, weight: 0.005, familiarity: 120 },
];

async function harvestWildlife() {
  const sparql = `
SELECT ?item ?itemLabel
  (MAX(?life) AS ?lifespan)
  (MAX(?mass) AS ?weight)
  (MAX(?spd) AS ?speed)
  (MAX(?sitelinks) AS ?fam)
WHERE {
  ?item wdt:P2250 ?life.
  FILTER(?life >= 1 && ?life <= 250)
  ?item wdt:P31 wd:Q16521.
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 25)
  OPTIONAL { ?item wdt:P2067 ?mass. FILTER(?mass > 0.001 && ?mass <= 200000) }
  OPTIONAL { ?item wdt:P2052 ?spd. FILTER(?spd > 1 && ?spd <= 400) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
LIMIT 700
`;
  const rows = await querySparql(sparql, 'wildlife');
  const extras = [...CURATED_WILDLIFE_EXTRAS];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const lifespan = parseNum(r, 'lifespan');
    const weight = parseNum(r, 'weight');
    const topSpeed = parseNum(r, 'speed');
    const fam = parseNum(r, 'fam') ?? 40;
    if (!name) continue;
    if (!lifespan && !weight && !topSpeed) continue;
    const entry = {
      id: slugify('wd-an', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
    };
    if (lifespan && lifespan >= 1 && lifespan <= 250) entry.lifespan = Math.round(lifespan);
    if (weight && weight > 0.001 && weight <= 200000) entry.weight = Math.round(weight * 100) / 100;
    if (topSpeed && topSpeed > 1 && topSpeed <= 400) entry.topSpeed = Math.round(topSpeed * 10) / 10;
    extras.push(entry);
  }
  return mergeEntities(ANIMALS, extras);
}

/* ============================================================================
 * 5. LANDMARKS (Towers, skyscrapers, monuments, bridges, temples, stadiums)
 * ========================================================================== */
async function harvestLandmarks() {
  const sparql = `
SELECT ?item ?itemLabel
  (MAX(?h) AS ?height)
  (MIN(YEAR(?inc)) AS ?yearOpened)
  (MAX(?sitelinks) AS ?fam)
WHERE {
  VALUES ?cls { wd:Q11303 wd:Q12518 wd:Q4989906 }
  ?item wdt:P31 ?cls.
  ?item wdt:P2048 ?h.
  FILTER(?h >= 15 && ?h <= 1000)
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 18)
  OPTIONAL { ?item wdt:P571 ?inc. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
LIMIT 750
`;
  const rows = await querySparql(sparql, 'landmarks');
  const extras = [];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const height = parseNum(r, 'height');
    const yearOpened = parseNum(r, 'yearOpened');
    const fam = parseNum(r, 'fam') ?? 35;
    if (!name || (!height && !yearOpened)) continue;
    const entry = {
      id: slugify('wd-lm', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
    };
    if (height && height >= 5 && height <= 1000) entry.height = Math.round(height);
    if (yearOpened && yearOpened >= -3000 && yearOpened <= 2026) entry.yearOpened = Math.round(yearOpened);
    extras.push(entry);
  }
  return mergeEntities(LANDMARKS, extras);
}

/* ============================================================================
 * 6. HISTORY (Wars, battles, treaties, discoveries, inventions, iconic companies)
 * ========================================================================== */
async function harvestHistory() {
  const sparql = `
SELECT ?item ?itemLabel
  (MIN(YEAR(?dt)) AS ?eventYear)
  (MAX(?sitelinks) AS ?fam)
WHERE {
  VALUES ?cls { wd:Q198 wd:Q131569 wd:Q10931 }
  ?item wdt:P31 ?cls.
  ?item wikibase:sitelinks ?sitelinks.
  FILTER(?sitelinks >= 35)
  { ?item wdt:P585 ?dt. }
  UNION
  { ?item wdt:P580 ?dt. }
  UNION
  { ?item wdt:P571 ?dt. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
GROUP BY ?item ?itemLabel
LIMIT 900
`;
  const rows = await querySparql(sparql, 'history');
  const extras = [];
  for (const r of rows) {
    const name = cleanLabel(r.itemLabel?.value);
    const eventYear = parseNum(r, 'eventYear');
    const fam = parseNum(r, 'fam') ?? 45;
    if (!name || !eventYear || eventYear < 1000 || eventYear > 2026) continue;
    extras.push({
      id: slugify('wd-hi', name),
      name,
      aliases: parseAliases(r.alts?.value, name),
      familiarity: Math.round(fam),
      eventYear: Math.round(eventYear),
    });
  }
  return mergeEntities(HISTORY_EVENTS, extras);
}

/* ============================================================================
 * 7. FOOD (Curated USDA everyday foods, snacks, fruits, veggies, dishes, drinks)
 * ========================================================================== */
const CURATED_FOOD_EXTRAS = [
  // Fruits & Vegetables
  { id: 'fd-pear', name: 'Pear', aliases: ['Fresh Pear', 'Green Pear'], calories: 57, protein: 0.4, carbs: 15, familiarity: 120 },
  { id: 'fd-peach', name: 'Peach', aliases: ['Fresh Peach', 'Nectarine'], calories: 39, protein: 0.9, carbs: 10, familiarity: 120 },
  { id: 'fd-plum', name: 'Plum', aliases: ['Fresh Plum'], calories: 46, protein: 0.7, carbs: 11, familiarity: 110 },
  { id: 'fd-cherry', name: 'Cherries', aliases: ['Cherry', 'Sweet Cherry'], calories: 63, protein: 1.1, carbs: 16, familiarity: 120 },
  { id: 'fd-grapes', name: 'Grapes', aliases: ['Grape', 'Red Grapes', 'Green Grapes'], calories: 69, protein: 0.7, carbs: 18, familiarity: 130 },
  { id: 'fd-cantaloupe', name: 'Cantaloupe', aliases: ['Melon', 'Rockmelon'], calories: 34, protein: 0.8, carbs: 8, familiarity: 110 },
  { id: 'fd-pineapple', name: 'Pineapple', aliases: ['Fresh Pineapple'], calories: 50, protein: 0.5, carbs: 13, familiarity: 130 },
  { id: 'fd-mango', name: 'Mango', aliases: ['Fresh Mango'], calories: 60, protein: 0.8, carbs: 15, familiarity: 130 },
  { id: 'fd-kiwi', name: 'Kiwi Fruit', aliases: ['Kiwi', 'Kiwifruit'], calories: 61, protein: 1.1, carbs: 15, familiarity: 125 },
  { id: 'fd-pomegranate', name: 'Pomegranate', aliases: ['Pomegranate Seeds'], calories: 83, protein: 1.7, carbs: 19, familiarity: 115 },
  { id: 'fd-dates', name: 'Medjool Dates', aliases: ['Dates', 'Date'], calories: 277, protein: 1.8, carbs: 75, familiarity: 115 },
  { id: 'fd-raisins', name: 'Raisins', aliases: ['Raisin', 'Dried Grapes'], calories: 299, protein: 3.1, carbs: 79, familiarity: 120 },
  { id: 'fd-coconut', name: 'Coconut', aliases: ['Coconut Meat', 'Fresh Coconut'], calories: 354, protein: 3.3, carbs: 15, familiarity: 125 },
  { id: 'fd-blueberries', name: 'Blueberries', aliases: ['Blueberry'], calories: 57, protein: 0.7, carbs: 14, familiarity: 130 },
  { id: 'fd-raspberries', name: 'Raspberries', aliases: ['Raspberry'], calories: 52, protein: 1.2, carbs: 12, familiarity: 120 },
  { id: 'fd-lemon', name: 'Lemon', aliases: ['Fresh Lemon', 'Lime'], calories: 29, protein: 1.1, carbs: 9, familiarity: 130 },
  { id: 'fd-grapefruit', name: 'Grapefruit', aliases: ['Pink Grapefruit'], calories: 42, protein: 0.8, carbs: 11, familiarity: 115 },
  { id: 'fd-cauliflower', name: 'Cauliflower', aliases: ['Raw Cauliflower'], calories: 25, protein: 1.9, carbs: 5, familiarity: 120 },
  { id: 'fd-celery', name: 'Celery', aliases: ['Celery Stalk'], calories: 14, protein: 0.7, carbs: 3, familiarity: 120 },
  { id: 'fd-cucumber', name: 'Cucumber', aliases: ['Fresh Cucumber'], calories: 15, protein: 0.7, carbs: 3.6, familiarity: 130 },
  { id: 'fd-tomato', name: 'Tomato', aliases: ['Tomatoes', 'Cherry Tomato'], calories: 18, protein: 0.9, carbs: 3.9, familiarity: 135 },
  { id: 'fd-onion', name: 'Onion', aliases: ['Red Onion', 'Yellow Onion'], calories: 40, protein: 1.1, carbs: 9.3, familiarity: 130 },
  { id: 'fd-garlic', name: 'Garlic', aliases: ['Garlic Clove'], calories: 149, protein: 6.4, carbs: 33, familiarity: 125 },
  { id: 'fd-bell-pepper', name: 'Bell Pepper', aliases: ['Red Pepper', 'Sweet Pepper', 'Capsicum'], calories: 31, protein: 1.0, carbs: 6, familiarity: 125 },
  { id: 'fd-kale', name: 'Kale', aliases: ['Fresh Kale'], calories: 49, protein: 4.3, carbs: 9, familiarity: 120 },
  { id: 'fd-lettuce', name: 'Iceberg Lettuce', aliases: ['Lettuce', 'Romaine Lettuce', 'Salad'], calories: 14, protein: 0.9, carbs: 3, familiarity: 130 },
  { id: 'fd-cabbage', name: 'Cabbage', aliases: ['Green Cabbage', 'Red Cabbage'], calories: 25, protein: 1.3, carbs: 5.8, familiarity: 120 },
  { id: 'fd-zucchini', name: 'Zucchini', aliases: ['Courgette'], calories: 17, protein: 1.2, carbs: 3.1, familiarity: 115 },
  { id: 'fd-eggplant', name: 'Eggplant', aliases: ['Aubergine'], calories: 25, protein: 1.0, carbs: 6, familiarity: 115 },
  { id: 'fd-mushrooms', name: 'White Mushrooms', aliases: ['Mushroom', 'Mushrooms', 'Button Mushroom'], calories: 22, protein: 3.1, carbs: 3.3, familiarity: 125 },
  { id: 'fd-corn', name: 'Sweet Corn', aliases: ['Corn', 'Corn on the Cob'], calories: 86, protein: 3.3, carbs: 19, familiarity: 130 },
  { id: 'fd-peas', name: 'Green Peas', aliases: ['Peas'], calories: 81, protein: 5.4, carbs: 14, familiarity: 120 },
  { id: 'fd-asparagus', name: 'Asparagus', aliases: ['Green Asparagus'], calories: 20, protein: 2.2, carbs: 3.9, familiarity: 115 },
  { id: 'fd-potato', name: 'Baked Potato', aliases: ['Potato', 'Potatoes', 'White Potato', 'Mashed Potatoes'], calories: 93, protein: 2.5, carbs: 21, familiarity: 140 },
  // Proteins, Meat, Fish, Dairy, Legumes
  { id: 'fd-bacon', name: 'Bacon', aliases: ['Pork Bacon', 'Crispy Bacon'], calories: 541, protein: 37, carbs: 1.4, familiarity: 135 },
  { id: 'fd-salami', name: 'Salami', aliases: ['Pepperoni', 'Cured Sausage'], calories: 425, protein: 22, carbs: 1.2, familiarity: 120 },
  { id: 'fd-ham', name: 'Sliced Ham', aliases: ['Ham', 'Deli Ham'], calories: 145, protein: 21, carbs: 1.5, familiarity: 125 },
  { id: 'fd-turkey-breast', name: 'Turkey Breast', aliases: ['Roast Turkey', 'Turkey'], calories: 135, protein: 30, carbs: 0, familiarity: 125 },
  { id: 'fd-lamb', name: 'Lamb Chop', aliases: ['Lamb', 'Roast Lamb'], calories: 294, protein: 25, carbs: 0, familiarity: 120 },
  { id: 'fd-shrimp', name: 'Cooked Shrimp', aliases: ['Shrimp', 'Prawns', 'Prawn'], calories: 99, protein: 24, carbs: 0.2, familiarity: 130 },
  { id: 'fd-cod', name: 'Atlantic Cod', aliases: ['Cod', 'White Fish'], calories: 82, protein: 18, carbs: 0, familiarity: 115 },
  { id: 'fd-sardines', name: 'Sardines', aliases: ['Canned Sardines'], calories: 208, protein: 25, carbs: 0, familiarity: 115 },
  { id: 'fd-edamame', name: 'Edamame', aliases: ['Soybeans'], calories: 121, protein: 12, carbs: 9, familiarity: 120 },
  { id: 'fd-chickpeas', name: 'Chickpeas', aliases: ['Garbanzo Beans', 'Garbanzo'], calories: 164, protein: 8.9, carbs: 27, familiarity: 125 },
  { id: 'fd-black-beans', name: 'Black Beans', aliases: ['Kidney Beans', 'Beans'], calories: 132, protein: 8.9, carbs: 24, familiarity: 125 },
  { id: 'fd-cottage-cheese', name: 'Cottage Cheese', aliases: ['Curd Cheese'], calories: 98, protein: 11, carbs: 3.4, familiarity: 120 },
  { id: 'fd-cream-cheese', name: 'Cream Cheese', aliases: ['Philadelphia Cheese'], calories: 342, protein: 6.2, carbs: 5.5, familiarity: 120 },
  { id: 'fd-mozzarella', name: 'Mozzarella', aliases: ['Mozzarella Cheese'], calories: 280, protein: 28, carbs: 3.1, familiarity: 130 },
  { id: 'fd-parmesan', name: 'Parmesan Cheese', aliases: ['Parmesan', 'Parmigiano'], calories: 431, protein: 38, carbs: 4.1, familiarity: 130 },
  { id: 'fd-feta', name: 'Feta Cheese', aliases: ['Feta'], calories: 264, protein: 14, carbs: 4.1, familiarity: 120 },
  { id: 'fd-mayonnaise', name: 'Mayonnaise', aliases: ['Mayo'], calories: 680, protein: 1.0, carbs: 0.6, familiarity: 130 },
  { id: 'fd-ketchup', name: 'Ketchup', aliases: ['Tomato Ketchup', 'Catsup'], calories: 112, protein: 1.7, carbs: 26, familiarity: 130 },
  { id: 'fd-soy-sauce', name: 'Soy Sauce', aliases: ['Shoyu'], calories: 53, protein: 8.1, carbs: 4.9, familiarity: 120 },
  // Grains, Breads, Breakfast & Popular Dishes
  { id: 'fd-brown-rice', name: 'Brown Rice', aliases: ['Cooked Brown Rice'], calories: 123, protein: 2.7, carbs: 26, familiarity: 125 },
  { id: 'fd-quinoa', name: 'Quinoa', aliases: ['Cooked Quinoa'], calories: 120, protein: 4.4, carbs: 21, familiarity: 125 },
  { id: 'fd-couscous', name: 'Couscous', aliases: ['Cooked Couscous'], calories: 112, protein: 3.8, carbs: 23, familiarity: 115 },
  { id: 'fd-bagel', name: 'Plain Bagel', aliases: ['Bagel'], calories: 257, protein: 10, carbs: 50, familiarity: 130 },
  { id: 'fd-pancake', name: 'Pancake', aliases: ['Pancakes', 'Buttermilk Pancake'], calories: 227, protein: 6.4, carbs: 28, familiarity: 135 },
  { id: 'fd-waffle', name: 'Waffle', aliases: ['Waffles', 'Belgian Waffle'], calories: 291, protein: 7.9, carbs: 33, familiarity: 130 },
  { id: 'fd-cornflakes', name: 'Cornflakes', aliases: ['Cereal', 'Corn Flakes'], calories: 357, protein: 7.5, carbs: 84, familiarity: 125 },
  { id: 'fd-granola', name: 'Granola', aliases: ['Oat Granola'], calories: 471, protein: 10, carbs: 64, familiarity: 120 },
  { id: 'fd-cheeseburger', name: 'Cheeseburger', aliases: ['Big Mac', 'Burger', 'Hamburger'], calories: 295, protein: 17, carbs: 24, familiarity: 145 },
  { id: 'fd-hot-dog', name: 'Hot Dog', aliases: ['Frankfurter', 'Sausage'], calories: 290, protein: 10, carbs: 24, familiarity: 135 },
  { id: 'fd-fried-chicken', name: 'Fried Chicken', aliases: ['Chicken Nuggets', 'KFC Chicken', 'Chicken Tenders'], calories: 246, protein: 22, carbs: 11, familiarity: 135 },
  { id: 'fd-ramen', name: 'Ramen', aliases: ['Instant Ramen', 'Ramen Noodles'], calories: 436, protein: 9.4, carbs: 63, familiarity: 135 },
  { id: 'fd-pad-thai', name: 'Pad Thai', aliases: ['Thai Noodles'], calories: 190, protein: 8.0, carbs: 26, familiarity: 125 },
  { id: 'fd-falafel', name: 'Falafel', aliases: ['Chickpea Falafel'], calories: 333, protein: 13, carbs: 32, familiarity: 125 },
  { id: 'fd-shawarma', name: 'Chicken Shawarma', aliases: ['Shawarma', 'Gyro', 'Kebab', 'Doner Kebab'], calories: 215, protein: 18, carbs: 15, familiarity: 125 },
  { id: 'fd-burrito', name: 'Beef Burrito', aliases: ['Burrito', 'Chicken Burrito'], calories: 206, protein: 10, carbs: 26, familiarity: 130 },
  { id: 'fd-quesadilla', name: 'Cheese Quesadilla', aliases: ['Quesadilla'], calories: 300, protein: 13, carbs: 26, familiarity: 120 },
  { id: 'fd-nachos', name: 'Nachos', aliases: ['Tortilla Chips', 'Doritos'], calories: 498, protein: 7.0, carbs: 63, familiarity: 130 },
  { id: 'fd-lasagna', name: 'Lasagna', aliases: ['Beef Lasagna', 'Lasagne'], calories: 135, protein: 8.5, carbs: 14, familiarity: 130 },
  { id: 'fd-mac-cheese', name: 'Mac and Cheese', aliases: ['Macaroni and Cheese', 'Mac n Cheese'], calories: 164, protein: 6.4, carbs: 18, familiarity: 130 },
  { id: 'fd-dumplings', name: 'Pork Dumplings', aliases: ['Dumplings', 'Gyoza', 'Potstickers', 'Dim Sum'], calories: 195, protein: 8.0, carbs: 26, familiarity: 125 },
  { id: 'fd-guacamole', name: 'Guacamole', aliases: ['Guac'], calories: 150, protein: 2.0, carbs: 8.5, familiarity: 125 },
  { id: 'fd-kimchi', name: 'Kimchi', aliases: ['Korean Kimchi'], calories: 15, protein: 1.1, carbs: 2.4, familiarity: 120 },
  // Sweets, Snacks & Drinks
  { id: 'fd-nutella', name: 'Nutella', aliases: ['Hazelnut Spread', 'Chocolate Hazelnut Spread'], calories: 539, protein: 6.3, carbs: 58, familiarity: 140 },
  { id: 'fd-oreo', name: 'Oreo Cookies', aliases: ['Oreo', 'Oreos', 'Chocolate Cookie'], calories: 480, protein: 4.5, carbs: 70, familiarity: 135 },
  { id: 'fd-brownie', name: 'Chocolate Brownie', aliases: ['Brownie', 'Brownies'], calories: 466, protein: 6.3, carbs: 50, familiarity: 130 },
  { id: 'fd-cheesecake', name: 'Cheesecake', aliases: ['New York Cheesecake'], calories: 321, protein: 5.5, carbs: 26, familiarity: 130 },
  { id: 'fd-tiramisu', name: 'Tiramisu', aliases: ['Italian Tiramisu'], calories: 283, protein: 4.8, carbs: 24, familiarity: 125 },
  { id: 'fd-popcorn', name: 'Popcorn', aliases: ['Buttered Popcorn', 'Movie Popcorn'], calories: 387, protein: 13, carbs: 78, familiarity: 135 },
  { id: 'fd-pretzel', name: 'Pretzels', aliases: ['Pretzel', 'Hard Pretzel', 'Soft Pretzel'], calories: 380, protein: 10, carbs: 80, familiarity: 125 },
  { id: 'fd-maple-syrup', name: 'Maple Syrup', aliases: ['Syrup'], calories: 260, protein: 0, carbs: 67, familiarity: 125 },
  { id: 'fd-jam', name: 'Strawberry Jam', aliases: ['Jam', 'Jelly', 'Fruit Preserve'], calories: 278, protein: 0.4, carbs: 69, familiarity: 120 },
  { id: 'fd-cola', name: 'Coca-Cola', aliases: ['Coke', 'Cola', 'Soda', 'Pepsi'], calories: 42, protein: 0, carbs: 10.6, familiarity: 145 },
  { id: 'fd-orange-juice', name: 'Orange Juice', aliases: ['OJ'], calories: 45, protein: 0.7, carbs: 10.4, familiarity: 135 },
  { id: 'fd-beer', name: 'Beer', aliases: ['Lager', 'Pilsner', 'Ale'], calories: 43, protein: 0.5, carbs: 3.6, familiarity: 135 },
  { id: 'fd-red-wine', name: 'Red Wine', aliases: ['Wine', 'White Wine'], calories: 85, protein: 0.1, carbs: 2.6, familiarity: 135 },
  { id: 'fd-almond-milk', name: 'Almond Milk', aliases: ['Unsweetened Almond Milk'], calories: 15, protein: 0.6, carbs: 0.6, familiarity: 120 },
  { id: 'fd-oat-milk', name: 'Oat Milk', aliases: ['Oatmilk'], calories: 48, protein: 1.0, carbs: 7.0, familiarity: 120 },
  { id: 'fd-coffee', name: 'Black Coffee', aliases: ['Coffee', 'Espresso'], calories: 2, protein: 0.3, carbs: 0, familiarity: 140 },
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('Harvesting encyclopedic datasets...');

  const countries = await harvestCountries();
  await sleep(1200);
  const movies = await harvestMovies();
  await sleep(1200);
  const games = await harvestGames();
  await sleep(1200);
  const wildlife = await harvestWildlife();
  await sleep(1200);
  const landmarks = await harvestLandmarks();
  await sleep(1200);
  const history = await harvestHistory();

  const elements = ELEMENTS.map((e) => ({
    ...e,
    familiarity: e.familiarity ?? 100,
    coreTarget: e.coreTarget !== false,
  }));

  const food = mergeEntities(FOODS, CURATED_FOOD_EXTRAS);

  const outputs = {
    geography: countries,
    cinema: movies,
    science: elements,
    wildlife,
    landmarks,
    gaming: games,
    food,
    history,
  };

  let total = 0;
  for (const [cat, list] of Object.entries(outputs)) {
    const filePath = path.join(OUT_DIR, `${cat}.json`);
    fs.writeFileSync(filePath, JSON.stringify(list), 'utf8');
    const kb = (fs.statSync(filePath).size / 1024).toFixed(1);
    console.log(`  -> public/datasets/${cat}.json: ${list.length} entities (${kb} KB)`);
    total += list.length;
  }

  console.log(`Done! Total encyclopedic entities written: ${total}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
