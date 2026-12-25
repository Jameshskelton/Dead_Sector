import {FieldPack} from '../systems/FieldPack';
import {SimulationClock} from './SimulationClock';
import {runStreams} from './SeededRandom';
import {Operation} from '../systems/Operation';
import {Director,waveSize,type Situation} from '../systems/Director';
import {Approaches} from '../systems/Approaches';
import {RunSkills} from '../systems/Progression';
import {composeWave} from '../systems/Waves';
import {bossFor,patientZero} from '../systems/Bosses';

export type GameMode='operation'|'endless'|'siege'|'nightmare';

// Owned by one attempt. Career, renderer, scene and input outlive this object.
export class GameSession {
  readonly clock=new SimulationClock();
  readonly random;
  readonly pack?:FieldPack;
  readonly operation?:Operation;
  readonly director;
  readonly approaches;
  readonly build=new RunSkills();
  wave=0;
  waveKills=0;
  waveOrigin={x:0,z:0};
  sleepers=0;
  rallyTimer=0;
  elapsed=0;
  queue:string[]=[];

  constructor(readonly mode:GameMode,readonly seed:number,readonly plus=false){
    this.random=runStreams(seed);
    this.director=new Director(this.random.director);
    this.approaches=new Approaches(this.random.approaches);
    if(mode==='operation'){this.operation=new Operation();this.pack=new FieldPack();}
  }

  get boss(){return this.operation && this.wave===30 ? patientZero : bossFor(this.wave);}

  beginWave(situation:Situation){
    this.wave++;
    this.waveOrigin={x:situation.x,z:situation.z};
    this.waveKills=0;
    this.sleepers=Math.min(3,1+Math.floor(this.wave/8));
    this.rallyTimer=0;
    this.approaches.reset();
    this.director.start(this.wave,situation);
    if(this.mode==='siege') this.director.encounter='Siege';
    if(this.mode==='nightmare') this.director.encounter='Blackout';
    // Leave space for boss mechanics and shorten late chapter cleanup.
    const base=waveSize(this.wave);
    const density=this.operation && this.wave>10 ? (this.boss?.name ? .72 : .9) : 1;
    const count=Math.ceil(base*density*(this.mode==='siege'?1.4:this.plus?1.12:1));
    this.queue=composeWave(this.wave,count,this.director.encounter,this.random.waves);
  }

  nextSpawn(){
    const id=this.queue[this.queue.length-1];
    if(!id) return;
    const rush=this.director.encounter==='Stampede' && id==='shambler';
    const hp=Math.min(2,1+this.wave*.025);
    const speed=Math.min(1.32,1+this.wave*.01)*(rush?1.28:1)*(this.mode==='nightmare'?1.25:1);
    return {id,hp:hp*(this.plus?1.18:1),speed:speed*(this.plus?1.08:1),spec:this.boss};
  }
}
