export const bosses = [
  {name:'The Butcher', hp:1350, speed:1.85, damage:30, scale:1.44, color:0xff884d,
    hint:'Sidestep the charge. Shoot the exposed back.'},
  {name:'The Matron', hp:2100, speed:1.55, damage:26, scale:1.36, color:0xd68aff,
    hint:'Destroy the violet nests to stop regeneration.'},
  {name:'Abomination', hp:3500, speed:1.5, damage:44, scale:1.6, color:0xbafa58,
    hint:'Aim above the armor. Leave the slam radius.'},
] as const;
export const patientZero = {...bosses[2],name:'Patient Zero',hp:4800,color:0xff385a,speed:1.8} as const;
export type BossSpec = typeof bosses[number] | typeof patientZero;
export function bossFor(wave:number):BossSpec | undefined {
  return wave>0 && wave%5===0 ? bosses[(wave/5-1)%bosses.length] : undefined;
}
