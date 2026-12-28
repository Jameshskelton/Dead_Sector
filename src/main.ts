import {orders} from './systems/Dossier';
import {supplyScale,DIFFICULTIES,MODIFIERS,difficultyFor,modifiersFor,type Difficulty} from './systems/Modifiers';
import {incoming,report} from './systems/Region';
import {mercyChapters,mercyTasks,mercyTapes,mercyEndings} from './world/MercyData';
import {endings as defaultEndings,chapter,chapters as defaultChapters,objectives as defaultTasks,recordings as defaultTapes} from './systems/Operation';
import {parseSeed} from './core/SeededRandom';
import { kits } from './systems/Progression';
import { Game, type GameCallbacks, type GamePhase } from './Game';
import { loadScores, type ScoreEntry } from './core/Settings';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function showFatal(msg: string): void {
  const el = $('fatal-error');
  el.classList.remove('hidden');
  el.textContent = msg;
}

async function boot(): Promise<void> {
  const canvas = $<HTMLCanvasElement>('game-canvas');
  const menuMain = $('menu-main');
  const url=new URL(window.location.href);
  const office=url.searchParams.get('map')==='office';
  const ward=url.searchParams.get('map')==='hospital';
  const site=ward?'hospital':office?'office':'outpost';
  const chapters=ward?mercyChapters:defaultChapters;
  const objectives=ward?mercyTasks:defaultTasks;
  const recordings=ward?mercyTapes:defaultTapes;
  const endings=ward?mercyEndings:defaultEndings;
  if(ward){
    menuMain.querySelector('.menu-sub')!.textContent='SAINT MERCY   /   03:17';
    const modes=$<HTMLSelectElement>('mode');
    for(const opt of Array.from(modes.options)){
      if(opt.value==='operation')opt.textContent='Saint Mercy · Night Intake';
      else if(opt.value!=='plus')opt.disabled=opt.hidden=true;
    }
    modes.value='operation';
    $('brief').textContent='A dead pilot is calling from an abandoned hospital. Answer the admissions phone, trace the signal upstairs and get to the roof. Hold M for routes.';
  }
  const locationSelect=$<HTMLSelectElement>('location');
  locationSelect.value=site;
  locationSelect.onchange=()=>{
    if(locationSelect.value!=='outpost')url.searchParams.set('map',locationSelect.value);
    else url.searchParams.delete('map');
    window.location.assign(url.href);
  };
  if(office){
    document.body.classList.add('office');
    menuMain.querySelector('.menu-sub')!.textContent='ORBIT SYSTEMS   /   1966';
    const mode=$<HTMLSelectElement>('mode');
    for(const opt of Array.from(mode.options)){
      if(!['endless','siege'].includes(opt.value))opt.disabled=opt.hidden=true;
    }
    mode.value='endless';
    $('brief').textContent='The night shift never clocked out. Shoot or bash the glass doors to open shortcuts. Hold M for the floor plan.';
  }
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
    const save=game.campaign.read();
    $('continue-run').hidden=office||!save;
    if(save)$('continue-run').textContent='CONTINUE '+(save.plus?'NG+ ':'')+'· '+chapters[chapter(save.wave)][0]+' · W'+save.wave+' · '+difficultyFor(save.difficulty).toUpperCase();
    const plus=$<HTMLOptionElement>('plus-mode');
    plus.disabled=plus.hidden=office||!game.campaign.unlocked;
    const career = game.career;
    $('kit-label').textContent = 'STARTING KIT   /   '+career.xp+' XP';
    kit.replaceChildren(...kits.map((k,i)=>{
      const locked = career.xp < k.xp;
      const opt = new Option(k.name+(locked ? ' · '+k.xp+' XP' : ''),String(i));
      opt.disabled = locked;
      return opt;
    }));
    kit.value = String(career.kit);
    syncKit();
  }
  function syncKit(){
    const k=kits[game!.career.kit];
    const level=$<HTMLSelectElement>('mode').value==='nightmare'?'nightmare':game!.settings.difficulty;
    const rounds=Math.round(k.rounds*supplyScale(level,game!.settings.modifiers));
    $('kit-detail').textContent=k.label+' · '+rounds+' reserve · '+k.grenades+' grenade'+(k.grenades===1?'':'s');
  }
  kit.onchange = () => { game?.career.select(Number(kit.value)); syncCareer(); };

  const onPhaseChange = (phase: GamePhase): void => {
    if (phase === 'menu') syncCareer();
    if(phase==='paused'){
      const op=game!.operation;
      $('archive').hidden=!op;
      if(op){
        $('archive').querySelector('summary')!.textContent='RADIO LOG · '+op.tapes.length+'/3 RECORDINGS';
        $('transcript').textContent=chapters.slice(0,chapter(game!.wave)+1).map(([title,brief],i)=>
          title.toUpperCase()+' — '+brief+'\n'+objectives.slice(0,op.step).filter(t=>chapter(t.wave)===i).map(t=>t.log).join('\n')
        ).concat(recordings.map((t,i)=>op.tapes.includes(i)?t.log:'Missing • Search '+t.log.split(' •')[0])).join('\n\n');
      }
    }
    if (phase === 'paused') $('pause-seed').textContent='RUN SEED  /  '+game!.runSeed;
    setPanels(phase === 'menu' ? 'main' : phase === 'paused' ? 'pause' : phase === 'gameover' ? 'gameover' : 'none');
  };

  const onGameOver:GameCallbacks['onGameOver'] = stats => {
    $('outcome').textContent=game!.mode==='siege' && stats.escaped ? 'SIEGE BROKEN' : stats.escaped ? (game!.operation?.zeroDead?'MISSION COMPLETE':'EXTRACTED') : 'SECTOR OVERRUN';
    const op=game!.operation;
    $('load-death').hidden=stats.escaped||!op||game!.activeModifiers.includes('one-life')||!game!.campaign.read();
    $('epilogue').textContent='';
    const transfer=$('btn-transfer');
    $('btn-again').hidden=!!game!.daily;
    transfer.hidden=!op||!stats.escaped||!!game!.daily;
    transfer.textContent=ward?'RETURN TO OUTPOST 13':'TRANSFER TO SAINT MERCY';
    transfer.onclick=()=>{
      url.searchParams.set('map',ward?'outpost':'hospital');
      window.location.assign(url.href);
    };
    if(op){
      const [title,text]=endings[op.ending(stats.escaped)];
      $('outcome').textContent=title.toUpperCase();
      $('epilogue').textContent=text+'  /  '+game!.campaign.seen.size+' of 5 endings'+
        (stats.escaped&&op.zeroDead&&!game!.daily?' · NEW GAME PLUS AVAILABLE':'')+
        (stats.escaped&&op.zeroDead&&op.sent&&game!.weapons.armory.linked?' / 317 · Your headset clicks. You hear yourself asking for a bed.':'')+
        (stats.escaped&&game!.resonance.count===3?(ward?
          ' / BED ZERO · A second ambulance lands. The sheet on the stretcher rises and falls in time with your breathing.':
          ' / RETURN CHANNEL · At 18:41 command receives your warning. The helicopter never leaves. You watch yourself step off it.'):'')+
        (stats.escaped&&game!.dispatchReport?' / '+game!.dispatchReport:'');
    }
    $('outcome').classList.toggle('danger',!stats.escaped);
    const mm = Math.floor(stats.duration / 60);
    const ss = Math.floor(stats.duration % 60).toString().padStart(2, '0');
    const best = loadScores()[0];
    const rows: Array<[string, string]> = [
      ['DIFFICULTY',game!.difficulty.toUpperCase()],
      ['RUN SEED',String(game!.runSeed)],
      ['WAVE REACHED', String(stats.wave)],
      ['KILLS', String(stats.kills)],
      ['HEADSHOTS', String(stats.headshots)],
      ['CREDITS', String(stats.points)],
      ['CAREER XP',String(game!.career.xp)],
      ['TIME SURVIVED', `${mm}:${ss}`],
    ];
    const r=game!.report;
    const grade=r.grade(stats.wave,stats.kills,stats.headshots,stats.escaped,stats.escaped&&!!op?.zeroDead);
    const pct=(n:number,total:number)=>total?Math.round(n/total*100)+'%':'—';
    rows.unshift(['SURVIVAL GRADE',grade]);
    if(game!.daily)rows.push(['DAILY · UTC',game!.daily]);
    rows.push(['ACCURACY',pct(r.hits,r.shots)],['HEADSHOT KILLS',pct(stats.headshots,stats.kills)],
      ['ROUNDS / KILL',stats.kills?(r.shots/stats.kills).toFixed(2):'—'],['DAMAGE TAKEN',String(Math.round(r.damage))],
      ['BEST UNHURT STREAK',String(r.best)],['LOWEST SURVIVING HP',String(Math.ceil(r.lowest))],
      ['BARRICADES BUILT / LOST',r.constructed+' / '+r.lost],['SUPPLIES SCAVENGED',String(r.collected)],
      ['IN DARKNESS',Math.round(r.dark)+'s'],['PEAK STRESS',pct(r.stress,1)]);
    if(op){
      if(game!.dossier)rows.push(['FIELD ORDERS',op.progress.filter((n,i)=>n>=orders[i][2]).length+'/6'],
        ['DOSSIER',op.sent?'Transmitted':op.evidence.length+'/3 files']);
      const region=game!.regionOutcome;
      rows.push(['DECISIONS',[...r.decisions,region.rescued?'Vale rescued':'Vale left behind',
        region.decoded?'Archive decoded':'',op.tapes.length+' recordings'].filter(Boolean).join(' · ')]);
    }
    if (game!.operation) rows.push(['MISSION XP BANKED',String(stats.banked)],['MISSION XP LOST',String(stats.lost)]);
    const escape=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    gameoverStats.innerHTML =
      rows.map(([l, v]) => `<div class="go-label">${l}</div><div class="go-value">${escape(v)}</div>`).join('') +
      (best && !stats.newBest
        ? `<div class="go-best">BEST RUN: WAVE ${best.wave} — ${best.kills} KILLS</div>`
        : `<div class="go-best">NEW BEST: WAVE ${stats.wave} — ${stats.kills} KILLS</div>`);
  };

  const start=$<HTMLButtonElement>('btn-start');
  start.disabled=true;
  start.textContent=ward?'LOADING SAINT MERCY…':office?'LOADING ORBIT SYSTEMS…':'LOADING OUTPOST 13…';
  menuMain.inert=true;
  try {
    game = new Game(canvas, { onPhaseChange, onGameOver },site);
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      if(game?.phase==='playing')game.pause();
      showFatal('Graphics connection lost. Waiting for recovery. If this persists, reload the page to return to your last checkpoint.');
    });
    canvas.addEventListener('webglcontextrestored',()=>$('fatal-error').classList.add('hidden'));
    await game.loadCourtyard();
    syncCareer();
    game.run();
    menuMain.inert=false;
    start.disabled=false;
    start.textContent='START GAME';
  } catch (err) {
    const message=err instanceof Error ? err.message : String(err);
    const hint=/webgl/i.test(message)
      ? 'Enable hardware acceleration or use a browser with WebGL 2.'
      : 'Reload the page. If hosting locally, serve the full build including the art and audio folders.';
    showFatal(`Failed to start game: ${message}. ${hint}`);
    return;
  }

  // --- Menu wiring ---
  const mode=$<HTMLSelectElement>('mode');
  const difficulty=$<HTMLSelectElement>('difficulty');
  for(const id of Object.keys(DIFFICULTIES) as Difficulty[]){
    const rule=DIFFICULTIES[id];
    difficulty.add(new Option(id.toUpperCase()+'   /   ×'+rule.xp+' XP',id));
  }
  const switches=modifiersFor(Object.keys(MODIFIERS)).map(id=>{
    const label=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';
    box.checked=game!.settings.modifiers.includes(id);
    const title=document.createElement('strong');
    title.textContent=MODIFIERS[id].name;
    const effect=document.createElement('span');
    effect.textContent=MODIFIERS[id].effect;
    label.append(box,title,effect);
    $('challenge-list').append(label);
    box.onchange=()=>{
      game!.settingsStoreSet('modifiers',switches.filter(s=>s.box.checked).map(s=>s.id));
      syncRules();
    };
    return {id,box,label};
  });
  function syncRules(){
    syncKit();
    difficulty.disabled=mode.value==='nightmare';
    difficulty.value=difficulty.disabled?'nightmare':game!.settings.difficulty;
    const r=DIFFICULTIES[difficultyFor(difficulty.value)];
    const ids=modifiersFor(Object.keys(MODIFIERS),['operation','plus'].includes(mode.value),office);
    const active=ids.filter(id=>game!.settings.modifiers.includes(id));
    for(const item of switches)item.label.hidden=!ids.includes(item.id);
    const ammo=Math.round(100*supplyScale(difficultyFor(difficulty.value),active));
    const damage=Math.round(r.damage*(active.includes('infection')?125:100));
    $('rule-summary').textContent=damage+'% infected damage · '+ammo+'% reserves · '+
      (r.regen?Math.round(r.regen*100)+'% regen cap':'No regen')+' · '+r.rest+'s rest';
    $('challenge-title').textContent='RUN MODIFIERS  /  '+(active.length?active.map(id=>MODIFIERS[id].name).join(' · '):'OFF');
  }
  difficulty.onchange=()=>{
    game!.settingsStoreSet('difficulty',difficultyFor(difficulty.value));
    syncRules();
  };
  syncRules();
  const dispatch=!office&&incoming(ward);
  if(dispatch)$('brief').textContent+=' / '+report(dispatch);
  const operationBrief=$('brief').textContent!;
  mode.onchange=()=>{
    syncRules();
    $('brief').textContent=({
      plus:'New Game Plus · Start with an M4, 1,200 credits and ×1.25 mission XP. Expect 12% larger waves, 18% tougher infected and 8% faster pursuit.',
      siege:'Hold for 10 waves of reinforced assaults. Start with 2,000 points. Press B to build. Earn 250 bonus XP for victory.',
      nightmare:'65 starting HP. Faster infected, rolling blackouts and five seconds between waves. Earn 2× wave XP.',
      endless:office?operationBrief:'Survive as long as possible. Press B to build defenses anywhere on clear level ground.',
    } as Record<string,string>)[mode.value] ?? operationBrief;
  };
  const daily=$<HTMLButtonElement>('daily');
  daily.hidden=office||ward;
  daily.textContent='DAILY · HARD / ONE LIFE / M9';
  daily.onclick=()=>game!.startDaily();
  const seed=$<HTMLInputElement>('run-seed');
  seed.oninput=()=>seed.setCustomValidity('');
  start.addEventListener('click',()=>{
    let value:number|undefined;
    try {value=parseSeed(seed.value);}
    catch(error){
      seed.setCustomValidity((error as Error).message);
      seed.reportValidity();
      return;
    }
    seed.blur();
    const plus=mode.value==='plus';
    game!.start(plus?'operation':mode.value as Game['mode'],value,plus);
  });
  for(const id of ['continue-run','load-death'])$(id).onclick=()=>game!.continueCampaign();
  $('btn-replay').addEventListener('click',()=>game!.start(game!.mode,game!.runSeed,game!.plus,false,{difficulty:game!.difficulty,modifiers:game!.activeModifiers,daily:game!.daily}));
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
  const ads = $<HTMLInputElement>('set-ads');
  const sens = $<HTMLInputElement>('set-sensitivity');
  const fov = $<HTMLInputElement>('set-fov');
  const brightness=$<HTMLInputElement>('brightness');
  brightness.oninput=()=>{game!.settingsStoreSet('brightness',Number(brightness.value));game!.applySettings();};
  const gfx = $<HTMLSelectElement>('set-graphics');
  const volMaster = $<HTMLInputElement>('set-vol-master');
  const volMusic = $<HTMLInputElement>('set-vol-music');
  const volAmbient = $<HTMLInputElement>('set-vol-ambient');
  const volSfx = $<HTMLInputElement>('set-vol-sfx');
  const volRadio = $<HTMLInputElement>('set-vol-radio');
  const radioKey = $<HTMLSelectElement>('set-radio-key');
  const grain = $<HTMLInputElement>('set-grain');

  const syncSettingsUI = (): void => {
    const s = game!.settings;
    ads.value = String(s.adsSensitivity);
    sens.value = String(s.sensitivity);
    fov.value = String(s.fov);
    brightness.value=String(s.brightness);
    gfx.value = s.graphics;
    volMaster.value = String(s.masterVolume);
    volMusic.value = String(s.musicVolume);
    volAmbient.value = String(s.ambienceVolume);
    volSfx.value = String(s.sfxVolume);
    volRadio.value = String(s.radioVolume);
    radioKey.value = s.radioKey;
    grain.checked = s.filmGrain;
  };

  ads.addEventListener('input', () => { game!.settingsStoreSet('adsSensitivity', Number(ads.value)); game!.applySettings(); });
  sens.addEventListener('input', () => { game!.settingsStoreSet('sensitivity', parseFloat(sens.value)); game!.applySettings(); });
  fov.addEventListener('input', () => { game!.settingsStoreSet('fov', parseFloat(fov.value)); game!.applySettings(); });
  gfx.addEventListener('change', () => { game!.settingsStoreSet('graphics', gfx.value as never); game!.applySettings(); });
  volMaster.addEventListener('input', () => { game!.settingsStoreSet('masterVolume', parseFloat(volMaster.value)); game!.applySettings(); });
  volMusic.addEventListener('input', () => { game!.settingsStoreSet('musicVolume', parseFloat(volMusic.value)); game!.applySettings(); });
  volAmbient.addEventListener('input', () => { game!.settingsStoreSet('ambienceVolume',parseFloat(volAmbient.value)); game!.applySettings(); });
  volSfx.addEventListener('input', () => { game!.settingsStoreSet('sfxVolume', parseFloat(volSfx.value)); game!.applySettings(); });
  volRadio.addEventListener('input', () => { game!.settingsStoreSet('radioVolume', parseFloat(volRadio.value)); game!.applySettings(); });
  radioKey.addEventListener('change', () => { game!.settingsStoreSet('radioKey', radioKey.value); game!.applySettings(); });
  grain.addEventListener('change', () => { game!.settingsStoreSet('filmGrain', grain.checked); game!.applySettings(); });

  for(const key of ['captions','contrastHUD','nightMix','reducedMotion','reducedFlashes','largeReticle','dismemberment','distortion','reducedDynamicRange'] as const){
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