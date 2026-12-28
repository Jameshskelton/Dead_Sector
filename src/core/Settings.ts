import {difficultyFor,modifiersFor} from '../systems/Modifiers';
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface Settings {
  difficulty: 'story' | 'normal' | 'hard' | 'nightmare';
  modifiers: string[];
  sensitivity: number;
  adsSensitivity: number;
  brightness:number;
  fov: number;
  graphics: GraphicsPreset;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume:number;
  radioVolume:number;
  reducedDynamicRange:boolean;
  /** Keyboard code that raises/lowers the portable radio. */
  radioKey:string;
  nightMix:boolean;
  filmGrain: boolean;
  distortion:boolean;
  reducedMotion:boolean;
  reducedFlashes:boolean;
  contrastHUD:boolean;
  captions:boolean;
  largeReticle:boolean;
  dismemberment:boolean;
}

export interface ScoreEntry {
  wave: number;
  kills: number;
  headshots: number;
  points: number;
  duration: number;
  date: string;
}

const SETTINGS_KEY = 'deadsector.settings.v1';
const SCORES_KEY = 'deadsector.scores.v1';

export const DEFAULT_SETTINGS: Settings = {
  difficulty: 'normal', modifiers: [],
  sensitivity: 1.0,
  adsSensitivity: 1,
  brightness:1,
  fov: 80,
  graphics: 'high',
  masterVolume: 0.8,
  musicVolume: 0.5,
  sfxVolume: 0.9,
  ambienceVolume:.65,
  radioVolume:.7,
  reducedDynamicRange:false,
  radioKey:'KeyL',
  nightMix:false,
  filmGrain: true,
  distortion:true,
  reducedMotion:false,
  reducedFlashes:false,
  contrastHUD:false,
  captions:false,
  largeReticle:false,
  dismemberment:true,
};

export interface GraphicsProfile {
  shadowMapSize: number;
  shadowsEnabled: boolean;
  shadowCasterCount: number;
  antialias: boolean;
  pixelRatio: number;
  fogDensity: number;
  bloom: boolean;
  grain: boolean;
  zombieAnimDistance: number;
  bloodDecalCap: number;
  maxParticles: number;
}

const GRAPHICS_PROFILES: Record<GraphicsPreset, GraphicsProfile> = {
  low: {
    shadowMapSize: 512, shadowsEnabled: false, shadowCasterCount: 0, antialias: false,
    pixelRatio: 0.75, fogDensity: 0.008, bloom: false, grain: false,
    zombieAnimDistance: 30, bloodDecalCap: 20, maxParticles: 120,
  },
  medium: {
    shadowMapSize: 1024, shadowsEnabled: true, shadowCasterCount: 6, antialias: true,
    pixelRatio: 0.85, fogDensity: 0.012, bloom: false, grain: true,
    zombieAnimDistance: 45, bloodDecalCap: 40, maxParticles: 250,
  },
  high: {
    shadowMapSize: 2048, shadowsEnabled: true, shadowCasterCount: 10, antialias: true,
    pixelRatio: 1.0, fogDensity: 0.016, bloom: true, grain: true,
    zombieAnimDistance: 65, bloodDecalCap: 70, maxParticles: 450,
  },
  ultra: {
    shadowMapSize: 2048, shadowsEnabled: true, shadowCasterCount: 14, antialias: true,
    pixelRatio: 1.0, fogDensity: 0.014, bloom: true, grain: true,
    zombieAnimDistance: 90, bloodDecalCap: 100, maxParticles: 700,
  },
};

export function graphicsProfileFor(preset: GraphicsPreset): GraphicsProfile {
  return GRAPHICS_PROFILES[preset];
}

export class SettingsStore {
  settings: Settings;
  private listeners: Array<() => void> = [];

  constructor() {
    this.settings = this.loadSettings();
  }

  private loadSettings(): Settings {
    try {
      const defaults={...DEFAULT_SETTINGS,reducedMotion:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false};
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Settings>;
        return { ...defaults, ...parsed, difficulty:difficultyFor(parsed.difficulty), modifiers:modifiersFor(parsed.modifiers) };
      }
      return defaults;
    } catch {
      /* corrupted storage — fall through to defaults */
    }
    return { ...DEFAULT_SETTINGS };
  }

  save(): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* storage unavailable (private mode) — settings remain session-only */
    }
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value;
    this.save();
    this.notify();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }
}

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(s =>
        s && typeof s.date==='string' && Number.isFinite(s.duration) && s.duration>=0 &&
        [s.wave,s.kills,s.headshots,s.points].every(n=>Number.isSafeInteger(n) && n>=0)
      ).slice(0,10);
    }
  } catch {
    /* ignore */
  }
  return [];
}

export function saveScore(entry: ScoreEntry): ScoreEntry[] {
  const scores = loadScores();
  scores.push(entry);
  scores.sort((a, b) => b.wave - a.wave || b.kills - a.kills);
  const trimmed = scores.slice(0, 10);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
  return trimmed;
}