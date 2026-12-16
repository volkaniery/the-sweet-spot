import type {
  AnimalEntity,
  AnyEntity,
  CategoryId,
  CountryEntity,
  ElementEntity,
  FoodEntity,
  GameEntity,
  HistoryEntity,
  LandmarkEntity,
  MetricConfig,
  MetricId,
  MovieEntity,
} from '../types/game';
import { ANIMALS } from './animals';
import { COUNTRIES } from './countries';
import { ELEMENTS } from './elements';
import { FOODS } from './foods';
import { VIDEO_GAMES } from './games';
import { HISTORY_EVENTS } from './history';
import { LANDMARKS } from './landmarks';
import { MOVIES } from './movies';

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function fmtOneDec(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? `${r}` : r.toFixed(1);
}

function fmtCompactPopulation(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '')}B`;
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${Math.round(n / 1_000)}K`;
  return `${Math.round(n)}`;
}

function fmtCompactArea(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return `${Math.round(n)}`;
}

function fmtBoxOfficeExact(millions: number): string {
  return `$${fmtInt(millions)}M`;
}

function fmtBoxOfficeCompact(millions: number): string {
  if (millions >= 1000) {
    return `$${(millions / 1000).toFixed(2).replace(/\.?0+$/, '')}B`;
  }
  return `$${Math.round(millions)}M`;
}

export const METRIC_CONFIGS: Record<MetricId, MetricConfig> = {
  /* ---------------- GEOGRAPHY ---------------- */
  population: {
    id: 'population',
    category: 'geography',
    label: 'Population',
    shortLabel: 'POPULATION',
    unit: '',
    k: 5,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: (raw) =>
      raw < 12_000_000 ? 500_000 : raw < 80_000_000 ? 1_000_000 : 5_000_000,
    formatExact: (v) => fmtInt(v),
    formatCompact: (v) => fmtCompactPopulation(v),
    buildPrompt: (t) => `Name a country with a population closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a country with roughly ${word} the population of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a country with ${anchor} (${val}) to hit closest to ${total} combined population`,
    getValue: (e) => (e as CountryEntity).population,
  },
  landArea: {
    id: 'landArea',
    category: 'geography',
    label: 'Land Area',
    shortLabel: 'LAND AREA',
    unit: 'km2',
    k: 5,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: (raw) =>
      raw < 150_000 ? 10_000 : raw < 800_000 ? 25_000 : 50_000,
    formatExact: (v) => `${fmtInt(v)} km2`,
    formatCompact: (v) => `${fmtCompactArea(v)} km2`,
    buildPrompt: (t) => `Name a country with a land area closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a country with roughly ${word} the land area of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a country with ${anchor} (${val}) to reach closest to ${total} total area`,
    getValue: (e) => (e as CountryEntity).landArea,
  },
  highestPeak: {
    id: 'highestPeak',
    category: 'geography',
    label: 'Highest Peak',
    shortLabel: 'HIGHEST PEAK',
    unit: 'm',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: () => 100,
    formatExact: (v) => `${fmtInt(v)} m`,
    formatCompact: (v) => `${fmtInt(v)}m`,
    buildPrompt: (t) => `Name a country whose highest peak is closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a country whose highest peak is roughly ${word} ${anchor}'s (${val})`,
    getValue: (e) => (e as CountryEntity).highestPeak,
  },

  /* ---------------- CINEMA ---------------- */
  runtime: {
    id: 'runtime',
    category: 'cinema',
    label: 'Runtime',
    shortLabel: 'RUNTIME',
    unit: 'min',
    k: 15,
    errorMode: 'relative',
    supportsCombo: true,
    getRoundingStep: () => 5,
    formatExact: (v) => `${Math.round(v)} min`,
    formatCompact: (v) => `${Math.round(v)}m`,
    buildPrompt: (t) => `Name a movie with a runtime closest to ${t}`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a movie with ${anchor} (${val}) for a double feature closest to ${total}`,
    getValue: (e) => (e as MovieEntity).runtime,
  },
  releaseYear: {
    id: 'releaseYear',
    category: 'cinema',
    label: 'Release Year',
    shortLabel: 'RELEASE YEAR',
    unit: '',
    k: 5,
    errorMode: 'yearGap',
    yearGapSpan: 50,
    getRoundingStep: () => 1,
    formatExact: (v) => `${Math.round(v)}`,
    formatCompact: (v) => `${Math.round(v)}`,
    buildPrompt: (t) => `Name a movie released closest to ${t}`,
    getValue: (e) => (e as MovieEntity).releaseYear,
  },
  boxOffice: {
    id: 'boxOffice',
    category: 'cinema',
    label: 'Box Office',
    shortLabel: 'BOX OFFICE',
    unit: '$M',
    k: 5,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: (raw) => (raw < 600 ? 25 : 50),
    formatExact: (v) => fmtBoxOfficeExact(v),
    formatCompact: (v) => fmtBoxOfficeCompact(v),
    buildPrompt: (t) => `Name a movie with worldwide box office closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a movie that earned roughly ${word} the box office of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a movie with ${anchor} (${val}) to hit closest to ${total} combined box office`,
    getValue: (e) => (e as MovieEntity).boxOffice,
  },

  /* ---------------- SCIENCE ---------------- */
  atomicMass: {
    id: 'atomicMass',
    category: 'science',
    label: 'Atomic Mass',
    shortLabel: 'ATOMIC MASS',
    unit: 'u',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: (raw) => (raw < 30 ? 2 : 5),
    formatExact: (v) => `${Math.round(v * 100) / 100} u`,
    formatCompact: (v) => `${Math.round(v * 10) / 10}u`,
    buildPrompt: (t) => `Name an element with an atomic mass closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name an element with roughly ${word} the atomic mass of ${anchor} (${val})`,
    getValue: (e) => (e as ElementEntity).atomicMass,
  },
  meltingPoint: {
    id: 'meltingPoint',
    category: 'science',
    label: 'Melting Point',
    shortLabel: 'MELTING POINT',
    unit: 'C',
    k: 8,
    errorMode: 'relative',
    minTargetValue: 150,
    getRoundingStep: (raw) => (raw < 600 ? 25 : 50),
    formatExact: (v) => `${Math.round(v * 10) / 10} C`,
    formatCompact: (v) => `${Math.round(v)}C`,
    buildPrompt: (t) => `Name an element with a melting point closest to ${t}`,
    getValue: (e) => (e as ElementEntity).meltingPoint,
  },
  atomicNumber: {
    id: 'atomicNumber',
    category: 'science',
    label: 'Atomic Number',
    shortLabel: 'ATOMIC NO.',
    unit: '',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: () => 1,
    formatExact: (v) => `#${Math.round(v)}`,
    formatCompact: (v) => `#${Math.round(v)}`,
    buildPrompt: (t) => `Name an element with an atomic number closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name an element with roughly ${word} the atomic number of ${anchor} (${val})`,
    getValue: (e) => (e as ElementEntity).atomicNumber,
  },

  /* ---------------- WILDLIFE (ANIMALS) ---------------- */
  topSpeed: {
    id: 'topSpeed',
    category: 'wildlife',
    label: 'Top Speed',
    shortLabel: 'TOP SPEED',
    unit: 'km/h',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: () => 5,
    formatExact: (v) => `${fmtOneDec(v)} km/h`,
    formatCompact: (v) => `${Math.round(v)}km/h`,
    buildPrompt: (t) => `Name an animal with a top speed closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name an animal roughly ${word} as fast as a ${anchor} (${val})`,
    getValue: (e) => (e as AnimalEntity).topSpeed,
  },
  lifespan: {
    id: 'lifespan',
    category: 'wildlife',
    label: 'Lifespan',
    shortLabel: 'LIFESPAN',
    unit: 'yrs',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: () => 2,
    formatExact: (v) => `${Math.round(v)} yrs`,
    formatCompact: (v) => `${Math.round(v)}y`,
    buildPrompt: (t) => `Name an animal with an average lifespan closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name an animal that lives roughly ${word} as long as a ${anchor} (${val})`,
    getValue: (e) => (e as AnimalEntity).lifespan,
  },
  weight: {
    id: 'weight',
    category: 'wildlife',
    label: 'Body Weight',
    shortLabel: 'WEIGHT',
    unit: 'kg',
    k: 5,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: (raw) => (raw < 100 ? 10 : raw < 500 ? 25 : 100),
    formatExact: (v) => `${fmtOneDec(v)} kg`,
    formatCompact: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}t` : `${Math.round(v)}kg`),
    buildPrompt: (t) => `Name an animal with an average weight closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name an animal roughly ${word} the weight of a ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair an animal with a ${anchor} (${val}) to weigh closest to ${total} together`,
    getValue: (e) => (e as AnimalEntity).weight,
  },

  /* ---------------- LANDMARKS ---------------- */
  height: {
    id: 'height',
    category: 'landmarks',
    label: 'Height',
    shortLabel: 'HEIGHT',
    unit: 'm',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    getRoundingStep: (raw) => (raw < 100 ? 5 : 15),
    formatExact: (v) => `${fmtInt(v)} m`,
    formatCompact: (v) => `${fmtInt(v)}m`,
    buildPrompt: (t) => `Name a famous landmark standing closest to ${t} tall`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a landmark roughly ${word} the height of ${anchor} (${val})`,
    getValue: (e) => (e as LandmarkEntity).height,
  },
  yearOpened: {
    id: 'yearOpened',
    category: 'landmarks',
    label: 'Year Opened',
    shortLabel: 'YEAR BUILT',
    unit: '',
    k: 5,
    errorMode: 'yearGap',
    yearGapSpan: 100,
    getRoundingStep: () => 5,
    formatExact: (v) => `${Math.round(v)}`,
    formatCompact: (v) => `${Math.round(v)}`,
    buildPrompt: (t) => `Name a famous landmark completed closest to ${t}`,
    getValue: (e) => (e as LandmarkEntity).yearOpened,
  },
  annualVisitors: {
    id: 'annualVisitors',
    category: 'landmarks',
    label: 'Annual Visitors',
    shortLabel: 'VISITORS/YR',
    unit: 'M',
    k: 6,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: () => 0.5,
    formatExact: (v) => `${fmtOneDec(v)}M / yr`,
    formatCompact: (v) => `${fmtOneDec(v)}M`,
    buildPrompt: (t) => `Name a landmark attracting closest to ${t} visitors`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a landmark with roughly ${word} the annual visitors of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a landmark with ${anchor} (${val}) to total closest to ${total} visitors`,
    getValue: (e) => (e as LandmarkEntity).annualVisitors,
  },

  /* ---------------- GAMING ---------------- */
  copiesSold: {
    id: 'copiesSold',
    category: 'gaming',
    label: 'Copies Sold',
    shortLabel: 'COPIES SOLD',
    unit: 'M',
    k: 6,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: (raw) => (raw < 20 ? 1 : 2),
    formatExact: (v) => `${fmtOneDec(v)}M copies`,
    formatCompact: (v) => `${fmtOneDec(v)}M`,
    buildPrompt: (t) => `Name a video game with lifetime sales closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a video game that sold roughly ${word} as many copies as ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a game with ${anchor} (${val}) to reach closest to ${total} combined`,
    getValue: (e) => (e as GameEntity).copiesSold,
  },
  storyHours: {
    id: 'storyHours',
    category: 'gaming',
    label: 'Story Length',
    shortLabel: 'STORY HRS',
    unit: 'hrs',
    k: 8,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: () => 2,
    formatExact: (v) => `${Math.round(v)} hrs`,
    formatCompact: (v) => `${Math.round(v)}h`,
    buildPrompt: (t) => `Name a video game whose main story takes closest to ${t}`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a game roughly ${word} the story length of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a game with ${anchor} (${val}) for a playlist closest to ${total}`,
    getValue: (e) => (e as GameEntity).storyHours,
  },
  gameReleaseYear: {
    id: 'gameReleaseYear',
    category: 'gaming',
    label: 'Release Year',
    shortLabel: 'LAUNCH YEAR',
    unit: '',
    k: 5,
    errorMode: 'yearGap',
    yearGapSpan: 50,
    getRoundingStep: () => 1,
    formatExact: (v) => `${Math.round(v)}`,
    formatCompact: (v) => `${Math.round(v)}`,
    buildPrompt: (t) => `Name a video game released closest to ${t}`,
    getValue: (e) => (e as GameEntity).releaseYear,
  },

  /* ---------------- FOOD & NUTRITION ---------------- */
  calories: {
    id: 'calories',
    category: 'food',
    label: 'Calories (per 100g)',
    shortLabel: 'CALORIES',
    unit: 'kcal',
    k: 6,
    errorMode: 'relative',
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: () => 15,
    formatExact: (v) => `${Math.round(v)} kcal`,
    formatCompact: (v) => `${Math.round(v)}kcal`,
    buildPrompt: (t) => `Name a food with closest to ${t} per 100g`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a food with roughly ${word} the calories of ${anchor} (${val}) per 100g`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a food with ${anchor} (${val}) to hit closest to ${total} total`,
    getValue: (e) => (e as FoodEntity).calories,
  },
  protein: {
    id: 'protein',
    category: 'food',
    label: 'Protein (per 100g)',
    shortLabel: 'PROTEIN',
    unit: 'g',
    k: 6,
    errorMode: 'relative',
    minTargetValue: 3,
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: () => 1,
    formatExact: (v) => `${fmtOneDec(v)} g`,
    formatCompact: (v) => `${fmtOneDec(v)}g`,
    buildPrompt: (t) => `Name a food packing closest to ${t} of protein per 100g`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a food with roughly ${word} the protein of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a food with ${anchor} (${val}) to reach closest to ${total} protein`,
    getValue: (e) => (e as FoodEntity).protein,
  },
  carbs: {
    id: 'carbs',
    category: 'food',
    label: 'Carbs (per 100g)',
    shortLabel: 'CARBS',
    unit: 'g',
    k: 6,
    errorMode: 'relative',
    minTargetValue: 6,
    supportsRatio: true,
    supportsCombo: true,
    getRoundingStep: () => 2,
    formatExact: (v) => `${fmtOneDec(v)} g`,
    formatCompact: (v) => `${fmtOneDec(v)}g`,
    buildPrompt: (t) => `Name a food with closest to ${t} of carbs per 100g`,
    buildRatioPrompt: (word, anchor, val) =>
      `Name a food with roughly ${word} the carbs of ${anchor} (${val})`,
    buildComboPrompt: (anchor, val, total) =>
      `Pair a food with ${anchor} (${val}) to hit closest to ${total} carbs`,
    getValue: (e) => (e as FoodEntity).carbs,
  },

  /* ---------------- HISTORY & INVENTIONS ---------------- */
  eventYear: {
    id: 'eventYear',
    category: 'history',
    label: 'Historical Year',
    shortLabel: 'TIMELINE',
    unit: '',
    k: 5,
    errorMode: 'yearGap',
    yearGapSpan: 100,
    getRoundingStep: () => 5,
    formatExact: (v) => `${Math.round(v)}`,
    formatCompact: (v) => `${Math.round(v)}`,
    buildPrompt: (t) => `Name a historical milestone or invention closest to ${t}`,
    getValue: (e) => (e as HistoryEntity).eventYear,
  },
};

export const CATEGORY_CONFIG: Record<
  CategoryId,
  {
    id: CategoryId;
    title: string;
    entityNoun: string;
    placeholder: string;
    metrics: MetricId[];
    dataset: AnyEntity[];
  }
> = {
  geography: {
    id: 'geography',
    title: 'GEOGRAPHY',
    entityNoun: 'country',
    placeholder: 'Type a country...',
    metrics: ['population', 'landArea', 'highestPeak'],
    dataset: COUNTRIES,
  },
  cinema: {
    id: 'cinema',
    title: 'CINEMA',
    entityNoun: 'movie',
    placeholder: 'Type a movie title...',
    metrics: ['runtime', 'releaseYear', 'boxOffice'],
    dataset: MOVIES,
  },
  science: {
    id: 'science',
    title: 'SCIENCE',
    entityNoun: 'element',
    placeholder: 'Type an element or symbol...',
    metrics: ['atomicMass', 'meltingPoint', 'atomicNumber'],
    dataset: ELEMENTS,
  },
  wildlife: {
    id: 'wildlife',
    title: 'WILDLIFE',
    entityNoun: 'animal',
    placeholder: 'Type an animal...',
    metrics: ['topSpeed', 'lifespan', 'weight'],
    dataset: ANIMALS,
  },
  landmarks: {
    id: 'landmarks',
    title: 'LANDMARKS',
    entityNoun: 'landmark',
    placeholder: 'Type a landmark...',
    metrics: ['height', 'yearOpened', 'annualVisitors'],
    dataset: LANDMARKS,
  },
  gaming: {
    id: 'gaming',
    title: 'GAMING',
    entityNoun: 'video game',
    placeholder: 'Type a video game...',
    metrics: ['copiesSold', 'storyHours', 'gameReleaseYear'],
    dataset: VIDEO_GAMES,
  },
  food: {
    id: 'food',
    title: 'FOOD',
    entityNoun: 'food',
    placeholder: 'Type a food...',
    metrics: ['calories', 'protein', 'carbs'],
    dataset: FOODS,
  },
  history: {
    id: 'history',
    title: 'HISTORY',
    entityNoun: 'milestone',
    placeholder: 'Type an event or invention...',
    metrics: ['eventYear'],
    dataset: HISTORY_EVENTS,
  },
};

export const ROUNDS_PER_GAME = 5;
export const MAX_BASE_SCORE = ROUNDS_PER_GAME * 1000;

export const ALL_CATEGORIES: CategoryId[] = [
  'geography',
  'cinema',
  'science',
  'wildlife',
  'landmarks',
  'gaming',
  'food',
  'history',
];
