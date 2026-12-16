import { MAX_BASE_SCORE, METRIC_CONFIGS } from '../data/catalog';
import type {
  AccuracyTier,
  CategoryId,
  DailyPuzzle,
  LifetimeStats,
  RoundResult,
} from '../types/game';
import {
  createMulberry32,
  formatEditionTag,
  hashSeedString,
} from './dailyGenerator';
import { computeAverageErrorPercent } from './scoring';

// Emojis appear EXCLUSIVELY in clipboard share text (never in rendered DOM)
const CATEGORY_SHARE_EMOJI: Record<CategoryId, string> = {
  geography: '\u{1F30D}', // 🌍
  cinema: '\u{1F3AC}', // 🎬
  science: '\u{269B}\u{FE0F}', // ⚛️
  wildlife: '\u{1F981}', // 🦁
  landmarks: '\u{1F3DB}\u{FE0F}', // 🏛️
  gaming: '\u{1F579}\u{FE0F}', // 🕹️
  food: '\u{1F37D}\u{FE0F}', // 🍽️
  history: '\u{1F4DC}', // 📜
};

const TIER_SHARE_EMOJI: Record<AccuracyTier, string> = {
  bullseye: '\u{1F3AF}', // 🎯
  emerald: '\u{1F7E9}', // 🟩
  yellow: '\u{1F7E8}', // 🟨
  orange: '\u{1F7E7}', // 🟧
  red: '\u{1F7E5}', // 🟥
  timeout: '\u{2B1B}', // ⬛
  skipped: '\u{2B1C}', // ⬜
};

const SNIPER_SHARE_EMOJI = '\u{26A1}'; // ⚡

export function computeFeasibleDailyAverage(puzzle: DailyPuzzle): number {
  const rng = createMulberry32(hashSeedString(`sweet-spot-avg:${puzzle.seedKey}`));
  let total = 0;
  for (const round of puzzle.rounds) {
    const metric = METRIC_CONFIGS[round.metricId];
    const baseMean = metric.k >= 12 ? 640 : metric.k >= 8 ? 690 : 735;
    const jitter = Math.round((rng() - 0.5) * 90);
    total += baseMean + jitter;
  }
  return Math.round(total / 5) * 5;
}

/**
 * Formats a WhatsApp & group-chat optimized share payload:
 * - Bold title + edition (#001 / PRACTICE)
 * - Date + run status
 * - Compact emoji accuracy strip per round
 * - Narrow (<= 22 chars/line) monospace stat block
 */
export function buildShareText(
  puzzle: DailyPuzzle,
  completedRounds: RoundResult[],
  stats?: LifetimeStats,
): string {
  const totalScore = completedRounds.reduce((acc, r) => acc + r.totalScore, 0);
  const avgErr = computeAverageErrorPercent(completedRounds);
  const dailyAvg = computeFeasibleDailyAverage(puzzle);
  const bullseyes = completedRounds.filter((r) => r.bonusType === 'bullseye').length;
  const totalRounds = puzzle.rounds.length;
  const completedCount = completedRounds.length;

  const tag =
    puzzle.mode === 'daily'
      ? formatEditionTag(puzzle.editionNumber)
      : 'PRACTICE';

  const line1 = `*THE SWEET SPOT* ${tag}`;
  const statusText =
    completedCount >= totalRounds
      ? `COMPLETED ${completedCount}/${totalRounds}`
      : `ENDED @ R${completedCount}`;
  const line2 = `${puzzle.dateKey} \u00B7 ${statusText}`;

  const roundLines = completedRounds.map((round) => {
    const catEmoji = CATEGORY_SHARE_EMOJI[round.category];
    const shotTokens = round.shots.map((shot) => TIER_SHARE_EMOJI[shot.tier]);
    if (round.bonusType === 'sniper') {
      shotTokens.push(SNIPER_SHARE_EMOJI);
    }
    return `${catEmoji} ${shotTokens.join('')} (${round.totalScore})`;
  });

  // Narrow WhatsApp-safe monospace block (every line strictly <= 22 chars)
  const statLines: string[] = [
    `FINAL SCORE  ${totalScore}/${MAX_BASE_SCORE}`,
    `DAILY AVG    ${dailyAvg}/${MAX_BASE_SCORE}`,
    `AVG ERROR    ${avgErr.toFixed(1)}%`,
    `BULLSEYES    ${bullseyes}/${totalRounds}`,
  ];

  if (puzzle.mode === 'daily' && stats && stats.currentStreak > 0) {
    statLines.push(`STREAK       ${stats.currentStreak}`);
  }

  return [
    line1,
    line2,
    '',
    ...roundLines,
    '',
    '```',
    ...statLines,
    '```',
  ].join('\n');
}

export async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to hidden readonly textarea for older mobile browsers / WebViews
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function trackScoreSharedEvent(payload: {
  mode: 'daily' | 'practice';
  editionNumber: number;
  totalScore: number;
}): void {
  try {
    if (typeof window === 'undefined') return;
    const va = (
      window as unknown as {
        va?: (cmd: string, data: Record<string, unknown>) => void;
      }
    ).va;
    va?.('event', { name: 'score_shared', ...payload });
    window.dispatchEvent(
      new CustomEvent('score_shared', { detail: payload }),
    );
  } catch {
    // Analytics must never interrupt share UX
  }
}
