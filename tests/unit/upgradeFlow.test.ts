import {generator as annexPower} from '../../src/systems/PowerGrid';
import {PERKS} from '../../src/entities/Perks';
import { ANOMALIES } from '../../src/systems/Anomalies';
import {exposedAt} from '../../src/world/MapData';
import { Raycaster, Vector3 } from 'three';
import {PowerUpManager,POWERUP_INFO} from '../../src/systems/PowerUps';
import {mercyPower,mercy,mercyCases,mercyTasks,mercyPad,mercyMed} from '../../src/world/MercyData';
import {floorAt as hospitalFloor} from '../../src/world/Elevation';
import {objectives,pad} from '../../src/systems/Operation';
import {IMPASSABLE} from '../../src/systems/Navigation';

import { afterEach, expect, it, vi } from 'vitest';
import { Game } from '../../src/Game';

vi.mock('three', async importOriginal=>({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    shadowMap = {};
    setPixelRatio() {}
    setSize() {}
  },
}));
vi.mock('../../src/systems/Audio',()=>({AudioSystem:class {
  init() {}
  stop() {}
  pause() {}
  play() {}
  setMusicIntensity() {}
  setVolumes() {}
  setRadioVolume() {}
  setReducedDynamicRange() {}
  setAcousticResolver() {}
  follow() {}
  update() {}
}}));

class ElementStub extends EventTarget {
  hidden=false;
  children:ElementStub[]=[];
  classList={add:vi.fn(),remove:vi.fn(),toggle:vi.fn()};
  style={setProperty:vi.fn()};
  textContent='';
  onclick?:()=>void;
  getContext() { return new Proxy({}, {get:()=>()=>({})}); }
  appendChild(el:ElementStub){this.children.push(el);}
  replaceChildren(){this.children=[];}
  querySelector(){return this.children[0];}
  click(){this.onclick?.();}
  focus(){}
  remove(){}
  requestPointerLock(){}
}

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

function setupGame(location:'outpost'|'office'|'hospital'='outpost', autoStart=true) {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage',{getItem:()=>null,setItem:vi.fn()});
  const nodes = new Map<string,ElementStub>();
  function element(id:string) {
    if (!nodes.has(id)) nodes.set(id,new ElementStub());
    return nodes.get(id)!;
  }
  vi.stubGlobal('document',Object.assign(new EventTarget(),{
    getElementById:element,querySelector:element,body:new ElementStub(),createElement:()=>new ElementStub(),
  }));
  vi.stubGlobal('window',Object.assign(new EventTarget(),{innerWidth:1280,innerHeight:720,devicePixelRatio:1}));
  const game = new Game(new ElementStub() as unknown as HTMLCanvasElement,{onPhaseChange:vi.fn(),onGameOver:vi.fn()},location);
  if(autoStart)game.start();
  const tick = ()=>game['update'](1/60);
  return {game,tick,element};
}

it('plays through a skill draft, a canceled purchase, all three tiers and a restart',()=>{
  const {game,tick,element} = setupGame();
  game.wave=5;
  game.points=17000;
  game['waveActive']=true;
  tick();
  expect(game.phase).toBe('choosing');
  const cards = element('upgrade-list');
  expect(cards.children).toHaveLength(3);
  const initial = cards.children.map(c=>c.children[1].textContent);
  element('upgrade-roll').click();
  expect(game.points).toBe(16500);
  expect(cards.children.every(c=>!initial.includes(c.children[1].textContent))).toBe(true);
  cards.children[0].click();
  expect(game.phase).toBe('playing');
  expect(element('hud-perks').children).toHaveLength(1);

  game['grid'].start(5);
  const bench=game['stations'].find(s=>s.type==='reforge')!;
  const bx=bench.x+1.5*Math.sin(bench.rot),bz=bench.z+1.5*Math.cos(bench.rot);
  game.player.position.set(bx,0,bz);
  game.player.camera.position.set(bx,1.6,bz);
  const interact = ()=>{game.input.justPressed.add('KeyF');tick();};
  interact();
  expect(game.phase).toBe('choosing');
  element('upgrade-back').click();
  expect(game.points).toBe(16500);
  interact();
  cards.children[1].click();
  expect(game.weapons.current?.attachment).toBe('mag');
  interact();
  expect(game.weapons.current?.tier).toBe(2);
  interact();
  cards.children[2].click();
  expect(game.weapons.current?.branch).toBe('arc');
  expect(game.points).toBe(500);
  game['applyPowerUp']('double_credits');
  game['doubleCreditsTimer']=0.01;
  tick();
  expect(game['creditsMult']).toBe(1);
  game.restart();
  expect(game.weapons.current?.tier).toBe(0);
  expect(game.career.xp).toBe(25);
  expect(element('hud-perks').children).toHaveLength(0);
});

it('opens real collision and navigation routes with shots and restores them on restart',()=>{
  const {game,tick}=setupGame();
  const panel=game['builtMap']!.panels.get('breach_court')!;
  const cell=game.nav.cellIndex(-12.5,5.5);
  const blocked=()=>game.collision.raycast({x:-10,y:1.6,z:5.5},{x:-1,y:0,z:0},4).id;
  expect(blocked()).toBe('breach_court');
  expect(game.nav.blocked[cell]).toBe(1);
  game.player.position.set(-10,0,5.5);
  game.player.yaw=Math.PI/2;
  game.input.mouse.left=true;
  for(let i=0;i<100;i++) tick();
  game.input.mouse.left=false;
  expect(panel.visible).toBe(false);
  expect(blocked()).toBeUndefined();
  expect(game.nav.blocked[cell]).toBe(0);
  expect(game.collision.dynamicBox('annex_door')?.active).toBe(true);
  game.restart();
  expect(blocked()).toBe('breach_court');
  expect(panel.visible).toBe(true);
  expect(game.nav.blocked[cell]).toBe(1);
});

it('starts wave five with a boss, removes cover by explosion, and resets cleanly',()=>{
  const {game,element,tick}=setupGame();
  game.wave=4;
  game['startWave']();
  for(let i=0;i<320;i++) tick();
  expect(game.zombies.fight.status?.name).toBe('The Butcher');
  expect(element('boss-label').textContent).toContain('BUTCHER');
  const {box,prop}=game['movable'].find(m=>m.prop.cover&&m.box.active)!;
  expect(box.active).toBe(true);
  game['explodeGrenade'](game.player.position.clone().set(prop.x,0,prop.z));
  tick();
  expect(box.active).toBe(false);
  game.restart();
  expect(game.zombies.fight.status).toBeNull();
  expect(box.active).toBe(true);
});

it('routes every campaign task, gates phases and lets a survivor gamble the bonus',()=>{
  const {game,tick,element}=setupGame();
  const op=game.operation!;
  game.wave=5;
  game['waveTimer']=0;
  tick();
  expect(game.wave).toBe(5);
  for (const [index,task] of objectives.entries()) {
    if (task.wave>game.wave) {
      game.wave=task.wave-1;
      game['startWave']();
    }
    game.nav.computeFlow(0,0);
    const reachable=[-1,0,1].some(dx=>[-1,0,1].some(dz=>
      game.nav.dist[game.nav.cellIndex(task.x+dx,task.z+dz)]<IMPASSABLE));
    expect(reachable,task.label).toBe(true);
    game.player.position.set(task.x,0,task.z);
    game['getNearestInteraction']()!.action();
    expect(op.step).toBe(index+1);
    if (index===3) {
      expect(game['grid'].online).toBe(true);
      game.wave=10;
      game['spawnBudget']=0;
      tick();
      element('upgrade-list').children[0].click();
      game.input.justPressed.add('KeyN');
      tick();
      expect(op.multiplier).toBe(1.25);
    }
  }
  const xp=game.career.xp;
  game['gameOver']();
  expect(game.career.xp).toBe(xp+Math.floor(op.payout/2));
  game.restart();
  expect(game.operation!.step).toBe(0);
  expect(game.operation!.bonus).toBe(0);
});

it('starts an early pickup and banks the bonus only after 90 seconds inside the pad',()=>{
  const {game,tick}=setupGame();
  const op=game.operation!;
  game.wave=10;
  op.step=4;
  op.decision=true;
  op.bonus=400;
  game.input.justPressed.add('KeyX');
  tick();
  expect(op.extraction).toBe('approach');
  game.player.position.set(pad.x,3.5,pad.z);
  game.weapons.current!.reserve=0;
  game.input.justPressed.add('KeyF');
  tick();
  expect(game.weapons.current!.reserve).toBe(game.weapons.current!.def.magSize*2);
  game.weapons.current!.reserve=5;
  tick();
  expect(game.weapons.current!.reserve).toBe(5);
  expect(op.extraction).toBe('assault');
  expect(game['assaultStage']).toBe(1);
  game['updateWaves'](31);
  expect(game['assaultStage']).toBe(2);
  game['updateWaves'](49);
  expect(game['assaultStage']).toBe(3);
  game.player.position.set(0,0,0);
  game['updateWaves'](20);
  expect(op.remaining).toBeCloseTo(10,1);
  expect(game.career.xp).toBe(0);
  game.player.position.set(pad.x,3.5,pad.z);
  game['updateWaves'](10);
  expect(game.phase).toBe('gameover');
  expect(game.career.xp).toBe(400);
});

it('spawns Patient Zero in the final boss slot and requires pickup after the kill',()=>{
  const {game,tick}=setupGame();
  game.wave=29;
  game.operation!.step=objectives.length;
  game['startWave']();
  game['spawnBudget']=1;
  for(let i=0;i<320;i++) tick();
  expect(game.zombies.fight.status?.name).toBe('Patient Zero');
  const boss=game.zombies['zombies'].find(z=>z.active && z.def.isBoss)!;
  game.zombies.damage(boss.id,99999,true,0,0);
  for(let i=0;i<120;i++) tick();
  expect(game.operation!.extraction).toBe('approach');
  expect(game.operation!.zeroDead).toBe(true);
  game.start('endless');
  game.restart();
  expect(game.operation).toBeUndefined();
});

it.each([0,1,2])('builds defense %i, engages a target and cleans up',kind=>{
  const {game,tick,element}=setupGame();
  game.start('siege');
  game.input.justPressed.add('KeyB');
  tick();
  expect(game.phase).toBe('choosing');
  element('upgrade-list').children[kind].click();
  expect(game.points).toBe(2000-[350,500,1250][kind]);
  expect(game['defenses'].children).toHaveLength(1);
  const z=game.zombies.spawn('shambler',0,-2.3)!;
  tick();
  expect(z.hp).toBeLessThan(100);
  if(kind===0) expect(z.speedMod).toBeLessThan(1);
  if(kind===1) expect(game['defenses'].children).toHaveLength(0);
  game.restart();
  expect(game['defenses'].children).toHaveLength(0);
  expect(game.points).toBe(2000);
});

it('prevents unpaid deployment and awards the Siege victory bonus',()=>{
  const {game,tick,element}=setupGame();
  game.start('siege');
  game.points=20;
  game.input.justPressed.add('KeyB');
  tick();
  element('upgrade-list').children[2].click();
  expect(game.points).toBe(20);
  expect(game['defenses'].children).toHaveLength(0);
  game.wave=10;
  game['waveActive']=true;
  tick();
  expect(game.phase).toBe('gameover');
  expect(game.career.xp).toBe(275);
});

it('applies Nightmare rules and equips career weapons without leaking rules on restart',()=>{
  const {game,tick}=setupGame();
  expect(game.career.select(3)).toBe(false);
  game.career.bank(1250);
  expect(game.career.select(3)).toBe(true);
  game.start('nightmare');
  expect(game.player.health).toBe(65);
  expect(game.weapons.current?.def.id).toBe('hammer');
  expect(game.weapons.current?.reserve).toBe(10);
  game.wave=1;
  game['waveActive']=true;
  tick();
  expect(game.career.xp).toBe(1300);
  expect(game['waveTimer']).toBe(5);
  game.career.bank(713);
  expect(game.career.select(4)).toBe(true);
  game.start('operation');
  expect(game.player.health).toBe(100);
  expect(game.weapons.current?.def.id).toBe('viper');
  expect(game.weapons.current?.reserve).toBe(96);
});

it('applies comfort preferences without reallocating the shadow map',()=>{
  const {game}=setupGame();
  const fog=game.scene.fog;
  for(const key of ['reducedMotion','reducedFlashes','largeReticle'] as const)
    game.settingsStoreSet(key,true);
  game.applySettings();
  expect(game.player.reducedMotion).toBe(true);
  expect(game.particles.reducedFlashes).toBe(true);
  expect(document.body.classList.toggle).toHaveBeenCalledWith('large-reticle',true);
  expect(game.scene.fog).toBe(fog);
  game.settingsStoreSet('graphics','low');
  game.applySettings();
  expect(game.scene.fog).not.toBe(fog);
});

it('shows a countdown and a text warning on low ammo without rebuilding unchanged powerups',()=>{
  const {game,tick,element}=setupGame();
  game.weapons.current!.mag=2;
  game['applyPowerUp']('double_credits');
  tick();
  expect(element('hud-count-label').textContent).toBe('NEXT IN · S');
  expect(element('ammo-status').textContent).toBe('[R] RELOAD');
  const list=game['hud']['powerupList'];
  const chip=list.children[0];
  expect(chip).toBeDefined();
  tick();
  expect(list.children[0]).toBe(chip);
});

it('gives mines a lethal core against late shamblers while preserving grenade falloff',()=>{
  const {game}=setupGame();
  const z=game.zombies.spawn('shambler',1.59,0,2)!;
  const center=game.player.position.clone().set(0,0,0);
  game['explodeGrenade'](center);
  expect(z.hp).toBeGreaterThan(0);
  z.hp=200;
  game['explodeGrenade'](center,true);
  expect(z.hp).toBe(0);
});

it('lands a fully aimed opening shot on a distant head and confirms the killing hit',()=>{
  const {game,tick,element}=setupGame();
  game.input.mouse.right=true;
  for(let i=0;i<25;i++) tick();
  const z=game.zombies.spawn('shambler',0,-9)!;
  z.parts.root.rotation.set(0,0,0);
  z.hp=80;
  game.player.pitch=Math.atan2(1.8-game.player.camera.position.y,9);
  game.input.mouse.left=true;
  tick();
  expect(z.hp).toBe(0);
  expect(game.headshots).toBe(1);
  expect(element('hitmarker').classList.add).toHaveBeenCalledWith('show');
});

it('buffers a landing jump, cancels sprint on aim and requires a stamina recovery',()=>{
  const {game,tick}=setupGame();
  const p=game.player;
  game.input.keys.add('ShiftLeft');
  game.input.keys.add('KeyW');
  tick();
  expect(p.isSprinting).toBe(true);
  game.input.mouse.right=true;
  tick();
  expect(p.isSprinting).toBe(false);
  game.input.mouse.right=false;
  p['stamina']=0.1;
  tick();
  expect(p.winded).toBe(true);
  for(let i=0;i<25;i++) tick();
  expect(p.isSprinting).toBe(false);
  p.position.y=0.02;
  p.grounded=false;
  p.vel.y=-2;
  game.input.justPressed.add('Space');
  tick();
  tick();
  expect(p.vel.y).toBeGreaterThan(0);
  game.restart();
  expect(p.winded).toBe(false);
});

it('telegraphs a swipe and lets the player dodge during windup',()=>{
  const {game,tick}=setupGame();
  const z=game.zombies.spawn('shambler',0,-1)!;
  z.state='pursue';
  for(let i=0;i<20;i++) tick();
  expect(z.state).toBe('attack');
  expect(z.parts.root.position.z).toBeGreaterThan(z.pos.z);
  expect(game.player.health).toBe(100);
  game.player.position.z=3;
  for(let i=0;i<6;i++) tick();
  expect(game.player.health).toBe(100);
  expect(z.attackCooldown).toBeGreaterThan(0);
});

it('restores severed parts on pool reuse and respects the effects switch',()=>{
  const {game}=setupGame();
  const h=game.zombies;
  const z=h.spawn('shambler',0,-3)!;
  const shot={dir:z.pos.clone().normalize(),low:false,surface:z.parts.armL.children[0]};
  h.damage(z.id,150,false,0,0,false,shot);
  expect(z.parts.armL.visible).toBe(false);
  expect(h.debris.children).toHaveLength(1);
  h.clearAll();
  expect(h.debris.children).toHaveLength(0);
  game.settingsStoreSet('dismemberment',false);
  game.applySettings();
  const next=h.spawn('shambler',0,-3)!;
  expect(next.parts.armL.visible).toBe(true);
  h.damage(next.id,150,true,0,0,false,shot);
  expect(next.parts.head.visible).toBe(true);
  expect(h.debris.children).toHaveLength(0);
});

it('opens both flank routes, resets them and respects the campaign gate on skip',()=>{
  const {game,tick}=setupGame();
  for(const id of ['breach_depot','breach_motor']){
    const box=game.collision.dynamicBox(id)!;
    const cell=game.nav.cellIndex((box.minX+box.maxX)/2,(box.minZ+box.maxZ)/2);
    expect(game.nav.blocked[cell]).toBe(1);
    game['destruction'].hit(id,500);
    tick();
    expect(box.active).toBe(false);
    expect(game.nav.blocked[cell]).toBe(0);
    game.restart();
    expect(box.active).toBe(true);
  }
  game.wave=5;
  game.input.justPressed.add('KeyN');
  tick();
  expect(game.wave).toBe(5);
  game.operation!.step=2;
  game.input.justPressed.add('KeyN');
  tick();
  expect(game.wave).toBe(6);
});

it('can fire the first shell during a shotgun reload without conjuring ammunition',()=>{
  const {game,tick}=setupGame();
  game.weapons.addWeapon('shotgun');
  for(let i=0;i<20;i++) tick();
  const gun=game.weapons.current!;
  gun.mag=0;
  gun.reserve=5;
  game.input.justPressed.add('KeyR');
  for(let i=0;i<30;i++) tick();
  expect(gun.mag).toBe(1);
  expect(gun.reserve).toBe(4);
  game.input.mouse.left=true;
  tick();
  expect(game.weapons.snapshot()?.reloading).toBe(false);
  expect(gun.mag).toBe(0);
  expect(gun.reserve).toBe(4);
});

it.each(['outpost','hospital','challenge'] as const)('simulates the full %s campaign with accelerated kills, phase choices and a timed pickup',location=>{
  const challenge=location==='challenge';
  const {game,tick,element}=setupGame(challenge?'outpost':location,!challenge);
  if(challenge){
    game.settingsStoreSet('difficulty','hard');
    game.settingsStoreSet('modifiers',['classic-horror','no-escape','one-life','infection','blackout','realism','last-round']);
    game.start('operation',1842);
    expect(game.weapons.current?.reserve).toBe(23);
    expect(game.player.recoveryRate).toBe(.5);
  }
  const ward=location==='hospital';
  const op=game.operation!;
  const bosses:string[]=[];
  let kills=0;
  for(let wave=1;wave<=30;wave++){
    game['waveTimer']=0;
    tick();
    expect(game.wave).toBe(wave);
    while(op.target(wave)){
      const step=op.step;
      const target=op.target(wave)!;
      game.player.position.set(target.x,hospitalFloor(target.x,target.z),target.z);
      game['getNearestInteraction']()!.action();
      if(!ward)game.player.position.set(0,0,0);
      expect(op.step).toBe(step+1);
    }
    // Exercise each real spawn queue, skipping travel and death animations.
    while(game['spawnBudget']>0){
      if(!game['spawnNextZombie']()) throw Error('no approach on wave '+wave);
      const enemy=game.zombies['zombies'].find(z=>z.active)!;
      if(challenge&&!enemy.def.isBoss)expect(enemy.def.id).toBe('shambler');
      if(enemy.def.isBoss) bosses.push(game.zombies.fight.status!.name);
      game.zombies.damage(enemy.id,100000,true,0,0);
      kills++;
      enemy.active=false;
    }
    tick();
    if(game.phase==='choosing') element('upgrade-list').children[0].click();
    if(challenge)expect(op.decision).toBe(false);
    if(op.decision){
      game.input.justPressed.add('KeyN');
      tick();
    }
  }
  expect(game.kills).toBe(kills);
  expect(bosses).toHaveLength(challenge?1:6);
  expect(bosses.at(-1)).toBe('Patient Zero');
  expect(op.step).toBe(ward?mercyTasks.length:objectives.length);
  expect(op.multiplier).toBe(2);
  expect(op.extraction).toBe('approach');
  game.player.position.set(op.pad.x,hospitalFloor(op.pad.x,op.pad.z),op.pad.z);
  game.input.justPressed.add('KeyF');
  tick();
  const before=game.career.xp;
  for(let i=0;i<900 && game.phase==='playing';i++) game['updateWaves'](0.1);
  expect(game.phase).toBe('gameover');
  expect(game.career.xp).toBe(before+Math.floor(op.payout*(challenge?1.5:1)));
  if(challenge)expect(game.continueCampaign()).toBe(false);
},15000);

it('uses the rescue hull as cover and keeps the opening objective lane clear',()=>{
  const {game}=setupGame();
  const shot=(x:number,y:number)=>game.collision.raycast({x,y,z:0},{x:0,y:0,z:-1},9).dist;
  expect(shot(4.9,1.55)).toBeGreaterThan(3.8);
  expect(shot(4.9,1.55)).toBeLessThan(4.5);
  expect(shot(4.9,3.4)).toBeGreaterThan(8);
  expect(shot(0,1.55)).toBeGreaterThan(8);
  expect(game.nav.blocked[game.nav.cellIndex(4.9,-5.35)]).toBe(1);
  game.nav.computeFlow(0,0);
  expect(game.nav.dist[game.nav.cellIndex(0,-4)]).toBeLessThan(IMPASSABLE);
});

it('times footsteps by distance and cancels unfinished reload sounds on weapon switch',()=>{
  const {game,tick}=setupGame();
  const cue=vi.spyOn(game.audio,'play');
  for(let i=0;i<32;i++)tick();
  expect(cue).not.toHaveBeenCalledWith('footstep',expect.anything());
  game.input.keys.add('KeyW');
  for(let i=0;i<45;i++)tick();
  expect(cue).toHaveBeenCalledWith('footstep',expect.anything());
  game.weapons.current!.mag=0;
  game.input.justPressed.add('KeyR');
  tick();
  expect(cue).toHaveBeenCalledWith('reload',expect.anything());
  game.weapons.switchTo(1);
  for(let i=0;i<100;i++)tick();
  expect(cue).not.toHaveBeenCalledWith('insert');
  expect(cue).not.toHaveBeenCalledWith('bolt');
});

it('rerolls deployed loot and cover while retaining playable routes and correct collision',()=>{
  const {game}=setupGame();
  const signature=()=>({
    barrels:game['barrels'].map(b=>[b.pos.x,b.pos.z]),
    cover:game['movable'].filter(m=>!m.barrel).map(m=>[m.prop.x,m.prop.z]),
    guns:game['stations'].filter(s=>s.weapon).map(s=>[s.x,s.z,s.weapon])
  });
  const seen=signature();
  const seeds=vi.spyOn(Math,'random');
  const count=Number(process.env.LAYOUT_SAMPLES??32);
  try{
    for(let i=0;i<count;i++){
      seeds.mockReturnValueOnce((i+.5)/count);
      game.restart();
      const next=signature();
      for(const key of ['barrels','cover','guns'] as const)expect(next[key]).not.toEqual(seen[key]);
      expect(game.powerups.activeCount).toBe(0);
      expect(game.collision.clearSegment(0,1.5,0,0,0,-9)).toBe(true);
      for(const {box,prop,barrel} of game['movable']){
        const {x,z}=prop;
        expect(box.active).toBe(true);
        expect((box.minX+box.maxX)/2).toBeCloseTo(x);
        expect((box.minZ+box.maxZ)/2).toBeCloseTo(z);
        expect(game.nav.blocked[game.nav.cellIndex(x,z)]).toBe(1);
        expect(game.collision.clearSegment(x,.28,z,0,.12,0)).toBe(false);
        expect((prop.cover??prop.barrel)!.position.x).toBe(x);
        if(barrel)expect(barrel.pos.z).toBe(z);
      }
      game['unlockDoor']('bunker_door',true);
      game['unlockDoor']('annex_door',true);
      game['unlockDoor']('east_gate',true);
      game.nav.computeFlow(0,0);
      for(const task of [...objectives,pad]){
        expect([-1,0,1].some(dx=>[-1,0,1].some(dz=>
          game.nav.dist[game.nav.cellIndex(task.x+dx,task.z+dz)]<IMPASSABLE)),task.label).toBe(true);
      }
      for(const s of game['stations'].filter(s=>s.weapon)){
        const x=s.x+Math.sin(s.rot),z=s.z+Math.cos(s.rot);
        expect(game.nav.dist[game.nav.cellIndex(x,z)],s.id+' '+x+','+z).toBeLessThan(IMPASSABLE);
        game.player.position.set(x,0,z);
        game.player.camera.position.set(x,1.6,z);
        expect(game['getNearestInteraction']()?.prompt,s.id+' '+x+','+z).toContain(String(s.cost));
      }
    }
  }finally{seeds.mockRestore();}
},30000);

it('only rolls for confirmed kills, never elapsed time, wave starts or nonlethal hits',()=>{
  const {game}=setupGame();
  const random=vi.fn(()=>0);
  const loot=game.powerups=new PowerUpManager(game.scene,game.nav,game.collision,random);
  loot.update(120,0,0,()=>{});
  game.wave=9;
  game['startWave']();
  const zombie=game.zombies.spawn('shambler',0,-4)!;
  game.zombies.damage(zombie.id,1,false,0,0);
  expect(random).not.toHaveBeenCalled();
  expect(loot.activeCount).toBe(0);
  game.zombies.damage(zombie.id,1000,false,0,0);
  expect(loot.activeCount).toBe(1);
  const {pos,mesh}=loot.pickups[0];
  expect(Math.hypot(pos.x,pos.z+4)).toBeLessThan(1);
  expect(loot.update(.1,pos.x,pos.z,()=>{})).toEqual(['resupply']);
  expect(mesh.parent).toBeNull();
  game.restart();
  expect(loot.activeCount).toBe(0);
});

it('uses a 5% cutoff, selects all six rewards and caps drops until expiry',()=>{
  const {game}=setupGame();
  const random=vi.fn(()=>0);
  const loot=new PowerUpManager(game.scene,game.nav,game.collision,random);
  random.mockReturnValueOnce(.05);
  loot.onKill(0,-4);
  expect(loot.activeCount).toBe(0);
  const kinds=Object.keys(POWERUP_INFO);
  for(const [i,kind] of kinds.entries()){
    random.mockReturnValueOnce(.04999).mockReturnValueOnce((i+.5)/kinds.length);
    loot.onKill(0,-4);
    expect(loot.pickups[0].kind).toBe(kind);
    loot.clear();
  }
  loot.onKill(0,-4);
  loot.onKill(0,4);
  expect(loot.activeCount).toBe(1);
  loot.onKill(0,0);
  expect(loot.activeCount).toBe(2);
  loot.update(45,0,0,()=>{});
  expect(loot.activeCount).toBe(0);
});

it('replays the layout, attack rolls and opening horde after a different run',()=>{
  const {game,tick}=setupGame();
  const sample=(seed:number)=>{
    game.start('endless',seed);
    expect(game.runSeed).toBe(seed);
    expect(game.debugPerf().window.frames).toBe(0);
    game.input.mouse.left=true;
    tick();
    game.input.mouse.left=false;
    const yaw=game.player.yaw;
    for(let i=0;i<720;i++)tick();
    return {
      yaw,
      guns:game['stations'].filter(s=>s.weapon).map(s=>[s.weapon,s.x,s.z]),
      props:game['movable'].map(({prop})=>[prop.x,prop.z,prop.rot]),
      actors:game.zombies.actors.map(z=>[z.id,z.parts.root.name,z.pos.x,z.pos.z,z.animPhase])
    };
  };
  const a=sample(0);
  expect(a.actors.length).toBeGreaterThan(0);
  const b=sample(42);
  expect(b.guns).not.toEqual(a.guns);
  expect(b.props).not.toEqual(a.props);
  expect(b.yaw).not.toBe(a.yaw);
  game.zombies.spawn('brute',5,6);
  game['unlockDoor']('bunker_door',true);
  expect(sample(0)).toEqual(a);
});

it('uses seeded off-camera sleepers inside the wave budget and rallies the last one',()=>{
  const {game,tick}=setupGame();
  const deploy=()=>{
    game.start('endless',1842);
    tick();
    game['startWave']();
    while(game['spawnBudget']>0)expect(game['spawnNextZombie']()).toBe(true);
    expect(game.zombies.activeCount).toBe(8);
    const sleepers=game.zombies.actors.filter(z=>z.state==='dormant');
    expect(sleepers).toHaveLength(1);
    return sleepers[0];
  };
  const first=deploy();
  const body=deploy();
  expect(body.pos.toArray()).toEqual(first.pos.toArray());
  expect(body.yaw).toBe(first.yaw);
  expect(body.pos.distanceTo(game.player.position)).toBeGreaterThanOrEqual(8);
  for(const z of game.zombies.actors)if(z!==body)game.zombies.damage(z.id,1000,true,0,0);
  expect(game.kills).toBe(7);
  expect(game.zombies.activeCount).toBe(1);
  for(let i=0;i<430;i++)tick();
  expect(body.state).toBe('rising');
  expect(game['waveActive']).toBe(true);
  game.zombies.damage(body.id,1000,true,0,0);
  tick();
  expect(game.kills).toBe(8);
  expect(game['waveActive']).toBe(false);
});

it('wakes a sleeper with a real gunshot while leaving quiet movement unnoticed',()=>{
  const {game,tick}=setupGame();
  game.start('endless',1842);
  const z=game.zombies.spawn('shambler',0,-5)!;
  game.zombies.layDormant(z,0);
  game.input.keys.add('KeyC');
  game.input.keys.add('KeyW');
  for(let i=0;i<30;i++)tick();
  expect(z.state).toBe('dormant');
  game.input.mouse.left=true;
  tick();
  expect(z.state).toBe('rising');
});

function grabScene(){
  const scene=setupGame();
  const h=scene.game.zombies;
  const z=h.spawn('shambler',0,-1.25)!;
  z.state='pursue';
  z.trauma.attempts=2;
  const step=(n:number)=>{for(let i=0;i<n;i++)scene.tick();};
  return {...scene,h,z,step};
}

it('warns before a grab and lets the player back away before contact',()=>{
  const {game,h,step,element}=grabScene();
  step(5);
  expect(h.grab.actor).toBeDefined();
  expect(h.grab.held).toBe(false);
  expect(element('grab-text').textContent).toContain('BACK AWAY');
  game.input.keys.add('KeyS');
  step(32);
  expect(h.grab.actor).toBeUndefined();
  expect(game.player.health).toBe(100);
});

it('restrains movement, permits aim and shoves once with protection from repeat grabs',()=>{
  const {game,h,z,step}=grabScene();
  step(43);
  expect(h.grab.held).toBe(true);
  const start=game.player.position.clone();
  game.input.keys.add('KeyW');
  game.input.justPressed.add('Space');
  game.input.mouse.dx=25;
  step(3);
  expect(game.player.position.equals(start)).toBe(true);
  expect(game.player.yaw).not.toBe(0);
  game.input.keys.clear();
  game.input.keys.add('KeyE');
  step(1);
  expect(game.player.staminaFraction).toBeCloseTo(.8,1);
  expect(h.grab.actor).toBeUndefined();
  expect(z.state).toBe('stagger');
  const second=h.spawn('shambler',1,0)!;
  second.trauma.attempts=1;
  second.state='pursue';
  step(5);
  expect(h.grab.actor).toBeUndefined();
  expect(z.pos.z).toBeLessThan(-1.25);
});

it('bites only once at the deadline and releases on a killing shot or restart',()=>{
  const {game,h,z,step}=grabScene();
  step(131);
  expect(h.grab.held).toBe(true);
  expect(game.player.health).toBe(100);
  step(12);
  expect(h.grab.actor).toBeUndefined();
  expect(game.player.health).toBe(80);
  expect(game['session'].pack?.infected).toBe(true);
  h.clearAll();
  game.player.reset(0,0,0);
  const next=h.spawn('shambler',0,-1.25)!;
  next.state='pursue';
  next.trauma.attempts=2;
  step(44);
  expect(h.grab.held).toBe(true);
  h.damage(z.id,400,true,0,0);
  expect(h.grab.actor).toBeUndefined();
  game.restart();
  expect(h.grab.held).toBe(false);
});

it('a real M9 hit on the grabbing shambler interrupts its hold',()=>{
  const {game,h,step,z}=grabScene();
  step(43);
  expect(h.grab.held).toBe(true);
  game.player.pitch=-.25;
  game.input.mouse.left=true;
  step(1);
  expect(z.hp).toBeLessThan(100);
  expect(h.grab.actor).toBeUndefined();
  expect(game.player.health).toBe(100);
});

it('escapes a hold with the equipped knife and restores movement',()=>{
  const {game,h,step,z}=grabScene();
  game.weapons.switchTo(1);
  step(43);
  expect(h.grab.held).toBe(true);
  game.player.pitch=-.25;
  game.input.justPressed.add('KeyV');
  step(1);
  expect(z.hp).toBe(0);
  expect(h.grab.actor).toBeUndefined();
  game.input.keys.add('KeyS');
  step(5);
  expect(game.player.z).toBeGreaterThan(0);
});

it('opens a field case, treats wounds from the pack and resets on switching modes',()=>{
  const {game,element,tick}=setupGame();
  game.start('operation',1842);
  const c=game['sites'].cases[0];
  game.player.position.set(c.x,0,c.z+1.3);
  tick();
  const search=game['getNearestInteraction']()!;
  // Recorded cases show REC instead of SEARCH, but are still searchable.
  expect(search.prompt).toMatch(/SEARCH|REC/);
  search.action();
  expect(c.items).toHaveLength(0);
  const pack=game['session'].pack!;
  expect(pack.items.ammo).toBeGreaterThan(0);
  game.player.health=60;
  pack.bleeding=true;
  game.input.justPressed.add('KeyI');
  tick();
  expect(game.phase).toBe('choosing');
  element('upgrade-list').children[0].click();
  expect(game.player.health).toBe(80);
  expect(pack.bleeding).toBe(false);
  expect(game.phase).toBe('playing');
  game.start('endless',1842);
  expect(game['session'].pack).toBeUndefined();
  expect(game['sites'].visible).toBe(false);
});

it('opens shortcuts only from inside and updates collision, navigation and shutters',()=>{
  const {game,tick}=setupGame();
  for(const [id,x,z,side] of [['freight',-31.5,14,1],['decon',21.5,-13,-1]] as const){
    const cell=game.nav.cellIndex(x,z);
    const active=()=>game.collision.dynamicBox(id)?.active;
    game.player.position.set(x,0,z-side);
    tick();
    game['getNearestInteraction']()!.action();
    expect(active()).toBe(true);
    expect(game.nav.blocked[cell]).toBe(1);
    game.player.position.set(x,0,z+side);
    tick();
    game['getNearestInteraction']()!.action();
    expect(active()).toBe(false);
    expect(game.nav.blocked[cell]).toBe(0);
    for(let i=0;i<20;i++)tick();
    expect(game['builtMap']!.doorMeshes.get(id)!.visible).toBe(false);
  }
  game.restart();
  expect(game.collision.dynamicBox('freight')?.active).toBe(true);
  expect(game['builtMap']!.doorMeshes.get('decon')!.visible).toBe(true);
});

it('requires power for a decoy, pulses locally and enforces its cooldown',()=>{
  const {game,tick}=setupGame();
  game.player.position.set(-31.5,0,11);
  tick();
  expect(game['getNearestInteraction']()?.prompt).toContain('NO POWER');
  game['restorePower']();
  const noise=vi.spyOn(game['zombies'],'noise');
  game['getNearestInteraction']()!.action();
  tick();
  expect(noise).toHaveBeenCalledWith(game['alarms'][0].button.position,'generator',game.collision);
  expect(game['alarms'][0].cooldown).toBeGreaterThan(44);
  game['grid'].reset();
  tick();
  expect(game['alarms'][0].remaining).toBe(0);
});

it('spends stamina for a gun bash and a heavy knife attack',()=>{
  const {game,tick}=setupGame();
  const initial=game.player.staminaPoints;
  game.input.justPressed.add('KeyV');
  tick();
  expect(game.player.staminaPoints).toBeCloseTo(initial-16);
  game.input.endFrame();
  game.weapons.switchTo(1);
  for(let i=0;i<60;i++)tick();
  const before=game.player.staminaPoints;
  game.input.mouse.right=true;
  tick();
  expect(game.player.staminaPoints).toBeLessThan(before-27);
});

it('leaves a usable approach to every supply case across different cover layouts',()=>{
  const {game}=setupGame();
  for(const seed of [0,18,42,1842,4294967295]){
    game.start('operation',seed);
    for(const c of game['sites'].cases){
      const access=[-1,1].some(sign=>{
        const z=c.z+sign*1.4;
        if(game.nav.blocked[game.nav.cellIndex(c.x,z)])return false;
        game.player.position.set(c.x,0,z);
        game.player.camera.position.set(c.x,1.6,z);
        // Recorded cases show REC instead of SEARCH, but are still searchable.
        return /SEARCH|REC/.test(game['getNearestInteraction']()?.prompt ?? '');
      });
      expect(access,seed+' at '+c.x+','+c.z).toBe(true);
    }
  }
});

it('connects all Orbit spawn points and stations before any glass breaks',async()=>{
  const {office}=await import('../../src/world/OfficeData');
  const {game,tick}=setupGame('office');
  expect(game.mode).toBe('endless');
  expect(game.operation).toBeUndefined();
  expect(game['grid'].online).toBe(true);
  expect(game['builtMap']!.panels.size).toBe(6);
  const reachable=(x:number,z:number)=>game.nav.dist[game.nav.cellIndex(x,z)]<IMPASSABLE;
  for(const {x,z} of office.spawns)expect(reachable(x,z),x+','+z).toBe(true);
  for(const st of game["stations"]){
    const x=st.x+1.6*Math.sin(st.rot),z=st.z+1.6*Math.cos(st.rot);
    expect(reachable(x,z),st.id).toBe(true);
    game.player.position.set(x,0,z);
    tick();
    expect(game['getNearestInteraction']()?.prompt,st.id).toBeTruthy();
  }
  game.start('siege',1966);
  expect(game.points).toBe(2000);
  game['startWave']();
  expect(game['spawnNextZombie']()).toBe(true);
});

it('shatters the office glass with a real pistol round or bash and repairs it on retry',()=>{
  const {game,tick}=setupGame('office');
  const panel=game['builtMap']!.panels.get('glass_0_-1')!;
  const cell=game.nav.cellIndex(0,-5);
  expect(game.nav.blocked[cell]).toBe(1);
  game.input.mouse.left=true;
  tick();
  expect(panel.visible).toBe(false);
  expect(game.nav.blocked[cell]).toBe(0);
  expect(game.collision.dynamicBox(panel.name)?.active).toBe(false);
  game.restart();
  expect(panel.visible).toBe(true);
  expect(game.nav.blocked[cell]).toBe(1);
  game.player.position.set(0,0,-3.85);
  game.input.justPressed.add('KeyV');
  tick();
  expect(panel.visible).toBe(false);
});

it('seeds the lit cigarettes independently and holds indoor lighting through late waves',()=>{
  const {game}=setupGame('office');
  const lit=(seed:number)=>{
    game.start('endless',seed);
    return game.officeFX!.children.filter(m=>m.visible&&m.name==='ember').map(m=>m.position.toArray());
  };
  const initial=lit(1966);
  expect(initial).toHaveLength(12);
  expect(lit(1967)).not.toEqual(initial);
  expect(lit(1966)).toEqual(initial);
  game['storm'].update(.1,1);
  const sun=game['moon']!.intensity;
  game['storm'].update(30,28);
  expect(game['moon']!.intensity).toBe(sun);
  expect(game['storm'].intensity).toBe(0);
});

it('keeps the sights and bore clear on the camera ray while tracking and firing',()=>{
  const {game,tick}=setupGame();
  const camera=game.player.camera;
  game.input.mouse.right=true;
  for(const id of ['m9','hammer','mp5','viper','m4','ak47','lmg','marksman','plasma','shotgun']){
    if(id!=='m9') game.weapons.addWeapon(id);
    for(let i=0;i<44;i++) tick();
    expect(game.player.aim,id).toBe(1);
    const rig=game.weapons['rigs'].get(id)!;
    const rear=rig.sight!;
    const front=rear.getObjectByName('front-sight')!;
    for(const fire of [false,true]){
      game.input.mouse.dx=8;
      game.input.mouse.left=fire;
      tick();
      game.input.mouse.dx=0;
      game.input.mouse.left=false;
      camera.updateMatrixWorld(true);
      for(const marker of [rear,front]){
        const p=marker.getWorldPosition(new Vector3()).project(camera);
        expect(Math.hypot(p.x,p.y),id).toBeLessThan(1e-6);
        expect(Math.abs(p.z),id).toBeLessThan(1);
      }
      const ray=new Raycaster(camera.position,camera.getWorldDirection(new Vector3()).add(new Vector3(0,.0001,0)).normalize());
      const blockers=ray.intersectObject(rig.group).filter(hit=>hit.object.name!=='aim-dot');
      expect(blockers.map(hit=>hit.object.name),id).toEqual([]);
    }
  }
});

it('recovers pitch and yaw after firing and scales look speed when aiming',()=>{
  const {game,tick}=setupGame();
  const p=game.player;
  const pitch=p.pitch, yaw=p.yaw;
  game.input.mouse.left=true;
  tick();
  expect(p.pitch).toBeGreaterThan(pitch);
  game.input.mouse.left=false;
  game.input.mouse.right=true;
  for(let i=0;i<75;i++) tick();
  expect(p.pitch).toBeCloseTo(pitch,5);
  expect(p.yaw).toBeCloseTo(yaw,5);
  game.input.mouse.dx=10;
  p.adsSensitivity=.5;
  tick();
  const half=yaw-p.yaw;
  game.input.mouse.dx=10;
  p.adsSensitivity=1;
  tick();
  expect(yaw-p.yaw).toBeCloseTo(3*half,5);
});

it('rocks the AK magazine into place and only charges an empty rifle',()=>{
  const {game,tick}=setupGame();
  game.weapons.addWeapon('ak47');
  const gun=game.weapons.current!;
  const rig=game.weapons['rigs'].get('ak47')!;
  for(let i=0;i<21;i++) tick();
  for(const rounds of [0,12]){
    gun.mag=rounds;
    const total=rounds+gun.reserve;
    game.input.justPressed.add('KeyR');
    tick();
    game.input.justPressed.clear();
    let angle=0,bolt=0;
    for(let i=0;i<145;i++){
      tick();
      angle=Math.max(angle,rig.mag.rotation.x);
      bolt=Math.max(bolt,rig.handle.position.z);
    }
    expect(angle).toBeGreaterThan(.5);
    expect(bolt>.05).toBe(rounds===0);
    expect(gun.mag+gun.reserve).toBe(total);
    expect(gun.mag).toBe(30);
    expect(rig.mag.position.length()).toBe(0);
    expect(rig.handle.position.z).toBe(0);
  }
});

it('prioritizes directional grab captions and clears stale input on focus loss',()=>{
  const {game,element}=setupGame();
  game.settingsStoreSet('captions',true);
  game.applySettings();
  game.player.yaw=0;
  const pos=game.player.position.clone();
  game['caption']('GRAB',pos.clone().add(new Vector3(0,0,2)),3);
  game['caption']('FOOTSTEPS',pos.clone().add(new Vector3(1,0,0)),1);
  expect(element('sound-caption').textContent).toBe('GRAB · BEHIND');
  game.hud.update(1.2);
  expect(element('sound-caption').textContent).toBe('');
  game.input.justPressed.add('KeyG');
  game.input.wheel.delta=1;
  game.input.mouse.dx=27;
  window.dispatchEvent(new Event('blur'));
  expect(game.input.pressed('KeyG')).toBe(false);
  expect(game.input.mouse.dx).toBe(0);
  expect(game.input.wheel.delta).toBe(0);
});

it('grounds infected while leaving hidden and submerged actors unshadowed',()=>{
  const {game}=setupGame('office');
  const actor=game.zombies.spawn('shambler',0,-4)!;
  const shadow=game['contacts'];
  actor.spawnY=-1;
  shadow.refresh([actor],game.player.camera,true);
  expect(shadow.count).toBe(0);
  actor.spawnY=0;
  shadow.refresh([actor],game.player.camera,true);
  expect(shadow.count).toBe(1);
  actor.parts.root.visible=false;
  shadow.refresh([actor],game.player.camera,true);
  expect(shadow.count).toBe(0);
});

it('toggles aim with a Z tap, ignores repeat, and restores aim after a reload',()=>{
  const {game,tick}=setupGame();
  const key=(repeat=false)=>window.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyZ',repeat}));
  const frames=(n:number)=>{for(let i=0;i<n;i++)tick();};
  game.input.keys.add('ShiftLeft');
  game.input.keys.add('KeyW');
  tick();
  expect(game.player.isSprinting).toBe(true);
  key();
  tick();
  expect(game.player.isSprinting).toBe(false);
  key(true);
  frames(18);
  expect(game.player.aim).toBe(1);
  game.input.mouse.left=true;
  tick();
  game.input.mouse.left=false;
  game.input.justPressed.add('KeyR');
  frames(15);
  expect(game.player.aim).toBe(0);
  frames(85);
  expect(game.player.aim).toBe(1);
  key();
  frames(15);
  expect(game.player.aim).toBe(0);
});

it('drops keyboard aim on pause, blur, sprint or a switch and allows Z for a heavy strike',()=>{
  const {game,tick}=setupGame();
  const tap=()=>{game.input.justPressed.add('KeyZ');tick();};
  tap();
  expect(game.input.aiming).toBe(true);
  game.pause();
  expect(game.input.aiming).toBe(false);
  game.resume();
  tap();
  window.dispatchEvent(new Event('blur'));
  expect(game.input.aiming).toBe(false);
  expect(game.phase).toBe('paused');
  game.resume();
  tap();
  game.input.justPressed.add('ShiftLeft');
  tick();
  expect(game.input.aiming).toBe(false);
  tap();
  game.input.justPressed.add('Digit2');
  for(let i=0;i<30;i++)tick();
  expect(game.input.aiming).toBe(false);
  const stamina=game.player.staminaPoints;
  tap();
  expect(game.player.staminaPoints).toBeCloseTo(stamina-28);
  expect(game.input.aiming).toBe(false);
});

it('connects every Saint Mercy objective, cache and station across the three ascents',()=>{
  const {game}=setupGame('hospital');
  game.nav.computeFlow(128,37);
  for(const p of [...mercyTasks,...mercyCases,...mercy.stations,mercyPad,mercyMed,...mercy.spawns]){
    const reachable=[-1,0,1].some(dx=>[-1,0,1].some(dz=>
      game.nav.dist[game.nav.cellIndex(p.x+dx,p.z+dz)]<IMPASSABLE));
    expect(reachable,JSON.stringify(p)).toBe(true);
  }
  game.input.setEnabled(true);
  game.input.keys.add('KeyW');
  for(let n=0;n<1600&&game.player.z>-42;n++)game.player.update(1/60,game.input,game.collision);
  expect(game.player.z).toBeLessThan(-41);
  expect(game.player.position.y).toBeCloseTo(12);
  for(const [i,t] of mercyTasks.entries()){
    game.wave=t.wave;
    game.player.position.set(t.x,hospitalFloor(t.x,t.z),t.z);
    game['getNearestInteraction']()!.action();
    expect(game.operation!.step,t.label).toBe(i+1);
  }
});

it('starts a Saint Mercy evacuation on the roof and completes a timed hold',()=>{
  const {game,tick}=setupGame('hospital');
  const op=game.operation!;
  game.wave=10;
  op.step=4;
  op.decision=true;
  game.input.justPressed.add('KeyX');
  tick();
  expect(op.target(game.wave)).toMatchObject(mercyPad);
  game.player.position.set(mercyPad.x,12,mercyPad.z);
  game.input.justPressed.add('KeyF');
  tick();
  expect(op.extraction).toBe('assault');
  game['updateWaves'](91);
  expect(game.phase).toBe('gameover');
  expect(op.ending(true)).toBe('retreat');
});

it('keeps both stair routes open and resumes upstairs with the hospital story',()=>{
  const {game}=setupGame('hospital');
  game.input.setEnabled(true);
  game.input.keys.add('KeyW');
  for(const x of [108.5,147.5])for(const z of [24,0,-24]){
    game.player.reset(x,z+1,0);
    for(let n=0;n<270&&game.player.z>z-8.5;n++)game.player.update(1/60,game.input,game.collision);
    expect(game.player.z).toBeLessThan(z-8);
    expect(game.player.position.y).toBeCloseTo(hospitalFloor(x,z-8));
  }
  game.wave=16;
  game.operation!.step=6;
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(game.player.position.y).toBe(12);
  expect(game.operation!.target(16)).toEqual(mercyTasks[6]);
  expect(game.collision.clearSegment(128,1.6,38,0,4,-22)).toBe(false);
  expect(game.collision.clearSegment(128,1.6,24,0,4,-8)).toBe(true);
});

it.each(['hospital','outpost','office'] as const)('updates %s title visuals before starting a run',location=>{
  const {game}=setupGame(location,false);
  expect(game.phase).toBe('menu');
  game['updateVisuals'](1/60);
  game.start();
  game['updateVisuals'](1/60);
});


it('requires a breach from exterior approaches and keeps the campaign connected behind intact boards',async()=>{
  const {sites}=await import('../../src/systems/Approaches');
  const {game}=setupGame();
  const nav=game.nav;
  for(const seed of [3,42,317,1842]){
    game.start('operation',seed);
    game['unlockDoor']('bunker_door',true);
    game['unlockDoor']('annex_door',true);
    game['restorePower']();
    for(const board of game['barricadeBoxes'])nav.markSolid(board.box);
    nav.computeFlow(0,0);
    const reachable=(x:number,z:number)=>nav.dist[nav.cellIndex(x,z)]!==IMPASSABLE;
    expect(sites.filter(p=>reachable(p.x,p.z))).toEqual([]);
    for(let i=0;i<nav.blocked.length;i++){
      const {x,z}=nav.cellCenter(i);
      if(exposedAt(x,z)&&!(x>=18&&x<=40&&z>=20&&z<=27)&&!(x>=-40&&x<=-18&&z>=-34&&z<=-27))nav.blocked[i]=1;
    }
    nav.markDirty();
    nav.computeFlow(0,0);
    for(const p of [...objectives,pad,{x:-29,z:-30},{x:-37,z:28},...game['sites'].cases]){
      expect([-1,0,1].some(dx=>[-1,0,1].some(dz=>reachable(p.x+dx,p.z+dz))),seed+' '+JSON.stringify(p)).toBe(true);
    }
  }
});

it('a shambler tears down a boarded entrance, crosses it, and leaves a rebuildable opening',()=>{
  const {game}=setupGame();
  game.start('operation',317);
  const b=game['barricades'].get('bar_north')!;
  const g=game['builtMap']!.barricadeMeshes.get(b.id)!;
  const rail=g.children[4];
  expect(rail.children[0].visible).toBe(true);
  game['handleBarricadeBreak'](b.id,5,true);
  expect(rail.children[1].visible).toBe(true);
  game['handleBarricadeBreak'](b.id,16,true);
  expect(rail.children[2].visible).toBe(true);
  expect(rail.children[0].visible).toBe(false);
  expect(g.children.filter(c=>c.visible)).toHaveLength(5);
  game.player.position.set(0,0,-26);
  game.nav.computeFlow(0,-26);
  const z=game.zombies.spawn('shambler',0,-33)!;
  z.mind.remember(0,-26,35);
  let damaged=false;
  for(let i=0;i<720&&z.pos.z< -28;i++){
    game.zombies.update(1/60,{playerX:0,playerZ:-26,nav:game.nav,collision:game.collision,
      barricadeBoxes:game['barricadeBoxes'],time:i/60});
    if(b.alive){
      expect(z.pos.z).toBeLessThan(-30);
      if(g.children.filter(c=>c.visible).length<5)damaged=true;
    }
  }
  expect(damaged).toBe(true);
  expect(z.pos.z).toBeGreaterThan(-28.5);
  expect(g.visible).toBe(false);
  expect(b.box.active).toBe(false);
  game.player.position.set(0,0,-30);
  game['repairBarricade'](b.id);
  expect(b.alive).toBe(false);
  if(game['session'].pack)game['session'].pack.items.scrap=1;
  game.player.position.set(0,0,-31.5);
  const interaction=game['getNearestInteraction']()!;
  expect(interaction.prompt).toContain('REBUILD');
  interaction.action();
  expect(b.box.active&&g.visible).toBe(true);
  expect(rail.children[0].visible).toBe(true);
  expect(rail.children[2].visible).toBe(false);
  expect(game.nav.costAt(0,-30)).toBeGreaterThan(1);
  game.restart();
  expect(g.position.y).toBe(0);
  expect(g.children.every(c=>c.visible)).toBe(true);
});

it('moves supplies with the seed and keeps tapes and searched cases across checkpoints',()=>{
  const {game}=setupGame();
  const layout=()=>game['sites'].cases.map(c=>[c.x,c.z]);
  game.start('operation',177);
  const first=layout();
  game.start('operation',178);
  expect(layout()).not.toEqual(first);
  game.start('operation',177);
  expect(layout()).toEqual(first);
  game.wave=12;
  for(const c of game['sites'].cases.filter(c=>c.tape>=0)){
    game.player.position.set(c.x,0,c.z+1.4);
    game.player.camera.position.set(c.x,1.6,c.z+1.4);
    const interaction=game['getNearestInteraction']()!;
    expect(interaction.prompt).toContain('REC');
    interaction.action();
  }
  expect(game.operation!.tapes).toEqual([0,1,2]);
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(layout()).toEqual(first);
  expect(game.operation!.tapes).toEqual([0,1,2]);
  expect(game['sites'].cases.filter(c=>c.tape>=0).every(c=>!c.items.length)).toBe(true);
});

it('sounds the perimeter alarm in exposed yards and resets under cover',()=>{
  const {game,tick}=setupGame();
  game.start('operation',317);
  game['startWave']();
  game.player.position.set(43,0,1);
  const noise=vi.spyOn(game.zombies,'noise');
  game['exposure']=2.999;
  tick();
  expect(noise.mock.calls.some(([,sound])=>sound==='generator')).toBe(true);
  game.player.position.set(0,0,0);
  tick();
  expect(game['exposure']).toBe(0);
});

it('links the hospital lift, ledger, power, shutters and safe exits',()=>{
  const {game,tick}=setupGame('hospital');
  const lock=game.collision.dynamicBox('ward_lock')!;
  game.player.position.set(150,4,7.3);
  tick();
  expect(lock.active).toBe(true);
  game.player.position.set(106,4,7.3);
  tick();
  expect(game.collision.dynamicBox('ward_fire')!.active).toBe(true);
  const lift=()=>game['getNearestInteraction']()!;
  game.player.position.set(123.35,0,25);
  expect(lift().prompt).toContain('NO POWER');
  game['restorePower']();
  expect(lift().prompt).toContain('LEDGER');
  game.operation!.step=2;
  tick();
  expect(lock.active).toBe(false);
  for(const [z,y] of [[1,4],[-23,8],[-33,12],[25,0]]){
    game['region'].liftCooldown=0;
    expect(lift().prompt).toContain('[F]');
    lift().action();
    expect(game.player.position.y).toBe(y);
    expect(game.player.z).toBe(z);
  }
  game.player.position.set(150,4,9.4);
  expect(lift().prompt).toContain('DISPENSARY');
  lift().action();
  expect(game['region'].pharmacy).toBe(true);
  game['grid'].online=false;
  game['syncWard']();
  expect(lock.active).toBe(false);
  game.wave=8;
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(lock.active).toBe(false);
  expect(game['region'].pharmacy).toBe(true);
  game.player.position.z=6;
  game['syncWard']();
  expect(lock.active).toBe(true);
});

it('purges contaminated air, clears fire, and preserves opened routes on reload',()=>{
  const {game}=setupGame('hospital');
  game.wave=12;
  const region=game['region'];
  game.player.position.set(126,8,-16);
  game['updateDread'](14);
  expect(game['session'].pack!.infected).toBe(true);
  game['restorePower']();
  game.player.position.set(114,4,8);
  game['getNearestInteraction']()!.action();
  expect(region.fans).toBe(true);
  game.player.position.set(114,8,-16);
  game['getNearestInteraction']()!.action();
  expect(region.suppressed).toBe(true);
  game['updateDread'](5);
  expect(region.dose).toBe(0);
  game['destruction'].hit('breach_morgue',100);
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(game['region'].fans).toBe(true);
  for(const id of ['ward_fire','breach_morgue']){
    expect(game.collision.dynamicBox(id)!.active).toBe(false);
    expect(game['builtMap']!.panels.get(id)!.visible).toBe(false);
  }
});

it('transfers an extraction to a fresh hospital deployment and freezes the dispatch on resume',()=>{
  const {game}=setupGame();
  const records=new Map<string,string>();
  const storage={getItem:(k:string)=>records.get(k),setItem:(k:string,v:string)=>records.set(k,v)};
  vi.stubGlobal('localStorage',storage);
  game.wave=25;
  game.operation!.step=11;
  game['restorePower']();
  game.player.position.set(35,0,-20);
  const call=game['getNearestInteraction']()!;
  expect(call.prompt).toContain('VALE');
  call.action();
  game['gameOver'](true);
  const hospital=setupGame('hospital',false).game;
  vi.stubGlobal('localStorage',storage);
  hospital.start('operation',3);
  expect(hospital['grid'].online).toBe(true);
  expect(hospital['session'].pack!.items.serum).toBe(1);
  expect(hospital['region'].dispatch.outbreak).toBe(true);
  hospital.wave=16;
  hospital.operation!.step=8;
  hospital.player.position.set(149,8,-12);
  hospital['getNearestInteraction']()!.action();
  expect(hospital['region'].decoded).toBe(true);
  hospital['saveCheckpoint']();
  records.delete('dead-sector.dispatch.mercy');
  expect(hospital.continueCampaign()).toBe(true);
  expect(hospital['region'].dispatch.doctor).toBe(true);
  hospital.wave=20;
  hospital['startWave']();
  expect(hospital.operation!.step).toBe(10);
});

it.each([
  ['story',90,.65,100,20,.75],
  ['normal',60,1,75,12,1],
  ['hard',45,1.35,50,8,1.5],
  ['nightmare',33,1.75,10,5,2],
] as const)('applies %s rules and restores them from a checkpoint',(level,reserve,damage,health,rest,xp)=>{
  const {game,tick}=setupGame('outpost',false);
  game.settingsStoreSet('difficulty',level);
  game.start('operation',1842);
  expect(game.weapons.current!.reserve).toBe(reserve);
  game['handleZombieAttack'](20,1,1);
  expect(game.player.health).toBeCloseTo(100-20*damage);
  game.player.health=10;
  for(let i=0;i<1500;i++)game.player.update(1/60,game.input,game.collision);
  expect(game.player.health).toBe(health);
  game['startWave']();
  game['spawnBudget']=0;
  tick();
  expect(game['waveTimer']).toBe(rest);
  expect(game.career.xp).toBe(Math.floor(25*xp));
  game.settingsStoreSet('difficulty',level==='story'?'hard':'story');
  game.settingsStoreSet('modifiers',['infection']);
  expect(game.continueCampaign()).toBe(true);
  expect(game.difficulty).toBe(level);
  expect(game.activeModifiers).toEqual([]);
  expect(game.weapons.current!.reserve).toBe(reserve);
});

it('requires a continuous noisy pry and saves its one-time reward',()=>{
  const {game,tick}=setupGame();
  game.start('operation',1842);
  game.wave=1;
  const c=game['sites'].cases[0];
  game.player.position.set(c.x,0,c.z+1.3);
  tick();
  game['getNearestInteraction']()!.action();
  const before=game['session'].pack!.items.scrap;
  const noise=vi.spyOn(game.zombies,'noise');
  const hold=(dt:number)=>{
    game.input.keys.add('KeyF');
    game.input.justPressed.add('KeyF');
    game['handleInteraction'](dt);
    game.input.justPressed.clear();
  };
  hold(2);
  expect(noise).toHaveBeenCalledWith(expect.any(Vector3),'generator',game.collision);
  game.input.keys.clear();
  game['handleInteraction'](.1);
  hold(1);
  expect(c.pried).toBe(false);
  game['handleInteraction'](1.6);
  expect(c.pried).toBe(true);
  expect(game.continueCampaign()).toBe(true);
  expect(game['sites'].cases[0].pried).toBe(true);
  expect(game['session'].pack!.items.scrap).toBe(before+1);
});

it('raises repeated supply prices, preserves them on continue and resets on next wave',()=>{
  const {game}=setupGame();
  game.wave=2;
  game.points=5000;
  const station=game['stations'].find(s=>s.type==='ammo')!;
  game['useStation'](station,true);
  expect(game.points).toBe(4500);
  expect(game.continueCampaign()).toBe(true);
  expect(game['ammoPrice']).toBe(650);
  game['useStation'](station,true);
  expect(game.points).toBe(3850);
  game['useStation'](station,true);
  expect(game.points).toBe(3850);
  game['startWave']();
  expect(game['ammoPrice']).toBe(500);
});

it('builds with salvage, pulses a lure, services it and dismantles without profit',()=>{
  const {game,element}=setupGame();
  game.points=1000;
  const pack=game['session'].pack!;
  pack.items.scrap=2;
  const choose=(i:number)=>element('upgrade-list').children[i].click();
  game['buildDefense']();
  choose(4);
  choose(3);
  expect(game.points).toBe(875);
  expect(pack.items.scrap).toBe(1);
  const units=game['defenses'];
  const pulse=vi.fn();
  units.update(.1,game.zombies,game.collision,game['particles'],vi.fn(),true,pulse);
  expect(pulse).toHaveBeenCalledOnce();
  expect(units.snapshot()[0].uses).toBe(5);
  game['buildDefense']();
  choose(0);
  expect(pack.items.scrap).toBe(0);
  expect(units.snapshot()[0].uses).toBe(6);
  game['buildDefense']();
  choose(0);
  expect(units.children).toHaveLength(0);
  expect(game.points).toBe(937);
});

it('jams sentries and releases them with their ammunition intact',()=>{
  const {game}=setupGame();
  const defenses=game['defenses'];
  defenses.deploy(2,new Vector3(0,0,-1.8),0);
  const zombie=game.zombies.spawn('shambler',0,-3)!;
  const hp=zombie.hp;
  const step=(jammed:boolean)=>defenses.update(.2,game.zombies,game.collision,game['particles'],vi.fn(),jammed);
  step(true);
  expect(zombie.hp).toBe(hp);
  expect(defenses.snapshot()[0].uses).toBe(60);
  step(false);
  expect(zombie.hp).toBeLessThan(hp);
  expect(defenses.snapshot()[0].uses).toBe(59);
});

it('limits each station per chapter and rations heavy rounds independently',()=>{
  const {game}=setupGame();
  game.wave=1;
  game.points=10000;
  const station=game['stations'].find(s=>s.type==='ammo')!;
  const pistol=game.weapons.current!;
  pistol.reserve=0;
  game.weapons.addWeapon('lmg');
  const gun=game.weapons.current!;
  gun.reserve=0;
  game['useStation'](station,true);
  expect(gun.reserve).toBe(70);
  expect(pistol.reserve).toBe(0);
  gun.reserve=0;
  game['useStation'](station,true);
  gun.reserve=0;
  const points=game.points;
  game['useStation'](station,true);
  expect(game.points).toBe(points);
  expect(gun.reserve).toBe(0);
  expect(game['stock']('other')).toBe(2);
  game.wave=4;
  game['startWave']();
  expect(game['stock'](station.id)).toBe(2);
  game.wave=12;
  game['startWave']();
  expect(game['stock'](station.id)).toBe(1);
});

it('repeats the UTC challenge layout and selects a reachable emergency objective',()=>{
  const {game}=setupGame('outpost',false);
  game.career.kit=2;
  const run=()=>{
    game.startDaily(new Date('2026-12-27T00:00Z'));
    expect(game.weapons.current!.def.id).toBe('m9');
    expect(game.activeModifiers).toContain('one-life');
    expect(game.difficulty).toBe('hard');
    game.wave=2;
    game['startWave']();
    const point=game['cachePoint'];
    expect(point).toBeDefined();
    expect(game['nav'].dist[game['nav'].cellIndex(point.x,point.z)]).toBeLessThan(IMPASSABLE);
    return game['sites'].cases.map(c=>[c.x,c.z,c===point]);
  };
  const first=run();
  expect(run()).toEqual(first);
});

for(const map of ['outpost','hospital'] as const)it('breaks and resets a ceiling light in '+map,()=>{
  const {game}=setupGame(map);
  const scene=game['builtMap']!;
  const light=map==='outpost'?scene.flickerLights[0].light:scene.expansion.lamps[0];
  game['destruction'].hit('fixture:0',10);
  game['updateVisuals'](1/60);
  expect(light.intensity).toBe(0);
  game.start();
  game['updateVisuals'](1/60);
  expect(light.intensity).toBeGreaterThan(0);
});

it('charges for reinforcement, saves it and loses the steel on a breach',()=>{
  const {game}=setupGame();
  game.wave=2;
  const b=game['barricades'].get('bar_north')!;
  game['session'].pack!.items.scrap=3;
  game['repairBarricade'](b.id,true);
  expect(game['session'].pack!.items.scrap).toBe(0);
  expect(game.report.constructed).toBe(1);
  expect(b.hp).toBe(2*b.def.maxHp);
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(b.maxHp).toBe(2*b.def.maxHp);
  game['handleBarricadeBreak'](b.id,b.hp,true);
  expect(b.maxHp).toBe(b.def.maxHp);
  expect(game.report.lost).toBe(1);
});

it('keeps battery light and alarm running during an outage and resumes shock on power',()=>{
  const {game}=setupGame();
  const defenses=game['defenses'],alarm=vi.fn();
  defenses.deploy(6,new Vector3(0,0,-1.8),0);
  defenses.deploy(5,new Vector3(2,0,-1.8),0);
  defenses.deploy(4,new Vector3(-2,0,-1.8),0);
  const target=game.zombies.spawn('shambler',0,-2.3)!;
  const step=(power:boolean)=>defenses.update(.1,game.zombies,game.collision,game['particles'],vi.fn(),false,undefined,true,power,alarm);
  step(false);
  expect(alarm).toHaveBeenCalledOnce();
  expect(defenses.snapshot().map(u=>u.uses)).toEqual([30,89,7]);
  step(true);
  expect(target.speedMod).toBe(.12);
  expect(defenses.snapshot()[0].uses).toBe(29);
});

it('resolves a knife thrust once at extension and cancels an interrupted stroke',()=>{
  const {game,tick,element}=setupGame();
  const guns=game.weapons;
  guns.switchTo(1);
  for(let i=0;i<25;i++)tick();
  expect(element('hud-ammo').hidden).toBe(true);
  const strike=vi.spyOn(guns as unknown as {meleeContact:()=>void},'meleeContact');
  const rig=guns['rigs'].get('knife')!;
  const idle=rig.group.position.z;
  game.input.justPressed.add('KeyZ');
  tick();
  game.input.endFrame();
  for(let i=0;i<14;i++)tick();
  expect(strike).not.toHaveBeenCalled();
  for(let i=0;i<7;i++)tick();
  expect(strike).toHaveBeenCalledOnce();
  expect(rig.group.position.z).toBeLessThan(idle-.16);
  for(let i=0;i<40;i++)tick();
  expect(rig.group.position.z).toBeCloseTo(idle,2);
  game.input.mouse.left=true;
  tick();
  game.input.mouse.left=false;
  guns.switchTo(0);
  for(let i=0;i<30;i++)tick();
  expect(strike).toHaveBeenCalledOnce();
  expect(element('hud-ammo').hidden).toBe(false);
});

it('spends a queued shambler on a rising body and excludes headshot victims',()=>{
  const {game}=setupGame();
  const p=game.player.camera.position;
  p.set(0,1.62,0);
  game.nav.computeFlow(0,0);
  const h=game['haunting'],session=game['session'];
  session.wave=7;
  session.queue=['shambler'];
  session.sleepers=0;
  game['spawnBudget']=1;
  h.allowed=h.canRise=true;
  const body=game.zombies.spawn('shambler',-7,0)!;
  game.zombies.damage(body.id,500,false,0,0);
  body.deathTime=1.4;
  body.parts.root.rotation.x=-Math.PI/2;
  body.killByHeadshot=true;
  expect(game.zombies.reanimate(p,game.nav,game.collision,1,1)).toBe(false);
  body.killByHeadshot=false;
  expect(game['spawnNextZombie']()).toBe(true);
  expect(body.state).toBe('rising');
  expect(h.canRise).toBe(false);
  expect(game.zombies.activeCount).toBe(1);
  expect(session.queue.length+game['spawnBudget']).toBe(0);
});

it.each(['outpost','hospital'] as const)('places a watcher at an actual %s window',location=>{
  const {game}=setupGame(location);
  game.start('operation',317);
  const cam=game.player.camera,h=game['haunting'];
  if(location==='hospital')cam.position.set(136,1.62,39.6);
  else cam.position.set(-6.25,1.62,-17);
  cam.rotation.set(0,location==='hospital'?0:Math.PI,0);
  h.begin(321,4);
  h['next']=2;h['timer']=0;
  const tick=()=>h.update(.1,cam,game.collision,game['barricadeBoxes'],true,()=>undefined,vi.fn());
  tick();
  expect(h['watcher']?.visible).toBe(true);
  for(let i=0;i<10;i++)tick();
  expect(h['watcher']?.visible).toBe(false);
});

it('keeps all six Mercy departments and rolled supplies accessible without breaching any boards',async()=>{
  const {game}=setupGame('hospital');
  const {wings,mercyArea,mercyLayout}=await import('../../src/world/MercyData');
  const {randomStream}=await import('../../src/core/SeededRandom');
  const {nav}=game;
  for(const b of game['barricadeBoxes'])nav.markSolid(b.box);
  nav.markDirty();nav.computeFlow(128,37);
  const accessible=({x,z}:{x:number;z:number})=>nav.dist[nav.cellIndex(x,z)]<IMPASSABLE;
  for(const w of wings){
    expect(mercyArea(w.z,w.x)).toContain(w.name);
    expect(accessible(mercy.spawns.find(p=>p.x===w.x&&Math.abs(p.z-w.z)<8)!),w.name).toBe(true);
    const x=w.phone.x+w.side;
    expect(accessible({x,z:w.phone.z}),w.name).toBe(true);
    game.player.position.set(x,w.level*4,w.phone.z);
    const phone=game['getNearestInteraction']()!;
    expect(phone.prompt).toContain('EXT 317');
    phone.action();
    expect(game.operation!.message).toBe(w.message);
  }
  const layout=(seed:number)=>mercyLayout(randomStream(seed));
  expect(layout(1)).toEqual(layout(1));
  expect(layout(1)).not.toEqual(layout(2));
  for(let i=1;i<=64;i++){
    const cases=layout(i);
    for(const id of [0,5,7])expect(cases[id]).toEqual(mercyCases[id]);
    for(const c of cases)expect(accessible(c),JSON.stringify(c)).toBe(true);
  }
});

it('blocks and reopens Mercy shortcuts at their actual elevation and restores them on retry',()=>{
  const {game}=setupGame('hospital');
  for(const b of game['barricadeBoxes']){
    const {x,z}=b.def,y=hospitalFloor(x,z);
    const mesh=game['builtMap']!.barricadeMeshes.get(b.id)!;
    const pass=()=>game.collision.clearSegment(x-1,y+.7,z,2,0,0);
    expect(mesh.position.y).toBe(y);
    expect(pass()).toBe(false);
    game['handleBarricadeBreak'](b.id,200,true);
    expect(mesh.visible).toBe(false);
    expect(pass()).toBe(true);
  }
  game.restart();
  for(const b of game['barricadeBoxes'])expect(b.box.active&&b.hp===b.def.maxHp).toBe(true);
});

it('routes a shambler through the upper mortuary boards and saves the breach and loot layout',()=>{
  const {game}=setupGame('hospital');
  game.start('operation',317);
  const b=game['barricadeBoxes'].find(b=>b.def.label.startsWith('MORTUARY'))!;
  const {x,z}=b.def;
  const p=game.player.position.set(x+2,8,z);
  game.nav.computeFlow(p.x,p.z);
  const enemy=game.zombies.spawn('shambler',x-2,z)!;
  enemy.mind.remember(p.x,p.z,35);
  for(let i=0;i<900&&enemy.pos.x<x+.6;i++){
    game.zombies.update(1/60,{playerX:p.x,playerY:8,playerZ:p.z,nav:game.nav,collision:game.collision,
      barricadeBoxes:game['barricadeBoxes'],time:i/60});
  }
  expect(b.alive).toBe(false);
  expect(enemy.pos.x).toBeGreaterThan(x+.5);
  const supplies=()=>game['sites'].cases.map(c=>[c.x,c.z]);
  const before=supplies();
  game.wave=16;
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(b.box.active).toBe(false);
  expect(supplies()).toEqual(before);
});

it('credits the weapon that landed the hit and fits a persistent tune through J',()=>{
  const {game,tick,element}=setupGame();
  const armory=game.weapons.armory;
  for(let i=0;i<8;i++){
    const z=game.zombies.spawn('shambler',0,-5)!;
    game['handleHit'](z.id,1000,false,z.pos.clone(),false,{weapon:'m9',low:false,dir:new Vector3(0,0,-1)});
  }
  expect(armory.kills('m9')).toBe(8);
  game.input.justPressed.add('KeyJ');tick();
  const list=element('upgrade-list');
  list.children[0].click();
  list.children[1].click();
  expect(armory.tune('m9')).toBe(1);
  expect(game.phase).toBe('playing');
  game['startWave']();
  game.input.justPressed.add('KeyJ');tick();
  list.children[0].click();
  list.children[0].click();
  expect(armory.tune('m9')).toBe(1);
  element('upgrade-back').click();element('upgrade-back').click();
  game.startDaily();
  expect(armory.tune('m9')).toBe(0);
  expect(game.dossier).toBeUndefined();
  expect(game['sites'].cases.some(c=>c.seal.visible)).toBe(false);
  game.start('operation',19);
  expect(armory.tune('m9')).toBe(1);
});

it.each(['outpost','hospital'] as const)('recovers %s evidence with a full pack and transmits once after a reload',site=>{
  const {game,element,tick}=setupGame(site);
  game.start('operation',1842);
  game.wave=6;
  game.operation!.step=3;
  const pack=game['session'].pack!;
  pack.items.scrap+=pack.capacity-pack.used;
  const dossier=game.dossier!;
  game.input.justPressed.add('KeyK');tick();
  expect(element('upgrade-list').children).toHaveLength(9);
  element('upgrade-list').children[6].click();
  expect(element('upgrade-title').textContent).toBe('Lost transmissions');
  element('upgrade-back').click();
  element('upgrade-back').click();
  game['cache']=dossier.route[0].slot;
  for(const {slot,record} of dossier.route){
    const c=game['sites'].cases[slot];
    expect(c.seal.visible).toBe(true);
    game.player.position.set(c.x,hospitalFloor(c.x,c.z),c.z);
    game.player.camera.position.copy(game.player.position).y+=1.6;
    const pickup=game['getNearestInteraction']()!;
    expect(pickup.prompt).toContain('FILE');
    pickup.action();
    expect(game.weapons.armory.knows(record)).toBe(true);
    expect(c.seal.visible).toBe(false);
  }
  expect(pack.used).toBe(pack.capacity);
  expect(game.continueCampaign()).toBe(true);
  const op=game.operation!,hub=op.tasks[0];
  expect(op.evidence.length).toBe(3);
  expect(op.tapes.length).toBe(0);
  expect(game['sites'].cases.some(c=>c.seal.visible)).toBe(false);
  game.player.position.set(hub.x,0,hub.z);
  game['grid'].start(6);
  const send=game['getNearestInteraction']()!;
  expect(send.prompt).toContain('BROADCAST');
  const previous=op.bonus;
  send.action();send.action();
  expect(op.bonus).toBe(previous+200);
  expect(game.weapons.fit('finish',site==='hospital'?5:4)).toBe(true);
  expect(game.continueCampaign()).toBe(true);
  expect(game.operation!.sent).toBe(true);
});

it('keeps factory damage and capacity while changing ADS timing, hip spread and reload time',()=>{
  const {game,tick}=setupGame();
  const w=game.weapons,gun=w.current!;
  for(let i=0;i<50;i++)w.armory.credit('m9');
  const original=w.snapshot()!;
  game.input.mouse.right=true;
  tick();
  const first=w['aimProgress'];
  w.fit('tune',1);
  tick();
  expect(w['aimProgress']-first).toBeCloseTo(first/.8);
  w.fit('tune',2);
  const next=w['aimProgress'];tick();
  expect(w['aimProgress']-next).toBeCloseTo(first/1.18);
  game.input.mouse.right=false;
  for(let i=0;i<20;i++)tick();
  const spread=w['getSpread'](gun);
  w.fit('tune',3);
  expect(w['getSpread'](gun)).toBeCloseTo(spread*1.2);
  gun.mag=0;
  w['startReload']();
  expect(w['reloadDuration']).toBeCloseTo(gun.def.reloadTime*.85);
  expect(w.snapshot()!.magMax).toBe(original.magMax);
  expect(w.damageMult).toBe(1);
});

it('reveals channel 317 only after linking the two campaign dossiers',()=>{
  const {game,element,tick}=setupGame();
  const a=game.weapons.armory;
  a.remember(12);
  game.input.justPressed.add('KeyK');tick();
  const cards=element('upgrade-list');
  cards.children[5].click();
  expect(cards.children.length).toBe(6);
  element('upgrade-back').click();
  a.remember(13);
  cards.children[5].click();
  expect(cards.children[6].children[1].textContent).toBe('Return address');
});

it('pauses on a hidden tab and clears damage and stale credits on a fresh run',()=>{
  const {game,element}=setupGame();
  Object.assign(document,{hidden:true});
  document.dispatchEvent(new Event('visibilitychange'));
  Object.assign(document,{hidden:false});
  document.dispatchEvent(new Event('visibilitychange'));
  expect(game.phase).toBe('paused');
  game.resume();
  const hud=game['hud'];
  hud.showDamageDirection(90);
  hud.showKillfeed('OLD','#fff');
  hud.setPoints(2000);
  hud.damageFlash();
  expect(element('damage-directions').children).toHaveLength(1);
  game.restart();
  expect(element('damage-directions').children).toHaveLength(0);
  expect(element('hud-killfeed').children.some(el=>el.textContent==='OLD')).toBe(false);
  expect(element('hud-points-num').textContent).toBe(String(game.points));
  expect(element('damage-vignette').classList.remove).toHaveBeenCalledWith('active');
});

it('keeps daily diagnostics readable without debug rewards',()=>{
  const {game,tick}=setupGame();
  game.startDaily();
  const before=game.points;
  game.input.justPressed.add('F3');
  game.input.justPressed.add('F5');
  tick();
  expect(game['debugEnabled']).toBe(true);
  expect(game.points).toBe(before);
});

it.each(['outpost','hospital'] as const)('tracks seeded %s relay sites, saves the cut and prevents double rewards',site=>{
  const {game}=setupGame(site);
  game.start('operation',1842);
  game.wave=4;
  const c=game['sites'].cases.find(c=>c.tape===0)!;
  game.player.position.set(c.x,hospitalFloor(c.x,c.z),c.z+.8);
  game.player.camera.position.copy(game.player.position).y+=1.6;
  const signal=game.resonance;
  game['updateSignal'](13,false,false);
  expect(signal.level).toBeGreaterThanOrEqual(40);
  expect(signal.glyphs.children[0].visible).toBe(true);
  const request=game['getNearestInteraction']()!;
  expect(request.prompt).toContain('DECODE');
  const bonus=game.operation!.bonus;
  request.action();request.action();
  expect(game.operation!.bonus).toBe(bonus+50);
  expect(signal.count).toBe(1);
  const checkpoint=signal.snapshot();
  expect(game.continueCampaign()).toBe(true);
  expect(signal.snapshot()).toEqual(checkpoint);
  expect(game['getNearestInteraction']()?.prompt).not.toContain('DECODE');
  game.startDaily();
  expect(signal.level).toBe(0);
  expect(game.echoes.entries).toHaveLength(0);
});

it('recovers only the ammunition left on a dead survivor, once, across fresh runs',()=>{
  const {game}=setupGame();
  game.start('operation',123);
  const w=game.weapons.current!;
  w.mag=2;w.reserve=1;
  game.wave=4;
  game['gameOver']();
  game.start('operation',123);
  expect(game.echoes.entries).toHaveLength(1);
  const gun=game.weapons.current!;
  gun.reserve=0;
  const mag=gun.mag;
  const pickup=game['getNearestInteraction']()!;
  expect(pickup.prompt).toContain('RECOVER W4');
  pickup.action();pickup.action();
  expect(gun.reserve).toBe(3);
  expect(gun.mag).toBe(mag);
  game.restart();
  expect(game.echoes.entries[0].claimed).toBe(true);
  game.start('endless',123);
  expect(game.echoes.entries).toHaveLength(0);
});

it('spends one queued ordinary spawn when the lost survivor rises, unlocking the pack on death',()=>{
  const {game}=setupGame();
  game.start('operation',1842);
  game.wave=2;
  const p=game.player;
  const x=p.x,z=p.z;
  game['gameOver']();
  game.start('operation',1842);
  game.wave=2;
  const session=game['session'];
  session.queue=['shambler'];
  game['spawnBudget']=1;
  p.position.set(x,0,z-5);
  for(let n=0;n<100;n++){
    game.resonance.draw.restore(n);
    if(game.resonance.draw()<.38){game.resonance.draw.restore(n);break;}
  }
  expect(game['spawnNextZombie']()).toBe(true);
  const echo=game.echoes.rising!;
  expect(echo).toBeDefined();
  expect(session.queue).toHaveLength(0);
  expect(game['spawnBudget']).toBe(0);
  expect(game.zombies.actors.find(z=>z.id===echo.id)?.state).toBe('rising');
  const camera=game.player.camera;
  camera.position.set(x,1.5,z-5);
  camera.lookAt(x,.7,z);
  const batch=game['horde'];
  batch.prepare(game.zombies.actors,camera,game.echoes.bodies);
  expect(batch.children.length).toBeGreaterThan(0);
  batch.restore();
  game.zombies.damage(echo.id,9999,true,0,0);
  expect(game.echoes.rising).toBeUndefined();
  expect(game.echoes.entries[0].turned).toBe(true);
});

it('unlocks the outside freight latch only at high signal and spends no credits',()=>{
  const {game}=setupGame();
  game.player.position.set(-31.5,0,13);
  game.resonance.level=59;
  game['getNearestInteraction']()!.action();
  expect(game.collision.dynamicBox('freight')?.active).toBe(true);
  game.resonance.level=60;
  const before=game.points;
  game['getNearestInteraction']()!.action();
  expect(game.collision.dynamicBox('freight')?.active).toBe(false);
  expect(game.points).toBe(before);
});

it('keeps power and security checks on the high-signal reverse freight lift',()=>{
  const {game}=setupGame('hospital');
  game.player.position.set(123.35,0,25);
  game.player.isCrouching=true;
  game.resonance.level=65;
  expect(game['getNearestInteraction']()?.prompt).toContain('NO POWER');
  game['grid'].online=true;
  expect(game['getNearestInteraction']()?.prompt).toContain('SECURITY LEDGER');
  game.operation!.step=2;
  const lift=game['getNearestInteraction']()!;
  expect(lift.prompt).toContain('REVERSE LIFT · ROOF');
  lift.action();
  expect(game.player.position.y).toBe(12);
});

it('restores a different gun with only its leftover rounds and no upgrades',()=>{
  const {game}=setupGame();
  const w=game.weapons;
  expect(w.recoverEcho('m4',3)).toBe(true);
  const rifle=w.ownedWeapons.find(g=>g.def.id==='m4')!;
  expect([rifle.mag,rifle.reserve,rifle.tier]).toEqual([3,0,0]);
  expect(w.recoverEcho('m4',0)).toBe(false);
  expect(w.recoverEcho('constructor',10)).toBe(false);
});

it('shows partially intact reinforcements on a fresh campaign and ignores them in Daily',()=>{
  const {game}=setupGame();
  const b=game['barricadeBoxes'][0];
  b.hp=b.maxHp=b.def.maxHp*2;
  game['gameOver']();
  game.restart();
  expect(b.hp).toBe(Math.ceil(b.def.maxHp*1.3));
  game.startDaily();
  expect(b.hp).toBe(b.def.maxHp);
  expect(game.echoes.entries).toHaveLength(0);
});

it('advances the anomaly clock through the encounter and its cooldown',()=>{
  const {game}=setupGame('outpost',false);
  game.start('operation',1842);
  game.wave=1;
  game['updateAnomalies'](10);
  expect(game['anomalyFx'].active).toBeTruthy();
  game['updateAnomalies'](32);
  expect(game['anomalyFx'].active).toBeFalsy();
  expect(game['anomalies'].current).toBeFalsy();
  game['updateAnomalies'](30);
  const state=game['anomalies'].snapshot();
  expect(state.elapsed).toBe(72);
  expect(state.cd).toBe(80);
});

it('maps receiver controls in live play and stops battery drain when lowered',()=>{
  const {game,tick}=setupGame();
  const radio=game['portableRadio'];
  const press=(key:string)=>{game.input.justPressed.add(key);tick();game.input.justPressed.clear();};
  press('KeyL');
  expect(game.weapons.radioRaised).toBe(true);
  const first=radio.tuned;
  press('BracketLeft');
  expect(radio.presets).toContain(first);
  press('Period');
  expect(radio.tuned).not.toBe(first);
  press('BracketRight');
  expect(radio.tuned).toBe(first);
  press('KeyV');
  expect(radio.speaker).toBe(true);
  press('KeyL');
  const charge=radio.battery;
  tick();
  expect(radio.battery).toBe(charge);
});

it.each(['outpost','hospital','office'] as const)('resets %s furniture, links cameras and protects shutter occupants',site=>{
  const {game}=setupGame(site);
  const props=game['physicalProps'];
  const bottle=props.all.find(p=>p.def.carryable)!;
  props.pickUp(bottle,game.player.camera);
  game['rollLayout']();
  expect(props.carried).toBeNull();
  expect(bottle.mesh.parent).toBeNull();
  const camera=game['terminalDefs'].find(d=>d.kind==='camera')!;
  game['activateTerminal'](camera);
  expect(game['monitors']['feedIndex']).toBe(1);
  const gate=game['terminalDefs'].find(d=>d.kind==='shutter')!;
  game.player.position.set(gate.x,hospitalFloor(gate.x,gate.z),gate.z);
  game['activateTerminal'](gate);
  expect(game['shutterBoxes'].get(gate.id)?.active).toBe(false);
});

it.each(['outpost','hospital','office'] as const)('keeps %s furniture and terminals outside solid geometry',site=>{
  const {game}=setupGame(site);
  const w=game['collision'];
  for(const p of game['physicalProps'].all){
    expect(w.raycast({x:p.x,y:p.y+.25,z:p.z},{x:1,y:0,z:0},.04,p.id).normal,p.id).toBeNull();
  }
  for(const p of game['terminalDefs']){
    expect(w.raycast({x:p.x,y:hospitalFloor(p.x,p.z)+1.2,z:p.z},{x:1,y:0,z:0},.04).normal,p.id).toBeNull();
  }
});

it.each(['outpost','hospital','office'] as const)('can stage and retire every %s encounter with either motion setting',site=>{
  const {game}=setupGame(site);
  const fx=game['anomalyFx'], host=game['anomalyHost']();
  for(const def of ANOMALIES.filter(a=>a.location===site)){
    for(const reduced of [false,true]){
      host.reducedMotion=host.reducedFlashes=()=>reduced;
      fx.start(def,host);
      for(let i=0;i<240&&fx.active;i++)fx.update(.25,host);
      expect(fx.active,def.id).toBeUndefined();
    }
  }
});

it('keeps the physical layout stable across repeated deployments',()=>{
  const {game}=setupGame('outpost',false);
  for(let seed=1;seed<=24;seed++){
    game.start('operation',seed);
    const props=game['physicalProps'].all;
    const collision=game['collision'];
    expect(collision['dynamics'].filter(b=>b.id.startsWith('prop:')).length).toBe(props.length);
    for(const p of props)
      expect(collision.raycast({x:p.x,y:p.y+.25,z:p.z},{x:1,y:0,z:0},.04,p.id).normal,seed+' '+p.id).toBeNull();
  }
});

it('resumes radio, breaker, lock and furniture state from the same checkpoint',()=>{
  const {game}=setupGame('outpost',false);
  game.start('operation',1842);
  game.wave=3;
  const radio=game['portableRadio'];
  radio.battery=37;radio.tuned=121.1;radio.speaker=true;
  const breaker=game['terminalDefs'].find(d=>d.kind==='breaker')!;
  game['activateTerminal'](breaker);
  game['doorHardware'].set('annex_door',14);
  const prop=game['physicalProps'].all[0];
  game['physicalProps'].damage(prop.id,8);
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(radio).toMatchObject({battery:37,tuned:121.1,speaker:true,raised:false});
  expect(game['terminals'].state(breaker.id).on).toBe(false);
  expect(game['doorHardware'].get('annex_door')).toBe(14);
  expect(game['physicalProps'].all[0].hp).toBe(prop.hp);
});

it('switches actual Orbit ceiling instances and restores them on reset',()=>{
  const {game}=setupGame('office');
  const breaker=game['terminalDefs'].find(d=>d.kind==='breaker')!;
  const circuit=game['officeFX']!['circuits'].get(breaker.id)!;
  const {batch,index}=circuit[0];
  const before=batch.instanceColor!.getX(index);
  game['activateTerminal'](breaker);
  expect(batch.instanceColor!.getX(index)).toBeLessThan(before);
  game.start('endless',1842);
  expect(batch.instanceColor!.getX(index)).toBe(before);
});

it.each(['outpost','hospital','office'] as const)('provides a clear approach and matching interaction for every %s control',site=>{
  const {game}=setupGame(site,false);
  for(const seed of site==='outpost'?[3,42,317,1842,7529,9,6,46,18,234]:[1842]){
    game.start(site==='office'?'endless':'operation',seed);
    const world=game['collision'];
    for(const def of game['terminalDefs']){
      const yaw=def.yaw??0, dx=Math.sin(yaw),dz=Math.cos(yaw);
      const x=def.x+dx*1.25,z=def.z+dz*1.25,y=hospitalFloor(x,z);
      const standing=world.resolve(x,y,z,.32,1.7,x,z);
      expect(standing,def.id).toEqual({x,z});
      game.player.position.set(x,y,z);
      game.player.yaw=yaw;
      const label=def.kind==='camera'?'SWITCH SECURITY FEED':def.kind==='intercom'?'USE INTERCOM':def.label;
      const action=game['getNearestInteraction']();
      expect(action?.prompt,def.id).toContain(label);
      if(def.kind==='shutter'){
        action!.action();
        expect(game['getNearestInteraction']()?.prompt,def.id).toContain('CLOSED');
        continue;
      }
      const mount=world.raycast({x:def.x,y:y+1.25,z:def.z},{x:-dx,y:0,z:-dz},.35);
      expect(mount.normal,def.id).toBeTruthy();
      game.player.yaw+=Math.PI;
      expect(game['getNearestInteraction']()?.prompt?.includes(label),def.id).not.toBe(true);
      if(def.kind==='camera'){
        expect(game['terminalMeshes'].has(def.id)).toBe(false);
        game['monitors'].selectFeed(1);
        action!.action();
        expect(game['monitors']['feedIndex']).toBe(site==='office'?0:2);
      }
    }
  }
});

it.each(['outpost','hospital','office'] as const)('fits the entire %s furniture footprint around other solids',site=>{
  const {game}=setupGame(site);
  const w=game['collision'];
  const solids=[...w['statics'],...w['dynamics'].filter(a=>a.active)];
  for(const p of game['physicalProps'].all){
    const b=p.box;
    const overlap=solids.find(a=>a!==b&&b.minX<a.maxX-.005&&b.maxX>a.minX+.005&&
      b.minZ<a.maxZ-.005&&b.maxZ>a.minZ+.005&&b.maxY>a.minY+.005&&b.minY<a.maxY-.005);
    expect(overlap,p.kind+' '+p.x+','+p.z).toBeUndefined();
  }
});

it.each(['outpost','hospital'] as const)('reconstructs a lost deployment at %s and keeps the main objective intact',site=>{
  const {game}=setupGame(site,false);
  game.start('operation',1842);
  game.wave=21;
  game.operation!.step=11;
  const gun=game.weapons.current!;
  gun.attachment='loader';gun.tier=1;gun.mag=2;gun.reserve=0;
  game.operation!.extraction='approach';
  game['gameOver']();
  game.start('operation',1842);
  const scene=game['traces'];
  expect(scene.gun.visible).toBe(true);
  expect(scene.research.visible).toBe(true);
  expect(scene['hull'].visible).toBe(true);
  const bank=game['monitors'];
  expect(bank.selectFeed(bank['feeds'].length).label).toContain('ARCHIVE');
  expect(bank.nextFeed().index).toBe(0);
  const start=game.operation!.bonus;
  game.weapons.current!.reserve=0;
  for(let i=0;i<2;i++){
    const item=game['getNearestInteraction']()!;
    expect(item.prompt).toContain('RECOVER');
    item.action();item.action();
  }
  expect(game.weapons.current!.attachment).toBe('loader');
  expect(game.weapons.current!.reserve).toBe(2);
  expect(game.operation!.bonus).toBe(start+75);
  expect(game.operation!.step).toBe(0);
  game.wave=1;
  game['saveCheckpoint']();
  expect(game.continueCampaign()).toBe(true);
  expect(scene.research.visible||scene.gun.visible).toBe(false);
  game.startDaily();
  expect(scene.visible).toBe(false);
  game.start('operation',1842);
  expect(scene.visible).toBe(true);
  game['gameOver'](true);
  game.restart();
  expect(game.echoes.entries).toHaveLength(0);
  expect(scene.visible).toBe(false);
});

it('redirects at most three idle shamblers without taking a spawn or a live target',()=>{
  const {game}=setupGame();
  const actors=Array.from({length:5},(_,i)=>game.zombies.spawn('shambler',i,-3)!);
  for(const z of actors)z.state='wander';
  actors[0].mind.remember(22,8,5);
  expect(game.zombies.investigateHold(5,6,3,12)).toBe(3);
  expect(actors[0].mind.x).toBe(22);
  expect(actors.filter(z=>z.mind.memory===12)).toHaveLength(3);
  expect(game.zombies.activeCount).toBe(5);
});

it('preserves ordinary damaged wood for one deployment without granting reinforcement',()=>{
  const {game}=setupGame('outpost',false);
  game.start('operation',302);
  const b=game['barricadeBoxes'][0];
  b.hp=1;
  game['session'].pack!.items.scrap=1;
  game['repairBarricade'](b.id);
  game['gameOver']();
  game.restart();
  expect(b.maxHp).toBe(b.def.maxHp);
  expect(b.hp).toBeLessThan(b.maxHp);
  game['gameOver']();
  game.restart();
  expect(b.hp).toBe(b.maxHp);
});

it.each(['outpost','office','hospital'] as const)('rolls reachable, persistent ammunition crates in %s',location=>{
  const {game}=setupGame(location,false);
  const layouts=new Set<string>();
  const roll=(seed:number)=>{
    game.start(location==='office'?'endless':'operation',seed);
    const crates=game['stations'].filter(st=>st.type==='ammo');
    expect(crates.length).toBe(game['map'].stations.filter(st=>st.type==='ammo').length);
    for(const st of crates){
      const group=game['builtMap']!.stationGroups.get(st.id)!;
      expect(group.name).toBe('ammo-crate');
      expect(group.position.toArray()).toEqual([st.x,hospitalFloor(st.x,st.z),st.z]);
      expect(game.nav.blocked[game.nav.cellIndex(st.x,st.z)]).toBe(1);
      const x=st.x+1.5*Math.sin(st.rot),z=st.z+1.5*Math.cos(st.rot);
      expect(game.nav.dist[game.nav.cellIndex(x,z)],st.id).toBeLessThan(IMPASSABLE);
      game.player.position.set(x,group.position.y,z);
      game.player.camera.position.set(x,group.position.y+1.6,z);
      expect(game['getNearestInteraction']()?.prompt,st.id).toMatch(/AMMO|RESERVE FULL|EQUIP FIREARM/);
    }
    return JSON.stringify(crates.map(({x,z,rot})=>[x,z,rot]));
  };
  const initial=roll(174);
  for(let seed=1;seed<=12;seed++)layouts.add(roll(seed));
  expect(layouts.size).toBeGreaterThan(1);
  expect(roll(174)).toEqual(initial);
});

it.each(['outpost','office','hospital'] as const)('hangs the right guns on usable seeded racks in %s',location=>{
  const {game}=setupGame(location,false);
  const positions=new Map<string,Set<string>>();
  const roll=(seed:number)=>{
    game.start(location==='office'?'endless':'operation',seed);
    if(location==='outpost'){
      for(const id of ['bunker_door','annex_door','east_gate'])game['unlockDoor'](id,true);
      game.nav.computeFlow(0,0);
    }
    const guns=game['stations'].filter(st=>st.type==='wallbuy');
    expect(guns.length).toBe(game['map'].stations.filter(st=>st.type==='wallbuy').length);
    for(const st of guns){
      const rack=game['builtMap']!.stationGroups.get(st.id)!;
      expect(rack.name).toBe('weapon-rack');
      expect(rack.getObjectByName('mounted-'+st.weapon)).toBeDefined();
      const y=hospitalFloor(st.x,st.z);
      expect(rack.position.toArray()).toEqual([st.x,y,st.z]);
      expect(rack.rotation.y).toBe(st.rot);
      const x=st.x+1.5*Math.sin(st.rot),z=st.z+1.5*Math.cos(st.rot);
      expect(game.nav.dist[game.nav.cellIndex(x,z)],st.id).toBeLessThan(IMPASSABLE);
      game.player.position.set(x,y,z);
      game.player.camera.position.set(x,y+1.6,z);
      expect(game['getNearestInteraction']()?.prompt,st.id+' seed '+seed).toContain(String(st.cost));
      if(!positions.has(st.id))positions.set(st.id,new Set());
      positions.get(st.id)!.add(st.x+','+st.z);
    }
    return JSON.stringify(guns);
  };
  const first=roll(174);
  for(let seed=1;seed<=Number(process.env.LAYOUT_SAMPLES??16);seed++)roll(seed);
  for(const [id,spots] of positions)expect(spots.size,id).toBeGreaterThan(1);
  expect(roll(174)).toEqual(first);
});

it.each(['outpost','office','hospital'] as const)('relocates the painted mystery crate and its collider in %s',location=>{
  const {game}=setupGame(location,false);
  const sites=new Set<string>();
  const roll=(seed:number)=>{
    game.start(location==='office'?'endless':'operation',seed);
    const crates=game['stations'].filter(st=>st.type==='crate');
    expect(crates).toHaveLength(1);
    const st=crates[0],y=hospitalFloor(st.x,st.z);
    const group=game['builtMap']!.stationGroups.get(st.id)!;
    expect(group.name).toBe('mystery-crate');
    expect(group.getObjectByName('painted-question-marks')).toBeDefined();
    expect(group.position.toArray()).toEqual([st.x,y,st.z]);
    expect(group.rotation.y).toBe(st.rot);
    expect(game.nav.blocked[game.nav.cellIndex(st.x,st.z)]).toBe(1);
    const x=st.x+1.5*Math.sin(st.rot),z=st.z+1.5*Math.cos(st.rot);
    expect(game.nav.dist[game.nav.cellIndex(x,z)]).toBeLessThan(IMPASSABLE);
    expect(game.collision.clearSegment(x,y+.55,z,st.x-x,0,st.z-z)).toBe(false);
    game.player.position.set(x,y,z);
    game.player.camera.position.set(x,y+1.6,z);
    game.points=1500;
    const action=game['getNearestInteraction']();
    expect(action?.prompt,location+' '+seed).toContain('MYSTERY CRATE');
    action!.action();
    expect(game.points).toBe(0);
    expect(game['crateTimer']).toBe(2);
    sites.add(st.x+','+st.z);
    return [st.x,st.z,st.rot];
  };
  const first=roll(317);
  for(let seed=1;seed<=Number(process.env.LAYOUT_SAMPLES??12);seed++)roll(seed);
  expect(sites.size).toBeGreaterThan(1);
  expect(roll(317)).toEqual(first);
});

it.each(['outpost','office','hospital'] as const)('places usable, repeatable branded perk cabinets in %s',location=>{
  const {game}=setupGame(location,false);
  const sites=new Map<string,Set<string>>();
  const roll=(seed:number)=>{
    game.start(location==='office'?'endless':'operation',seed);
    const machines=game['stations'].filter(st=>st.type==='perk');
    const expected=game['map'].stations.filter(st=>st.type==='perk');
    expect(machines.map(st=>st.perk)).toEqual(expected.map(st=>st.perk));
    game['grid'].online=false;
    game['setGridLighting']();
    for(const st of machines){
      const group=game['builtMap']!.stationGroups.get(st.id)!;
      expect(group.name).toBe('vending-'+st.perk);
      const y=hospitalFloor(st.x,st.z);
      expect(group.position.toArray()).toEqual([st.x,y,st.z]);
      expect(group.rotation.y).toBe(st.rot);
      expect(game.nav.blocked[game.nav.cellIndex(st.x,st.z)]).toBe(1);
      const x=st.x+1.5*Math.sin(st.rot),z=st.z+1.5*Math.cos(st.rot);
      expect(game.nav.dist[game.nav.cellIndex(x,z)],st.id).toBeLessThan(IMPASSABLE);
      expect(game.collision.clearSegment(x,y+1.5,z,st.x-x,0,st.z-z)).toBe(false);
      game.player.position.set(x,y,z);
      game.player.camera.position.set(x,y+1.6,z);
      game.points=st.cost!;
      const interact=()=>game['getNearestInteraction']();
      const sign=group.getObjectByName('perk-glow') as import('three').Mesh<import('three').PlaneGeometry,import('three').MeshStandardMaterial>;
      const dim=sign.material.emissiveIntensity;
      expect(interact()?.prompt,st.id+' '+seed).toContain('POWER REQUIRED');
      game['grid'].online=true;
      game['setGridLighting']();
      expect(sign.material.emissiveIntensity).toBeGreaterThan(dim);
      const purchase=interact()!;
      expect(purchase.prompt).toContain(PERKS[st.perk!].name);
      purchase.action();
      expect(game.points).toBe(0);
      expect(interact()?.prompt).toContain('OWNED');
      game['grid'].online=false;
      game['setGridLighting']();
      if(!sites.has(st.id))sites.set(st.id,new Set());
      sites.get(st.id)!.add(st.x+','+st.z);
    }
    return JSON.stringify(machines);
  };
  const first=roll(419);
  for(let seed=1;seed<=Number(process.env.LAYOUT_SAMPLES??12);seed++)roll(seed);
  for(const [id,locations] of sites)expect(locations.size,id).toBeGreaterThan(1);
  expect(roll(419)).toEqual(first);
});

it.each(['outpost','office','hospital'] as const)('keeps the powered reforge bench at its original site in %s',location=>{
  const {game}=setupGame(location,false);
  const original=game['map'].stations.find(s=>s.type==='reforge')!;
  const initial=[original.x,original.z,original.rot];
  const roll=(seed:number)=>{
    game.start(location==='office'?'endless':'operation',seed);
    // The original annex is behind two paid doors. Verify access once unlocked.
    if(location==='outpost'){
      game['unlockDoor']('bunker_door',true);
      game['unlockDoor']('annex_door',true);
      game.nav.computeFlow(0,0);
    }
    const benches=game['stations'].filter(s=>s.type==='reforge');
    expect(benches).toHaveLength(1);
    const st=benches[0];
    const root=game['builtMap']!.stationGroups.get(st.id)!;
    const y=hospitalFloor(st.x,st.z);
    expect(root.name).toBe('reforge-workbench');
    expect(root.position.toArray()).toEqual([st.x,y,st.z]);
    expect(root.rotation.y).toBe(st.rot);
    expect(root.getObjectByName('bench-tools')).toBeDefined();
    expect(root.getObjectByName('mounted-m9-parts')).toBeDefined();
    const lamp=root.getObjectByName('bench-light') as import('three').PointLight;
    expect(game.nav.blocked[game.nav.cellIndex(st.x,st.z)]).toBe(1);
    const x=st.x+1.5*Math.sin(st.rot),z=st.z+1.5*Math.cos(st.rot);
    expect(game.nav.dist[game.nav.cellIndex(x,z)]).toBeLessThan(IMPASSABLE);
    expect(game.collision.clearSegment(x,y+.82,z,st.x-x,0,st.z-z)).toBe(false);
    game.player.position.set(x,y,z);
    game.player.camera.position.set(x,y+1.6,z);
    game.points=3000;
    game['grid'].online=false;
    game['setGridLighting']();
    expect(lamp.intensity).toBe(0);
    expect(game['getNearestInteraction']()?.prompt,st.id+' seed '+seed).toContain('POWER REQUIRED');
    game['grid'].online=true;
    game['setGridLighting']();
    expect(lamp.intensity).toBeGreaterThan(0);
    expect(game['getNearestInteraction']()?.prompt,st.id+' seed '+seed).toMatch(/ATTACHMENT.*3000/);
    game.player.position.set(st.x-1.5*Math.sin(st.rot),y,st.z-1.5*Math.cos(st.rot));
    expect(game['getNearestInteraction']()?.prompt??'').not.toContain('ATTACHMENT');
    expect([st.x,st.z,st.rot]).toEqual(initial);
  };
  for(let seed=1;seed<=Number(process.env.LAYOUT_SAMPLES??12);seed++)roll(seed);
});

it.each(['outpost','hospital'] as const)('keeps the 1964 generator fixed and synchronized with the grid in %s',location=>{
  const {game}=setupGame(location,false);
  const point=location==='hospital'?mercyPower:annexPower;
  const height=hospitalFloor(point.x,point.z);
  for(const seed of [706,44,9283]){
    game.start('operation',seed);
    const unit=game['builtMap']!.generator!;
    const {root}=unit;
    expect(root.name).toBe('nuclear-generator');
    expect(root.position.x).toBe(point.x);
    expect(root.position.z).toBeCloseTo(point.z+(location==='hospital'?1.52:-.45));
    expect(root.position.y).toBe(height);
    const status=root.getObjectByName('grid-window')!;
    const handle=root.getObjectByName('main-breaker')!;
    const pointer=root.getObjectByName('dial-0')!;
    const off=pointer.rotation.z;
    const idle=handle.position.y;
    expect(status.userData.state).toBe('standby');
    game.player.position.set(point.x,height,point.z+(location==='hospital'?0:.9));
    game.player.camera.position.copy(game.player.position).y+=1.6;
    const activate=game['getNearestInteraction']()!;
    expect(activate.prompt).toContain('START GENERATOR');
    activate.action();
    expect(game['grid'].online).toBe(true);
    expect(status.userData.state).toBe('online');
    expect(handle.position.y).toBeGreaterThan(idle);
    unit.update(.5,false);
    expect(pointer.rotation.z).toBeLessThan(off);
    unit.update(1/60,true);
    const still=pointer.rotation.z;
    unit.update(1,true);
    expect(pointer.rotation.z).toBe(still);
    game['grid'].advance(game['grid'].tripWave);
    game['setGridLighting']();
    expect(status.userData.state).toBe('tripped');
    expect(pointer.rotation.z).toBe(off);
    expect(game['getNearestInteraction']()?.prompt).toContain('START GENERATOR');
  }
});

it('keeps the powered office free of a generator prompt and model',()=>{
  const {game}=setupGame('office');
  expect(game['builtMap']!.generator).toBeUndefined();
  expect(game.scene.getObjectByName('nuclear-generator')).toBeUndefined();
});
