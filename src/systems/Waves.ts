import { bossFor } from './Bosses';
import type { Encounter } from './Director';
// Reserve boss slots inside the special budget. Small early waves stay entirely regular.
export function composeWave(wave: number, count: number, encounter: Encounter = 'Patrol', random = Math.random): string[] {
  const queue = Array<string>(count).fill('shambler');
  const budget = Math.floor(count * Math.min(0.15, 0.05 + wave * 0.01));
  const boss = bossFor(wave);
  const pool = ['runner', 'runner', 'runner', 'runner'];
  if (wave >= 5) pool.push('armored', 'armored');
  if (wave >= 8) pool.push('brute');
  if (wave >= 10) pool.push('screamer');
  if (encounter === 'Stampede') pool.push('runner','runner','runner','runner');
  if (encounter === 'Siege' && wave >= 5) {
    pool.push('armored','armored','armored');
    if (wave >= 8) pool.push('brute','brute');
  }
  if (wave >= 3) {
    const reserved = boss && budget ? 1 : 0;
    for (let i = 0; i < budget-reserved; i++)
      queue[i] = pool[Math.floor(random() * pool.length)];
    // Pop the boss first, after the Director's opening warning.
    if (reserved) queue[count-1]='boss';
    for (let i = count - 1 - reserved; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  return queue;
}
