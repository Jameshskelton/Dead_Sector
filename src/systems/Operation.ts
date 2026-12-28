import {mercyTasks,mercyPad} from '../world/MercyData';
import {generator} from './PowerGrid';

export const pad = {x:29,z:23.5,label:'Depot roof · helipad'};
export const objectives = [
  {wave:1,x:0,z:-4,label:'Secure courtyard beacon',log:'Flight recorder / One heartbeat left. Find the armory manifest.'},
  {wave:1,x:-27,z:0,label:'Search armory',log:'Manifest / All rifles issued to medical staff. No ammunition returned.'},
  {wave:6,...generator,label:'Restore annex power',log:'Signal detected / A rescue frequency is transmitting from inside the fence.'},
  {wave:6,x:39,z:-31,label:'Contact command · radio tower',log:'Command / We hear you. That second voice is using your call sign.'},
  {wave:11,x:24,z:-18,label:'Inspect hospital records',log:'Admission 000 / Pilot admitted at 18:41. One minute before the crash.'},
  {wave:11,x:26,z:-31,label:'Take security keycard',log:'Access granted / Research wing beneath the east service tunnel.'},
  {wave:16,x:13,z:35,label:'Unlock underground research wing',log:'Clearance 13 / The transmitter is biological.'},
  {wave:16,x:25,z:35,label:'Inspect isolation chamber',log:'Chamber empty / The signal moved to the surface. Cut both containment relays.'},
  {wave:21,x:-19,z:35,label:'Disable west relay',log:'Relay offline / A pulse is still coming from the lab.'},
  {wave:21,x:19,z:-5,label:'Disable lab containment',log:'Containment offline / Copy the original bloodwork before the servers shut down.'},
  {wave:21,x:34,z:6,label:'Recover research data',log:'Sample 000 / Your pilot is still broadcasting. Destroy Patient Zero.'},
  {wave:26,x:-27,z:0,label:'Arm the emergency incinerator',log:'Armory / One thermite charge. On the roof, decide whether the sample leaves with you.'},
  {wave:26,x:39,z:-31,label:'Tune the evacuation frequency',log:'Command / Bring the sample intact. Pilot / Burn it. Please.'},
];
export class Operation {
  mercy=false;
  get tasks(){return this.mercy?mercyTasks:objectives;}
  get pad(){return this.mercy?mercyPad:pad;}
  evidence:number[]=[];
  sent=false;
  progress=Array<number>(6).fill(0);
  tapes:number[]=[];
  choice:'carrier'|'ashes'|'silence'='carrier';
  ending(escaped:boolean):Ending{
    if (!escaped) return 'lost';
    if (!this.zeroDead) return 'retreat';
    if (this.choice === 'silence') return this.tapes.length === 3 ? 'silence' : 'carrier';
    return this.choice;
  }
  step=0;
  bonus=0;
  multiplier=1;
  zeroDead=false;
  decision=false;
  extraction:'none'|'approach'|'assault'='none';
  remaining=90;
  message='';
  messageTime=0;

  target(wave:number) {
    if (this.extraction!=='none') return this.pad;
    const task=this.tasks[this.step];
    return task && wave>=task.wave ? task : undefined;
  }

  complete(wave:number,combat:boolean) {
    const task=this.tasks[this.step];
    if (!task || wave<task.wave || this.extraction!=='none') return;
    this.step++;
    this.message=task.log;
    this.messageTime=8;
    this.bonus+=combat?100:50;
  }

  choose(leave:boolean) {
    if (!this.decision) return;
    this.decision=false;
    if (leave) this.extraction='approach';
    else this.multiplier+=0.25;
  }

  get payout() { return Math.floor(this.bonus*this.multiplier); }
}

export const chapters=[
  ['Signal Lost','Crash site and courtyard. Find a weapon, establish contact, reach the entrance.'],
  ['Abandoned Positions','Barracks, security offices and armory. Recover credentials and evidence.'],
  ['Emergency Power','Maintenance annex. Diagnose the failure, restore power, defend the generator.'],
  ['No Visitors','Hospital and morgue. Darkened wards, dormant infected, the Matron.'],
  ['Below Ground','Service tunnels and sewers. Noise, ammunition, damaged infrastructure.'],
  ['Containment','Research facility. The true purpose of Outpost 13; Abomination.'],
  ['Patient Zero','Isolation complex and underground transmitter. The source of the signal.'],
  ['Last Flight','The installation in altered states. Lockdowns, damage, extraction.']
] as const;
export function chapter(wave:number){return Math.min(7,Math.max(0,Math.floor((wave-1)/4)));}
// Objective metadata: optional tasks never block progression; prerequisite
// tasks require their predecessor's completion (enforced by step order).
export const objectiveMeta: Record<number,{chapter:number,optional:boolean,trigger:'location'|'item'|'environment'|'boss'}> = {
  0:{chapter:0,optional:false,trigger:'location'},1:{chapter:1,optional:false,trigger:'location'},
  2:{chapter:2,optional:false,trigger:'environment'},3:{chapter:2,optional:false,trigger:'location'},
  4:{chapter:3,optional:false,trigger:'location'},5:{chapter:3,optional:false,trigger:'item'},
  6:{chapter:4,optional:false,trigger:'environment'},7:{chapter:5,optional:false,trigger:'location'},
  8:{chapter:5,optional:false,trigger:'environment'},9:{chapter:5,optional:false,trigger:'environment'},
  10:{chapter:5,optional:false,trigger:'item'},11:{chapter:6,optional:false,trigger:'environment'},
  12:{chapter:7,optional:false,trigger:'location'},
};

export const recordings=[
  {x:-6,z:-17,log:'Barracks • They had us read the crew roster into a microphone. The tape kept talking when we stopped.'},
  {x:30,z:-31,log:'Ward • Zero can only repeat what it hears. We taught it the evacuation code.'},
  {x:22,z:4,log:'Virology • The countertone needs all three recordings. Broadcast on the roof before boarding.'}
];

export const endings={
  lost:['Containment','The outpost goes quiet. At 18:42 tomorrow, dispatch will receive your distress call.'],
  retreat:['Evacuation','You clear the fence. A second rescue crew answers a call from the abandoned ward.'],
  carrier:['Transmission','The sample is sealed in the cargo hold. From inside the case, your pilot asks for landing clearance.'],
  ashes:['Sacrifice','The last copy burns on the roof. Command denies the outpost ever existed. No one comes looking for the missing.'],
  silence:['Recognition','Three voices cancel the carrier. For the first time all night, the pilot answers in his own voice. “You can let go now.”']
};
export type Ending=keyof typeof endings;
