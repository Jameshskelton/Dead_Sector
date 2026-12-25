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
];
export class Operation {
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
    if (this.extraction!=='none') return pad;
    const task=objectives[this.step];
    return task && wave>=task.wave ? task : undefined;
  }

  complete(wave:number,combat:boolean) {
    const task=objectives[this.step];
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
