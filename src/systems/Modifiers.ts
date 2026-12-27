// Difficulty presets and campaign modifiers. Pure data + scaling helpers.
export type Difficulty = 'story' | 'normal' | 'hard' | 'nightmare';
export const DIFFICULTIES = {
  story:     {hp:.75,speed:.85, damage:.65, ammoBonus:1.5,perception:.75,regen:1,  rest:20,xp:.75},
  normal:    {hp:1,  speed:1,  damage:1,   ammoBonus:1,  perception:1,  regen:.75,rest:12,xp:1},
  hard:      {hp:1.1,speed:1.1,damage:1.35,ammoBonus:.75,perception:1.25,regen:.5,rest:8,xp:1.5},
  nightmare: {hp:1.2,speed:1.2,damage:1.75,ammoBonus:.55,perception:1.5,regen:0,  rest:5,xp:2},
} as const;

export type ModifierId = 'last-round' | 'blackout' | 'classic-horror' | 'one-life' | 'no-escape' | 'infection' | 'realism';
export const MODIFIERS: Record<ModifierId, { name: string; effect: string }> = {
  'last-round': { name: 'Last Round', effect: 'Half reserve ammo and loose rounds.' },
  'blackout': { name: 'Blackout', effect: 'Emergency lighting only. Devices retain grid access.' },
  'classic-horror': { name: 'Classic Horror', effect: 'Only shamblers until Patient Zero.' },
  'one-life': { name: 'One Life', effect: 'No revives or checkpoints for this run.' },
  'no-escape': { name: 'No Escape', effect: 'No early evacuation. Finish the campaign.' },
  'infection': { name: 'Infection', effect: '25% more damage and half recovery speed.' },
  'realism': { name: 'Realism', effect: 'Hide the mission panel and interaction prompts. Hold M for directions.' },
};

export function hpScale(difficulty: Difficulty, wave: number, plus: boolean): number {
  return Math.min(2, 1 + wave * 0.025) * DIFFICULTIES[difficulty].hp * (plus ? 1.18 : 1);
}

export function speedScale(difficulty: Difficulty, wave: number, rush: boolean, plus: boolean): number {
  return Math.min(1.32, 1 + wave * 0.01) * DIFFICULTIES[difficulty].speed * (rush ? 1.28 : 1) * (plus ? 1.08 : 1);
}

export function filterClassic(queue: string[]): string[] {
  return queue.map(()=>'shambler');
}

export function difficultyFor(value:unknown):Difficulty{
  return typeof value==='string'&&Object.hasOwn(DIFFICULTIES,value)?value as Difficulty:'normal';
}
export function modifiersFor(values:unknown,campaign=true,office=false){
  return (Object.keys(MODIFIERS) as ModifierId[]).filter(id=>Array.isArray(values)&&values.includes(id)
    &&(campaign||id!=='no-escape')&&(!office||id!=='blackout'));
}

export function supplyScale(difficulty:Difficulty,modifiers:readonly string[]){
  return DIFFICULTIES[difficulty].ammoBonus*(modifiers.includes('last-round')?.5:1);
}
