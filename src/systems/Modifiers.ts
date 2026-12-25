// Difficulty presets and campaign modifiers. Pure data + scaling helpers.
export type Difficulty = 'story' | 'normal' | 'hard' | 'nightmare';
export const DIFFICULTIES: Record<Difficulty, { hp: number; speed: number; ammoBonus: number; perception: number }> = {
  story: { hp: 0.7, speed: 0.9, ammoBonus: 1.5, perception: 0.8 },
  normal: { hp: 1.0, speed: 1.0, ammoBonus: 1.0, perception: 1.0 },
  hard: { hp: 1.3, speed: 1.1, ammoBonus: 0.85, perception: 1.15 },
  nightmare: { hp: 1.5, speed: 1.25, ammoBonus: 0.7, perception: 1.3 },
};

export type ModifierId = 'last-round' | 'blackout' | 'classic-horror' | 'one-life' | 'no-escape' | 'infection' | 'realism';
export const MODIFIERS: Record<ModifierId, { name: string; effect: string }> = {
  'last-round': { name: 'Last Round', effect: 'Ammo halved. Every shot matters.' },
  'blackout': { name: 'Blackout', effect: 'Lights stay off; night mix forced.' },
  'classic-horror': { name: 'Classic Horror', effect: 'Shamblers only. No special infected.' },
  'one-life': { name: 'One Life', effect: 'Permadeath: no revive, no checkpoint restore.' },
  'no-escape': { name: 'No Escape', effect: 'Extraction is disabled; the campaign must be won.' },
  'infection': { name: 'Infection', effect: 'Incoming damage increased; health regenerates slower.' },
  'realism': { name: 'Realism', effect: 'Minimal HUD; prompts hidden.' },
};

export function hpScale(difficulty: Difficulty, wave: number, plus: boolean): number {
  return Math.min(2, 1 + wave * 0.025) * DIFFICULTIES[difficulty].hp * (plus ? 1.18 : 1);
}

export function speedScale(difficulty: Difficulty, wave: number, rush: boolean, plus: boolean): number {
  return Math.min(1.32, 1 + wave * 0.01) * DIFFICULTIES[difficulty].speed * (rush ? 1.28 : 1) * (plus ? 1.08 : 1);
}

export function filterClassic(queue: string[]): string[] {
  return queue.map(id => id === 'shambler' ? 'shambler' : 'shambler');
}
