import { kits } from './systems/Progression';
import { Game, type GamePhase } from './Game';
import { loadScores, type ScoreEntry } from './core/Settings';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function showFatal(msg: string): void {
  const el = $('fatal-error');
  el.classList.remove('hidden');
  el.textContent = msg;
}

function boot(): void {
  const canvas = $<HTMLCanvasElement>('game-canvas');
  const menuMain = $('menu-main');
  const panelSettings = $('panel-settings');
  const panelControls = $('panel-controls');
  const panelScores = $('panel-scores');
  const menuPause = $('menu-pause');
  const menuGameover = $('menu-gameover');
  const gameoverStats = $('gameover-stats');
  const scoresList = $('scores-list') as HTMLOListElement;

  let game: Game | null = null;

  const setPanels = (which: 'main' | 'pause' | 'gameover' | 'settings' | 'controls' | 'scores' | 'none'): void => {
    for (const [name, el] of [
      ['main', menuMain], ['pause', menuPause], ['gameover', menuGameover],
      ['settings', panelSettings], ['controls', panelControls], ['scores', panelScores],
    ] as Array<[string, HTMLElement]>) {
      el.classList.toggle('hidden', name !== which);
    }
  };

  const kit = $<HTMLSelectElement>('kit');
  const syncCareer = () => {
    if (!game) return;
    const career = game.career;
    $('kit-label').textContent = 'STARTING KIT   /   '+career.xp+' XP';
    kit.replaceChildren(...kits.map((k,i)=>{
      const locked = career.xp < k.xp;
      const opt = new Option(k.name+(locked ? ' · '+k.xp+' XP' : ''),String(i));
      opt.disabled = locked;
      return opt;
    }));
    kit.value = String(career.kit);
    $('kit-detail').textContent = kits[career.kit].detail;
  };
  kit.onchange = () => { game?.career.select(Number(kit.value)); syncCareer(); };

  const onPhaseChange = (phase: GamePhase): void => {
    if (phase === 'menu') syncCareer();
    setPanels(phase === 'menu' ? 'main' : phase === 'paused' ? 'pause' : phase === 'gameover' ? 'gameover' : 'none');
  };

  const onGameOver = (stats: { wave: number; kills: number; headshots: number; points: number; duration: number; escaped:boolean; banked:number; lost:number }): void => {
    $('outcome').textContent=game!.mode==='siege' && stats.escaped ? 'SIEGE BROKEN' : stats.escaped ? (game!.operation?.zeroDead?'MISSION COMPLETE':'EXTRACTED') : 'SECTOR OVERRUN';
    $('outcome').classList.toggle('danger',!stats.escaped);
    const mm = Math.floor(stats.duration / 60);
    const ss = Math.floor(stats.duration % 60).toString().padStart(2, '0');
    const best = loadScores()[0];
    const rows: Array<[string, string]> = [
      ['WAVE REACHED', String(stats.wave)],
      ['KILLS', String(stats.kills)],
      ['HEADSHOTS', String(stats.headshots)],
      ['CREDITS', String(stats.points)],
      ['CAREER XP',String(game!.career.xp)],
      ['TIME SURVIVED', `${mm}:${ss}`],
    ];
    if (game!.operation) rows.push(['MISSION XP BANKED',String(stats.banked)],['MISSION XP LOST',String(stats.lost)]);
    gameoverStats.innerHTML =
      rows.map(([l, v]) => `<div class="go-label">${l}</div><div class="go-value">${v}</div>`).join('') +
      (best && best.wave >= stats.wave
        ? `<div class="go-best">BEST RUN: WAVE ${best.wave} — ${best.kills} KILLS</div>`
        : `<div class="go-best">NEW BEST: WAVE ${stats.wave}!</div>`);
  };

  try {
    game = new Game(canvas, { onPhaseChange, onGameOver });
    syncCareer();
    game.run();
  } catch (err) {
    showFatal(`Failed to start game: ${err instanceof Error ? err.message : String(err)}`);
    return;
  }

  // --- Menu wiring ---
  const mode=$<HTMLSelectElement>('mode');
  const operationBrief=$('brief').textContent!;
  mode.onchange=()=>{
    $('brief').textContent=({
      siege:'Hold for 10 waves of reinforced assaults. Start with 2,000 points. Press B to build. Earn 250 bonus XP for victory.',
      nightmare:'65 starting HP. Faster infected, rolling blackouts and five seconds between waves. Earn 1.5× wave XP.',
      endless:'Survive as long as possible. Press B to build defenses anywhere on clear level ground.',
    } as Record<string,string>)[mode.value] ?? operationBrief;
  };
  $('btn-start').addEventListener('click', () => game!.start(mode.value as Game['mode']));
  $('btn-settings').addEventListener('click', () => setPanels('settings'));
  $('btn-controls').addEventListener('click', () => setPanels('controls'));
  $('btn-scores').addEventListener('click', () => {
    const scores: ScoreEntry[] = loadScores();
    scoresList.innerHTML = scores.length
      ? scores
          .slice(0, 8)
          .map(
            (s) =>
              `<li><span class="score-wave">W${s.wave}</span><span class="score-detail">${s.kills} kills · ${s.headshots} HS · ${s.points} pts · ${Math.floor(s.duration / 60)}m${Math.floor(s.duration % 60)}s</span></li>`,
          )
          .join('')
      : '<li><span class="score-detail">No runs recorded yet.</span></li>';
    setPanels('scores');
  });

  $('btn-resume').addEventListener('click', () => game!.resume());
  $('btn-pause-settings').addEventListener('click', () => setPanels('settings'));
  $('btn-restart').addEventListener('click', () => game!.restart());
  $('btn-quit').addEventListener('click', () => game!.quitToMenu());

  $('btn-again').addEventListener('click', () => game!.restart());
  $('btn-go-menu').addEventListener('click', () => game!.quitToMenu());

  // --- Settings panel wiring ---
  const sens = $<HTMLInputElement>('set-sensitivity');
  const fov = $<HTMLInputElement>('set-fov');
  const gfx = $<HTMLSelectElement>('set-graphics');
  const volMaster = $<HTMLInputElement>('set-vol-master');
  const volMusic = $<HTMLInputElement>('set-vol-music');
  const volSfx = $<HTMLInputElement>('set-vol-sfx');
  const grain = $<HTMLInputElement>('set-grain');

  const syncSettingsUI = (): void => {
    const s = game!.settings;
    sens.value = String(s.sensitivity);
    fov.value = String(s.fov);
    gfx.value = s.graphics;
    volMaster.value = String(s.masterVolume);
    volMusic.value = String(s.musicVolume);
    volSfx.value = String(s.sfxVolume);
    grain.checked = s.filmGrain;
  };

  sens.addEventListener('input', () => { game!.settingsStoreSet('sensitivity', parseFloat(sens.value)); game!.applySettings(); });
  fov.addEventListener('input', () => { game!.settingsStoreSet('fov', parseFloat(fov.value)); game!.applySettings(); });
  gfx.addEventListener('change', () => { game!.settingsStoreSet('graphics', gfx.value as never); game!.applySettings(); });
  volMaster.addEventListener('input', () => { game!.settingsStoreSet('masterVolume', parseFloat(volMaster.value)); game!.applySettings(); });
  volMusic.addEventListener('input', () => { game!.settingsStoreSet('musicVolume', parseFloat(volMusic.value)); game!.applySettings(); });
  volSfx.addEventListener('input', () => { game!.settingsStoreSet('sfxVolume', parseFloat(volSfx.value)); game!.applySettings(); });
  grain.addEventListener('change', () => { game!.settingsStoreSet('filmGrain', grain.checked); game!.applySettings(); });

  for(const key of ['reducedMotion','reducedFlashes','largeReticle'] as const){
    const box=$<HTMLInputElement>(key);
    box.checked=game!.settings[key];
    box.onchange=()=>{
      game!.settingsStoreSet(key,box.checked);
      game!.applySettings();
    };
  }
  syncSettingsUI();

  $('btn-settings-back').addEventListener('click', () => {
    setPanels(game!.phase === 'paused' ? 'pause' : 'main');
  });
  $('btn-controls-back').addEventListener('click', () => setPanels('main'));
  $('btn-scores-back').addEventListener('click', () => setPanels('main'));

  window.addEventListener('beforeunload', () => game?.dispose());

  // Deterministic test hook (Playwright) — does not affect normal play.
  (window as unknown as { __deadSector?: unknown }).__deadSector = { game };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}