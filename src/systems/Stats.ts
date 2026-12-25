// Campaign completion ranking: D–S from kills, headshot rate, time, and
// documents recovered (recordings + documents tracked via tapes count).
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S';

export function rankScore(stats: { kills: number; headshots: number; duration: number; tapes: number }): Rank {
  const headRate = stats.kills > 0 ? stats.headshots / stats.kills : 0;
  const timeBonus = stats.duration <= 5400 ? 1 : 0.8; // 90 min target
  const score = (headRate * 40 + Math.min(1, stats.kills / 300) * 30 + stats.tapes * 10 + (timeBonus - 0.8) * 20);
  if (score >= 80) return 'S';
  if (score >= 65) return 'A';
  if (score >= 45) return 'B';
  if (score >= 25) return 'C';
  return 'D';
}
