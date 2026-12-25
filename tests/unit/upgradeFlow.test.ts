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
  play() {}
  setMusicIntensity() {}
}}));

class ElementStub extends EventTarget {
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

function setupGame() {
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
  const game = new Game(new ElementStub() as unknown as HTMLCanvasElement,{onPhaseChange:vi.fn(),onGameOver:vi.fn()});
  game.start();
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
  game.player.position.set(-27,0,20);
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
  const box=game.collision.dynamicBox('cover_-8_-9')!;
  expect(box.active).toBe(true);
  game['explodeGrenade'](game.player.position.clone().set(-8,0,-9));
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
  game.input.justPressed.add('KeyF');
  tick();
  expect(op.extraction).toBe('assault');
  game['updateWaves'](80);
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
  game.start(false);
  game.restart();
  expect(game.operation).toBeUndefined();
});
