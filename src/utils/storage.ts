import type { LifetimeStats, PersistedRunState } from '../types/game';

const DAILY_RUN_KEY = 'sweet_spot_daily_v1';
const STATS_KEY = 'sweet_spot_stats_v1';
const MUTED_KEY = 'sweet_spot_muted_v1';

const DEFAULT_STATS: LifetimeStats = {
  gamesPlayed: 0,
  currentStreak: 0,
  bestStreak: 0,
  totalScoreSum: 0,
  lastCompletedDate: null,
};

function safeGetItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota / privacy mode errors
  }
}

export function loadPersistedDailyRun(todayDateKey: string): PersistedRunState | null {
  const raw = safeGetItem(DAILY_RUN_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedRunState;
    if (parsed?.version !== 1 || parsed.dateKey !== todayDateKey) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedDailyRun(state: PersistedRunState): void {
  safeSetItem(DAILY_RUN_KEY, JSON.stringify(state));
}

export function loadLifetimeStats(): LifetimeStats {
  const raw = safeGetItem(STATS_KEY);
  if (!raw) return { ...DEFAULT_STATS };
  try {
    const parsed = JSON.parse(raw) as Partial<LifetimeStats>;
    return {
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      currentStreak: Number(parsed.currentStreak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      totalScoreSum: Number(parsed.totalScoreSum) || 0,
      lastCompletedDate:
        typeof parsed.lastCompletedDate === 'string' ? parsed.lastCompletedDate : null,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

function parseDateKeyNoon(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0).getTime();
}

export function areConsecutiveDateKeys(prevKey: string, nextKey: string): boolean {
  const diffDays = Math.round(
    (parseDateKeyNoon(nextKey) - parseDateKeyNoon(prevKey)) / 86_400_000,
  );
  return diffDays === 1;
}

export function recordDailyCompletion(
  dateKey: string,
  finalScore: number,
): LifetimeStats {
  const prev = loadLifetimeStats();
  if (prev.lastCompletedDate === dateKey) {
    return prev; // Idempotent if already recorded today
  }

  const nextStreak =
    prev.lastCompletedDate && areConsecutiveDateKeys(prev.lastCompletedDate, dateKey)
      ? prev.currentStreak + 1
      : 1;

  const updated: LifetimeStats = {
    gamesPlayed: prev.gamesPlayed + 1,
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    totalScoreSum: prev.totalScoreSum + finalScore,
    lastCompletedDate: dateKey,
  };

  safeSetItem(STATS_KEY, JSON.stringify(updated));
  return updated;
}

export function loadMutedPreference(): boolean {
  return safeGetItem(MUTED_KEY) === '1';
}

export function saveMutedPreference(muted: boolean): void {
  safeSetItem(MUTED_KEY, muted ? '1' : '0');
}

export function clearAllDevStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(DAILY_RUN_KEY);
    window.localStorage.removeItem(STATS_KEY);
  } catch {
    // Ignore storage errors
  }
}
