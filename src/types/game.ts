export type CategoryId =
  | 'geography'
  | 'cinema'
  | 'science'
  | 'wildlife'
  | 'landmarks'
  | 'gaming'
  | 'food'
  | 'history';

export type SceneThemeId = 'night' | CategoryId;

export type CountryMetricId = 'population' | 'landArea' | 'highestPeak';
export type MovieMetricId = 'runtime' | 'releaseYear' | 'boxOffice';
export type ElementMetricId = 'atomicMass' | 'meltingPoint' | 'atomicNumber';
export type AnimalMetricId = 'topSpeed' | 'lifespan' | 'weight';
export type LandmarkMetricId = 'height' | 'yearOpened' | 'annualVisitors';
export type GameMetricId = 'copiesSold' | 'storyHours' | 'gameReleaseYear';
export type FoodMetricId = 'calories' | 'protein' | 'carbs';
export type HistoryMetricId = 'eventYear';

export type MetricId =
  | CountryMetricId
  | MovieMetricId
  | ElementMetricId
  | AnimalMetricId
  | LandmarkMetricId
  | GameMetricId
  | FoodMetricId
  | HistoryMetricId;

export type PromptStyle = 'direct' | 'question' | 'twice_half';

export interface BaseEntity {
  id: string;
  name: string;
  aliases?: string[];
  badgeTag?: string; // e.g. chemical symbol "Au" (never a stat spoiler)
  familiarity?: number; // Higher = more mainstream (from Wikipedia sitelinks / core tier)
  coreTarget?: boolean; // false = valid guess only, excluded from daily #1 target selection
}

export interface CountryEntity extends BaseEntity {
  population: number;
  landArea: number; // km^2
  highestPeak: number; // m
}

export interface MovieEntity extends BaseEntity {
  runtime: number; // minutes
  releaseYear: number; // integer year
  boxOffice: number; // $ millions worldwide
}

export interface ElementEntity extends BaseEntity {
  symbol: string;
  atomicMass: number; // u
  meltingPoint: number; // C
  atomicNumber: number;
}

export interface AnimalEntity extends BaseEntity {
  topSpeed: number; // km/h
  lifespan: number; // years
  weight: number; // kg
}

export interface LandmarkEntity extends BaseEntity {
  height: number; // m
  yearOpened: number; // integer year
  annualVisitors: number; // millions per year
}

export interface GameEntity extends BaseEntity {
  copiesSold: number; // millions
  storyHours: number; // hours
  releaseYear: number; // integer year
}

export interface FoodEntity extends BaseEntity {
  calories: number; // kcal per 100g
  protein: number; // g per 100g
  carbs: number; // g per 100g
}

export interface HistoryEntity extends BaseEntity {
  eventYear: number; // integer year
}

export type AnyEntity =
  | CountryEntity
  | MovieEntity
  | ElementEntity
  | AnimalEntity
  | LandmarkEntity
  | GameEntity
  | FoodEntity
  | HistoryEntity;

export interface MetricConfig {
  id: MetricId;
  category: CategoryId;
  label: string;
  shortLabel: string;
  unit: string;
  k: number;
  errorMode: 'relative' | 'yearGap';
  yearGapSpan?: number; // 50 for modern releaseYear, 100 for historical/landmark years
  minTargetValue?: number; // e.g. 150 for meltingPoint
  supportsRatio?: boolean; // eligible for DOUBLE / HALF anchor prompts
  supportsCombo?: boolean; // eligible for PAIR WITH anchor to hit sum
  getRoundingStep: (rawValue: number) => number;
  formatExact: (value: number) => string;
  formatCompact: (value: number) => string;
  buildPrompt: (formattedTarget: string) => string;
  buildRatioPrompt?: (
    ratioWord: 'DOUBLE' | 'HALF',
    anchorName: string,
    anchorFormatted: string,
  ) => string;
  buildComboPrompt?: (
    anchorName: string,
    anchorFormatted: string,
    comboTotalFormatted: string,
  ) => string;
  getValue: (entity: AnyEntity) => number;
}

export interface RankedOptimalEntry {
  entityId: string;
  entityName: string;
  badgeTag?: string;
  value: number;
  absDiff: number;
  normalizedError: number;
}

export interface AnchorReference {
  entityId: string;
  entityName: string;
  value: number;
  ratio?: 0.5 | 2;
  comboTotal?: number;
}

export interface RoundSpec {
  roundIndex: number; // 0, 1, 2
  category: CategoryId;
  categoryTitle: string;
  metricId: MetricId;
  target: number;
  promptStyle: PromptStyle;
  promptText: string;
  styleBadge?: string; // e.g. "DOUBLE ANCHOR", "HALF ANCHOR", "COMBO PAIR"
  anchorRef?: AnchorReference;
  excludedEntityIds?: string[]; // e.g. anchor entity cannot be guessed
  optimalMinDiff: number;
  topOptimal: RankedOptimalEntry[]; // top 3 closest in dataset
}

export interface DailyPuzzle {
  mode: 'daily';
  dateKey: string; // YYYY-MM-DD
  editionNumber: number;
  seedKey: string;
  rounds: RoundSpec[];
}

export type AccuracyTier =
  | 'bullseye'
  | 'emerald'
  | 'yellow'
  | 'orange'
  | 'red'
  | 'timeout'
  | 'skipped';

export type ShotDirection = 'high' | 'low' | 'exact';

export interface ShotRecord {
  shotIndex: number; // 0, 1, 2
  kind: 'guess' | 'timeout';
  entityId?: string;
  entityName?: string;
  badgeTag?: string;
  value?: number;
  absDiff?: number;
  normalizedError?: number;
  displayDelta?: string; // e.g. "2.4%" or "2 YRS"
  direction?: ShotDirection;
  baseScore: number;
  tier: AccuracyTier;
  isBullseye: boolean;
  isSniperEligible: boolean;
}

export type RoundBonusType = 'none' | 'bullseye' | 'sniper';

export interface RoundResult {
  roundIndex: number;
  category: CategoryId;
  metricId: MetricId;
  target: number;
  shots: ShotRecord[]; // taken shots (1 to 3)
  bestShot: ShotRecord | null;
  baseScore: number;
  bonusType: RoundBonusType;
  bonusPoints: number;
  totalScore: number;
  bestNormalizedError: number; // 1.0 fallback if all timed out
}

export type GamePhase =
  | 'entry'
  | 'active_shot'
  | 'sniper_prompt'
  | 'round_recap'
  | 'summary';

export interface PersistedRunState {
  version: 1;
  dateKey: string;
  editionNumber: number;
  phase: GamePhase;
  currentRoundIndex: number;
  currentRoundShots: ShotRecord[];
  completedRounds: RoundResult[];
  shotDeadlineMs: number | null;
}

export interface LifetimeStats {
  gamesPlayed: number;
  currentStreak: number;
  bestStreak: number;
  totalScoreSum: number;
  lastCompletedDate: string | null;
}

export interface JuiceEvent {
  id: number;
  kind: 'bullseye' | 'win' | 'good' | 'miss';
  label: string;
}
