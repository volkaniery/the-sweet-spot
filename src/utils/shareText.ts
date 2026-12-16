import { MAX_BASE_SCORE } from '../data/catalog';
import type {
  AccuracyTier,
  CategoryId,
  DailyPuzzle,
  LifetimeStats,
  RoundResult,
} from '../types/game';
import { formatEditionTag } from './dailyGenerator';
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

export function buildShareText(
  puzzle: DailyPuzzle,
  completedRounds: RoundResult[],
  stats?: LifetimeStats,
): string {
  const totalScore = completedRounds.reduce((acc, r) => acc + r.totalScore, 0);
  const avgErr = computeAverageErrorPercent(completedRounds);
  const tag =
    puzzle.mode === 'daily'
      ? formatEditionTag(puzzle.editionNumber)
      : 'PRACTICE';

  const header = `*SWEET SPOT* ${tag}`;

  const roundLines = completedRounds.map((round) => {
    const catEmoji = CATEGORY_SHARE_EMOJI[round.category];
    const shotTokens = round.shots.map((shot) => TIER_SHARE_EMOJI[shot.tier]);
    if (round.bonusType === 'sniper') {
      shotTokens.push(SNIPER_SHARE_EMOJI);
    }
    return `${catEmoji} ${shotTokens.join(' ')} (${round.totalScore})`;
  });

  // Narrow WhatsApp-safe monospace block (every line strictly <= 22 chars)
  const statLines: string[] = [
    `SCORE   ${totalScore} / ${MAX_BASE_SCORE}`,
    `AVG ERR ${avgErr.toFixed(1)}%`,
  ];

  if (puzzle.mode === 'daily' && stats && stats.currentStreak > 0) {
    statLines.push(`STREAK  ${stats.currentStreak}`);
  }

  return [header, ...roundLines, '```', ...statLines, '```'].join('\n');
}
