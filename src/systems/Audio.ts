import * as THREE from 'three';

type SoundOptions = { pos?: THREE.Vector3; volume?: number; rate?: number };

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volumes = { master: 0.8, music: 0.5, sfx: 0.9 };
  private activeSources = 0;
  private maxConcurrent = 28;
  private ambienceNodes: AudioNode[] = [];
  private musicIntensity = 0;
  private heartbeatTimer = 0;
  private lastThunder = 0;

  get started(): boolean {
    return this.ctx !== null;
  }

  /** Must be called from a user gesture handler. */
  init(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain();
    this.musicGain.connect(this.master);
    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(this.master);
    this.applyVolumes();

    // Pre-generate noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.startAmbience();
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.master) return;
    this.master.gain.value = this.volumes.master;
    this.musicGain!.gain.value = this.volumes.music * 0.5;
    this.sfxGain!.gain.value = this.volumes.sfx;
  }

  setMusicIntensity(v: number): void {
    this.musicIntensity = Math.max(0, Math.min(1, v));
  }

  update(dt: number, health: number): void {
    if (!this.ctx || !this.master) return;
    // Music intensity swells with wave pressure
    if (this.musicGain) {
      this.musicGain.gain.value = this.volumes.music * 0.5 * (0.7 + this.musicIntensity * 0.3);
    }
    // Heartbeat when low health
    if (health > 0 && health < 40) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const interval = 0.35 + (health / 40) * 0.55;
        this.heartbeatTimer = interval;
        this.playHeartbeat(1 - health / 40);
      }
    }
    // Occasional thunder
    this.lastThunder -= dt;
    if (this.lastThunder <= 0 && Math.random() < 0.0005) {
      this.lastThunder = 20 + Math.random() * 40;
      this.playThunder();
    }
  }

  play(soundId: string, opts: SoundOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    if (this.activeSources >= this.maxConcurrent) return;

    let dest: AudioNode = this.sfxGain;
    if (opts.pos) {
      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'linear';
      panner.refDistance = 4;
      panner.maxDistance = 60;
      panner.rolloffFactor = 1.2;
      const p = opts.pos;
      panner.positionX.value = p.x;
      panner.positionY.value = p.y ?? 1;
      panner.positionZ.value = p.z;
      panner.connect(this.sfxGain);
      dest = panner;
    }

    this.activeSources++;
    const cleanup = (): void => {
      this.activeSources--;
    };

    switch (soundId) {
      case 'pistol': this.playGunshot(ctx, dest, 0.5, 900, 2200, cleanup); break;
      case 'smg': this.playGunshot(ctx, dest, 0.3, 1200, 2800, cleanup); break;
      case 'rifle': this.playGunshot(ctx, dest, 0.55, 800, 2400, cleanup); break;
      case 'ak': this.playGunshot(ctx, dest, 0.7, 600, 2000, cleanup); break;
      case 'shotgun': this.playGunshot(ctx, dest, 1.0, 400, 1600, cleanup); break;
      case 'lmg': this.playGunshot(ctx, dest, 0.6, 700, 2200, cleanup); break;
      case 'marksman': this.playGunshot(ctx, dest, 1.2, 300, 1400, cleanup); break;
      case 'plasma': this.playPlasma(ctx, dest, cleanup); break;
      case 'melee': this.playMelee(ctx, dest, cleanup); break;
      case 'reload': this.playReload(ctx, dest, cleanup); break;
      case 'empty': this.playEmpty(ctx, dest, cleanup); break;
      case 'footstep': this.playFootstep(ctx, dest, cleanup); break;
      case 'zombie_footstep': this.playZombieFootstep(ctx, dest, cleanup); break;
      case 'groan': this.playGroan(ctx, dest, cleanup); break;
      case 'zombie_attack': this.playZombieAttack(ctx, dest, cleanup); break;
      case 'impact': this.playImpact(ctx, dest, cleanup); break;
      case 'explosion': this.playExplosion(ctx, dest, cleanup); break;
      case 'wave_start': this.playWaveStart(ctx, dest, cleanup); break;
      case 'powerup': this.playPowerup(ctx, dest, cleanup); break;
      case 'purchase': this.playPurchase(ctx, dest, cleanup); break;
      case 'door_unlock': this.playDoorUnlock(ctx, dest, cleanup); break;
      case 'barricade_break': this.playBarricadeBreak(ctx, dest, cleanup); break;
      case 'scream': this.playScream(ctx, dest, cleanup); break;
      case 'spit': this.playSpit(ctx, dest, cleanup); break;
      case 'headshot': this.playHeadshot(ctx, dest, cleanup); break;
      default: cleanup();
    }
  }

  // --- Sound synths ---------------------------------------------------------

  private playGunshot(ctx: AudioContext, dest: AudioNode, vol: number, lowHz: number, hiHz: number, cleanup: () => void): void {
    const t = ctx.currentTime;
    // Noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.8 + Math.random() * 0.4;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (lowHz + hiHz) / 2;
    bp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(hiHz, t);
    lp.frequency.exponentialRampToValueAtTime(lowHz * 2, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    noise.connect(bp).connect(lp).connect(g).connect(dest);
    noise.start(t, Math.random() * 1.5);
    noise.stop(t + 0.15);
    noise.onended = cleanup;
    // Low thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.08);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og).connect(dest);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  private playPlasma(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.25);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(lp).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.3);
    osc.onended = cleanup;
  }

  private playMelee(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2000, t);
    hp.frequency.exponentialRampToValueAtTime(600, t + 0.15);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    noise.connect(hp).connect(g).connect(dest);
    noise.start(t, Math.random());
    noise.stop(t + 0.2);
    noise.onended = cleanup;
  }

  private playReload(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const click = (dt: number, freq: number): void => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.03);
      osc.connect(g).connect(dest);
      osc.start(t + dt);
      osc.stop(t + dt + 0.04);
    };
    click(0, 1200);
    click(0.35, 900);
    click(0.7, 1400);
    // Delayed cleanup via last source
    const osc = ctx.createOscillator();
    osc.frequency.value = 100;
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.9);
    osc.onended = cleanup;
  }

  private playEmpty(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2500, t);
    osc.frequency.exponentialRampToValueAtTime(1800, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.05);
    osc.onended = cleanup;
  }

  private playFootstep(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.5 + Math.random() * 0.3;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400 + Math.random() * 200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    noise.connect(lp).connect(g).connect(dest);
    noise.start(t, Math.random() * 1.5);
    noise.stop(t + 0.1);
    noise.onended = cleanup;
  }

  private playZombieFootstep(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.3 + Math.random() * 0.2;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 250;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    noise.connect(lp).connect(g).connect(dest);
    noise.start(t, Math.random() * 1.5);
    noise.stop(t + 0.12);
    noise.onended = cleanup;
  }

  private playGroan(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const dur = 0.7 + Math.random() * 0.6;
    const base = 70 + Math.random() * 60;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5 + Math.random() * 4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = base * 0.15;
    lfo.connect(lfoGain).connect(osc.frequency);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(lp).connect(g).connect(dest);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur);
    lfo.stop(t + dur);
    osc.onended = cleanup;
  }

  private playZombieAttack(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    // Snarl + swipe
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    const dist = ctx.createWaveShaper();
    dist.curve = new Float32Array([-1, -0.5, 0, 0.5, 1]);
    osc.connect(dist).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.26);
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 1.4;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1500;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.15, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    noise.connect(hp).connect(ng).connect(dest);
    noise.start(t, Math.random());
    noise.stop(t + 0.14);
    noise.onended = cleanup;
  }

  private playImpact(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800 + Math.random() * 600;
    bp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    noise.connect(bp).connect(g).connect(dest);
    noise.start(t, Math.random() * 1.5);
    noise.stop(t + 0.08);
    noise.onended = cleanup;
  }

  private playExplosion(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.4;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, t);
    lp.frequency.exponentialRampToValueAtTime(80, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    noise.connect(lp).connect(g).connect(dest);
    noise.start(t);
    noise.stop(t + 1.0);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.6, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(og).connect(dest);
    osc.start(t);
    osc.stop(t + 0.7);
    osc.onended = cleanup;
  }

  private playWaveStart(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    // Siren-like sweep
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.linearRampToValueAtTime(440, t + 0.5);
    osc.frequency.linearRampToValueAtTime(220, t + 1.0);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.1);
    g.gain.setValueAtTime(0.25, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(lp).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 1.3);
    osc.onended = cleanup;
  }

  private playPowerup(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.3);
      osc.connect(g).connect(dest);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.35);
    });
    const osc = ctx.createOscillator();
    osc.frequency.value = 50;
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.6);
    osc.onended = cleanup;
  }

  private playPurchase(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, t);
    osc.frequency.exponentialRampToValueAtTime(900, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.18);
    osc.onended = cleanup;
  }

  private playDoorUnlock(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.7;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + 0.6);
    bp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    noise.connect(bp).connect(g).connect(dest);
    noise.start(t);
    noise.stop(t + 0.85);
    noise.onended = cleanup;
  }

  private playBarricadeBreak(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.playbackRate.value = 0.6 + Math.random() * 0.5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600 + Math.random() * 400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, t + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.1);
      noise.connect(lp).connect(g).connect(dest);
      noise.start(t + i * 0.05, Math.random());
      noise.stop(t + i * 0.05 + 0.12);
    }
    const osc = ctx.createOscillator();
    osc.frequency.value = 60;
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.5);
    osc.onended = cleanup;
  }

  private playScream(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(1600, t + 0.3);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.7);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    osc.connect(lp).connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.85);
    osc.onended = cleanup;
  }

  private playSpit(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2000, t);
    bp.frequency.exponentialRampToValueAtTime(500, t + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    noise.connect(bp).connect(g).connect(dest);
    noise.start(t);
    noise.stop(t + 0.26);
    noise.onended = cleanup;
  }

  private playHeadshot(ctx: AudioContext, dest: AudioNode, cleanup: () => void): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g).connect(dest);
    osc.start(t);
    osc.stop(t + 0.12);
    osc.onended = cleanup;
  }

  private playHeartbeat(intensity: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const thump = (dt: number, vol: number): void => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, t + dt);
      osc.frequency.exponentialRampToValueAtTime(35, t + dt + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol * intensity, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.12);
      osc.connect(g).connect(this.master!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.14);
    };
    thump(0, 0.5);
    thump(0.18, 0.3);
  }

  private playThunder(): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = 0.15;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.exponentialRampToValueAtTime(60, t + 2.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    noise.connect(lp).connect(g).connect(this.musicGain!);
    noise.start(t);
    noise.stop(t + 3);
  }

  // --- Ambience ---------------------------------------------------------------

  private startAmbience(): void {
    const ctx = this.ctx!;
    // Drone
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 45;
    const drone2 = ctx.createOscillator();
    drone2.type = 'sine';
    drone2.frequency.value = 46.5; // beat frequency
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.05;
    drone.connect(droneGain);
    drone2.connect(droneGain);
    droneGain.connect(this.musicGain!);
    drone.start();
    drone2.start();
    this.ambienceNodes.push(drone, drone2, droneGain);

    // Wind (filtered noise loop)
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 300;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.03;
    // Slow LFO on wind
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    wind.connect(windFilter).connect(windGain).connect(this.musicGain!);
    wind.start();
    lfo.start();
    this.ambienceNodes.push(wind, windFilter, windGain, lfo, lfoGain);
  }

  stop(): void {
    if (!this.ctx) return;
    for (const node of this.ambienceNodes) {
      if (node instanceof OscillatorNode || node instanceof AudioBufferSourceNode) {
        try { node.stop(); } catch { /* already stopped */ }
      }
      node.disconnect();
    }
    this.ambienceNodes = [];
    this.ctx.close().catch(() => { /* ignore */ });
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
  }
}