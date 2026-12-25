export interface Card {
  name: string;
  category: string;
  detail: string;
  color: string;
}

const red = '#ff8568', amber = '#ffc362', mint = '#81e4c1', blue = '#85cbff';
const card = (name:string, category:string, detail:string, color:string): Card =>
  ({name,category,detail,color});

export const skills = {
  vampirism: card('Vampirism','Melee','Knife kills restore 15 HP per rank.',red),
  steel: card('Cold Steel','Melee','Add 60% knife damage per rank.',red),
  demolition: card('Demolitionist','Explosives','Grenade blast radius grows by 20% per rank.',amber),
  scavenger: card('Scavenger','Ammo','Each kill has a 12% chance per rank to recover half a magazine in reserve.',mint),
  focus: card('Dead Center','Precision','Deal 25% more headshot damage per rank.',blue),
  adrenaline: card('Adrenaline Rush','Mobility','Each kill grants 8% movement speed per rank for four seconds.',mint),
  last: card('Last Magazine','Firepower','The final quarter of a magazine deals 35% extra damage per rank.',red),
  second: card('Second Wind','Recovery','Special kills heal 12 HP and restore 25 stamina per rank.',mint),
  bounty: card('Bounty Hunter','Economy','Earn 15% more points from kills per rank.',amber),
  nerves: card('Steady Hands','Precision','Reduce recoil by 12% per rank.',blue),
  grenade: card('Bandolier','Explosives','Every 15 kills recover one grenade per rank, up to four.',amber),
  field: card('Field Medic','Recovery','Gain 20 maximum HP and heal 20 HP per rank.',mint),
};
export type Skill = keyof typeof skills;

export const attachments = {
  brake: card('Muzzle Brake','Control','Reduce recoil by 35% and tighten spread by 20%.',blue),
  mag: card('Extended Mag','Capacity','Increase magazine capacity by 30% at every tier.',amber),
  loader: card('Speed Loader','Handling','Cut reload time by 25%. Stacks with Rapid Hands.',mint),
};
export type Attachment = keyof typeof attachments;

export const branches = {
  fire: card('Incinerator','Thermal','Burn targets for 60% of impact damage over three seconds. Repeat hits add fuel.',red),
  precision: card('Executioner','Precision','Deal 50% more headshot damage. Shots pass through one enemy for 65% damage.',amber),
  arc: card('Stormbreaker','Electric','Arc to two nearby enemies within five meters for 40% damage each.',blue),
};
export type Branch = keyof typeof branches;
export const branchColor = (branch:Branch) => parseInt(branches[branch].color.slice(1),16);

export class RunSkills {
  private ranks = new Map<Skill,number>();
  kills = 0;
  rush = 0;
  rank(id:Skill) { return this.ranks.get(id) ?? 0; }
  entries() { return [...this.ranks]; }

  available(exclude:Skill[]){
    return (Object.keys(skills) as Skill[]).filter(id => this.rank(id)<3 && !exclude.includes(id));
  }

  draw(exclude:Skill[] = [], random = Math.random): Skill[] {
    const pool=this.available(exclude);
    const result:Skill[] = [];
    while (pool.length && result.length<3)
      result.push(pool.splice(Math.floor(random()*pool.length),1)[0]);
    return result;
  }

  take(id:Skill) {
    if (this.rank(id)>=3) return false;
    this.ranks.set(id,this.rank(id)+1);
    return true;
  }

  damage(head:boolean, melee:boolean, low:boolean) {
    if (melee) return 1+0.6*this.rank('steel');
    return (head ? 1+0.25*this.rank('focus') : 1)*(low ? 1+0.35*this.rank('last') : 1);
  }
}

const profileKey = 'dead-sector.career.v1';
export const kits = [
  {name:'Patrol', weapon:'m9', xp:0, detail:'M9 · 60 reserve · 2 grenades'},
  {name:'Recon', weapon:'mp5', xp:250, detail:'MP5 · 30 reserve · 1 grenade'},
  {name:'Breacher', weapon:'shotgun', xp:750, detail:'SPAS-12 · 16 reserve · 1 grenade'},
  {name:'Gunslinger',weapon:'hammer',xp:1250,detail:'Hammer .50 · 18 reserve · 1 grenade'},
  {name:'Raider',weapon:'viper',xp:2000,detail:'Viper-45 · 96 reserve · 1 grenade'},
];

export class Career {
  xp = 0;
  kit = 0;
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(profileKey) ?? '{}');
      if (Number.isSafeInteger(saved.xp) && saved.xp >= 0) this.xp = saved.xp;
      if (Number.isInteger(saved.kit) && kits[saved.kit]?.xp <= this.xp) this.kit = saved.kit;
    } catch { /* Private browsing or invalid save. */ }
  }

  private save() {
    try { localStorage.setItem(profileKey,JSON.stringify({xp:this.xp,kit:this.kit})); }
    catch { /* Keep unlocks for this session. */ }
  }

  clearWave(kills:number) {
    const gain = 25 + kills;
    return this.bank(gain);
  }

  bank(gain:number) {
    this.xp += gain;
    this.save();
    return gain;
  }

  select(index:number) {
    if (!kits[index] || kits[index].xp > this.xp) return false;
    this.kit = index;
    this.save();
    return true;
  }
}
