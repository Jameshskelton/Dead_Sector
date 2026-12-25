export type WeaponModelKind = 'pistol' | 'smg' | 'rifle' | 'ak' | 'shotgun' | 'lmg' | 'marksman' | 'plasma' | 'knife';

export type FireMode = 'hitscan' | 'projectile' | 'melee';

export interface WeaponDef {
  id: string;
  name: string;
  model: WeaponModelKind;
  damage: number;
  pellets: number;
  magSize: number;
  rpm: number;
  headshotMult: number;
  recoilKick: number;   // degrees of pitch per shot
  recoilSide: number;   // radians of yaw randomness per shot
  spreadHip: number;    // radians
  spreadAds: number;    // radians
  reloadTime: number;   // seconds
  reserveMax: number;
  fireMode: FireMode;
  soundId: string;
  price: number;        // wall-buy cost; 0 = not wall-buyable
  meleeRange?: number;
  meleeCooldown?: number;
  projectileSpeed?: number;
  explodeRadius?: number;
  tracerColor: number;
}

export const WEAPONS: Record<string, WeaponDef> = {
  m9: {
    id: 'm9', name: 'M9', model: 'pistol', damage: 35, pellets: 1, magSize: 15, rpm: 350,
    headshotMult: 2.5, recoilKick: 1.6, recoilSide: 0.012, spreadHip: 0.035, spreadAds: 0.012,
    reloadTime: 1.4, reserveMax: 120, fireMode: 'hitscan', soundId: 'pistol', price: 0,
    tracerColor: 0xffd27a,
  },
  knife: {
    id: 'knife', name: 'COMBAT KNIFE', model: 'knife', damage: 100, pellets: 1, magSize: 0, rpm: 0,
    headshotMult: 1, recoilKick: 0, recoilSide: 0, spreadHip: 0, spreadAds: 0,
    reloadTime: 0, reserveMax: 0, fireMode: 'melee', soundId: 'melee', price: 0,
    meleeRange: 2.2, meleeCooldown: 0.45, tracerColor: 0xffffff,
  },
  mp5: {
    id: 'mp5', name: 'MP5', model: 'smg', damage: 28, pellets: 1, magSize: 30, rpm: 800,
    headshotMult: 2.2, recoilKick: 0.9, recoilSide: 0.008, spreadHip: 0.045, spreadAds: 0.015,
    reloadTime: 1.8, reserveMax: 240, fireMode: 'hitscan', soundId: 'smg', price: 750,
    tracerColor: 0xffd27a,
  },
  m4: {
    id: 'm4', name: 'M4A1', model: 'rifle', damage: 45, pellets: 1, magSize: 30, rpm: 700,
    headshotMult: 2.4, recoilKick: 1.3, recoilSide: 0.01, spreadHip: 0.03, spreadAds: 0.008,
    reloadTime: 2.0, reserveMax: 240, fireMode: 'hitscan', soundId: 'rifle', price: 1500,
    tracerColor: 0xffd27a,
  },
  ak47: {
    id: 'ak47', name: 'AK-47', model: 'ak', damage: 60, pellets: 1, magSize: 30, rpm: 600,
    headshotMult: 2.2, recoilKick: 1.9, recoilSide: 0.022, spreadHip: 0.05, spreadAds: 0.014,
    reloadTime: 2.2, reserveMax: 210, fireMode: 'hitscan', soundId: 'ak', price: 1750,
    tracerColor: 0xffb35a,
  },
  shotgun: {
    id: 'shotgun', name: 'SPAS-12', model: 'shotgun', damage: 30, pellets: 8, magSize: 8, rpm: 80,
    headshotMult: 1.6, recoilKick: 4.5, recoilSide: 0.01, spreadHip: 0.09, spreadAds: 0.05,
    reloadTime: 3.2, reserveMax: 64, fireMode: 'hitscan', soundId: 'shotgun', price: 2000,
    tracerColor: 0xffc46a,
  },
  lmg: {
    id: 'lmg', name: 'M249 SAW', model: 'lmg', damage: 55, pellets: 1, magSize: 100, rpm: 750,
    headshotMult: 2.0, recoilKick: 1.1, recoilSide: 0.012, spreadHip: 0.06, spreadAds: 0.02,
    reloadTime: 3.5, reserveMax: 400, fireMode: 'hitscan', soundId: 'lmg', price: 3500,
    tracerColor: 0xffd27a,
  },
  marksman: {
    id: 'marksman', name: 'BAR-12', model: 'marksman', damage: 180, pellets: 1, magSize: 10, rpm: 100,
    headshotMult: 3.0, recoilKick: 5.0, recoilSide: 0.006, spreadHip: 0.02, spreadAds: 0.003,
    reloadTime: 2.6, reserveMax: 60, fireMode: 'hitscan', soundId: 'marksman', price: 3000,
    tracerColor: 0xfff0a0,
  },
  viper: {
    id:'viper', name:'VIPER-45', model:'smg', damage:23, pellets:1, magSize:48, rpm:1100,
    headshotMult:2, recoilKick:0.67, recoilSide:0.011, spreadHip:0.032, spreadAds:0.022,
    reloadTime:2.1, reserveMax:288, fireMode:'hitscan', soundId:'smg', price:0, tracerColor:0x82ffdb,
  },
  hammer: {
    id:'hammer', name:'HAMMER .50', model:'pistol', damage:145, pellets:1, magSize:6, rpm:165,
    headshotMult:3.1, recoilKick:5.1, recoilSide:0.024, spreadHip:0.045, spreadAds:0.005,
    reloadTime:2.3, reserveMax:60, fireMode:'hitscan', soundId:'marksman', price:0, tracerColor:0xff8456,
  },
  plasma: {
    id: 'plasma', name: 'XPL-9 PLASMA', model: 'plasma', damage: 150, pellets: 1, magSize: 25, rpm: 450,
    headshotMult: 2.0, recoilKick: 2.2, recoilSide: 0.015, spreadHip: 0.03, spreadAds: 0.01,
    reloadTime: 2.4, reserveMax: 100, fireMode: 'projectile', soundId: 'plasma', price: 0,
    projectileSpeed: 42, explodeRadius: 0, tracerColor: 0x66ffcc,
  },
};

export const STARTING_WEAPONS = ['m9', 'knife'];

/** Reforge tier costs and effects. Tier N multipliers applied on top of base stats. */
export const REFORGE_TIERS = [
  { cost: 3000, damageMult: 1.25, magMult: 1.5, name: 'Reforge I' },
  { cost: 5000, damageMult: 1.5, magMult: 2.0, name: 'Reforge II' },
  { cost: 8000, damageMult: 1.8, magMult: 2.5, name: 'Reforge III' },
];

export function reforgeStats(tier: number): { damageMult: number; magMult: number; name: string } | null {
  if (tier <= 0) return null;
  const t = REFORGE_TIERS[Math.min(tier - 1, REFORGE_TIERS.length - 1)];
  return { damageMult: t.damageMult, magMult: t.magMult, name: tier <= REFORGE_TIERS.length ? t.name : `Reforge ${tier}` };
}