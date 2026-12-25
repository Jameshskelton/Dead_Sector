// Render once per timbre, then play from the cache with small per-event variations.
export const sampleRate=24000;
const tau=2*Math.PI;
const {sin,exp}=Math;
export const firearms:Record<string,[number,number,number,number]>={
  // chest resonance, muzzle cutoff, decay time, mechanical delay
  pistol:[166,6200,.115,.067],smg:[155,5200,.083,.043],viper:[187,6900,.073,.031],
  rifle:[136,7400,.162,.052],ak:[108,4500,.195,.069],lmg:[98,5600,.215,.058],
  shotgun:[84,3300,.32,.31],marksman:[91,6800,.38,.235],hammer:[112,4900,.275,.133]
};
const floors={wood:[163,495],tile:[402,2100],metal:[315,1060],concrete:[123,770]};
export type Surface=keyof typeof floors;

export function renderCue(id:string,variant=0){
  let seed=1842+variant*517;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1;
  const data=new Float32Array(sampleRate*3);
  let end=0;
  function layer(start:number,length:number,fn:(t:number,u:number)=>number){
    const count=Math.floor(length*sampleRate),at=Math.round(start*sampleRate);
    end=Math.max(end,at+count);
    for(let i=0;i<count;i++)data[at+i]+=fn(i/sampleRate,i/count)*Math.min(1,i/9,(count-i)/64);
  }
  function tone(at:number,d:number,from:number,to:number,vol:number){
    let phase=0;
    layer(at,d,(_,u)=>{
      phase+=tau*(to+(from-to)*exp(-6*u))/sampleRate;
      return vol*sin(phase)*exp(-5*u);
    });
  }
  function burst(at:number,d:number,hz:number,vol:number){
    let low=0,dc=0;
    const alpha=1-exp(-tau*hz/sampleRate);
    layer(at,d,(_,u)=>{
      low+=alpha*(noise()-low);
      dc+=.026*(low-dc);
      return (low-dc)*vol*exp(-5*u);
    });
  }
  function metal(at:number,hz:number,v:number){
    burst(at,.042,6200,v);
    tone(at,.078,hz,hz*.94,v*.51);
    tone(at,.113,hz*2.31,hz*2.29,v*.29);
  }
  function latch(at:number,v:number){
    metal(at,1330,v);burst(at+.019,.071,1320,v*.91);metal(at+.043,684,v*.73);
  }
  const gun=firearms[id];
  if(gun){
    const [base,cut,tail,action]=gun;
    burst(0,.045,9800,.87);
    burst(.003,tail,cut,1.06);
    burst(.011,tail*1.74,940,.87);
    tone(0,tail*1.14,base*2.4,base*.58,.59);
    if(id==='shotgun'||id==='marksman'){
      burst(.022,.23,3300,.63);
      tone(.026,.29,95,46,.35);
    }
    latch(action,.24);
    if(id==='shotgun')latch(action+.163,.29);
    // A scattered return from the far wall and a lighter casing bounce.
    burst(.074+variant*.009,tail*1.34,1580,.168);
    if(id!=='viper'&&id!=='smg'){
      const at=.27+variant*.049;
      metal(at,2740+317*variant,.038);
      metal(at+.08+variant*.015,3310,.016);
    }
  }else if(id.startsWith('step_')){
    const surface=id.slice(5) as Surface;
    const [a,b]=floors[surface];
    burst(0,.097,770,.31);
    tone(.004,.117,a,79,.123);
    burst(.055,.158,surface==='concrete'?4300:2100,.098);
    if(surface==='metal')metal(.013,b,.109);
    else tone(.016,.095,b,b*.74,.042);
    if(surface==='wood')tone(.058,.168,292,225,.052);
    if(surface==='concrete')for(let j=0;j<7;j++)burst(.07+j*.013,.021,4600,.051);
  }else if(['groan','scream','zombie_attack'].includes(id)){
    const scream=id==='scream',attack=id==='zombie_attack';
    const duration=scream?1.41:attack ? 0.396:.89+variant*.175;
    let phase=0,breath=0,cycle=0;
    // Irregular glottal pulses excite three resonances in the vocal tract.
    const bands=(scream?[733,1560,2830]:[426+variant*62,1010,2130]).map(f=>{
      const r=exp(-Math.PI*112/sampleRate);
      return {a:2*r*Math.cos(tau*f/sampleRate),b:r*r,x:0,y:0};
    });
    layer(0,duration,(t,u)=>{
      const pitch=(scream?265:attack?142:85+variant*9)*(1.19-.53*u+.26*sin(u*4)+.047*sin(t*36));
      phase+=pitch/sampleRate;
      const pulse=phase>=1;
      if(pulse){phase-=1;cycle++;}
      breath+=.45*(noise()-breath);
      const stress=.65+.3*sin(t*18+variant)+.17*sin(7*t);
      const fold=cycle%2===0?1:.43;
      const input=(pulse?fold*(stress+noise()*.33):0)+breath*(attack ? 0.36:.105);
      let v=0;
      for(const band of bands){
        const next=input+band.a*band.x-band.b*band.y;
        band.y=band.x;band.x=next;
        v+=next;
      }
      const envelope=Math.min(1, u*(attack?65:7))*(1-u*u)*(.84+.16*sin(t*25));
      const rasp=Math.tanh(v*.104)+.27*sin(phase*Math.PI*2)*stress;
      return rasp*envelope*(scream ? 0.47:attack ? 0.37:.29);
    });
    if(attack)burst(.021,.212,3700,.31);
  }else switch(id){
    case 'plasma':tone(0,.4,1970,134,.32);tone(.013,.29,876,62,.41);burst(0,.19,2800,.29);break;
    case 'reload':latch(0,.22);burst(.036,.176,2000,.12);break;
    case 'insert':burst(0,.12,1440,.31);metal(.03,682,.23);tone(.038,.13,184,82,.18);break;
    case 'bolt':latch(0,.27);latch(.093,.23);break;
    case 'shell':metal(0,2170,.13);burst(.035,.126,1850,.19);metal(.092,775,.22);break;
    case 'empty':metal(0,1850,.18);metal(.019,982,.09);break;
    case 'melee':burst(0,.24,2500,.16);burst(.061,.149,730,.24);break;
    case 'flesh':case 'headshot':
      burst(0,.12,1500,.49);tone(.017,.139,217,62,.27);
      for(let i=0;i<5;i++)burst(.01+i*.014,.036,3900,.15);
      if(id==='headshot'){burst(.002,.067,8300,.62);metal(.04,2480,.27);}
      break;
    case 'impact':burst(0,.12,2700,.37);burst(.037,.21,4100,.12);break;
    case 'ricochet':metal(0,1850,.33);tone(.009,.3,3720,1270,.082);break;
    case 'explosion':
      burst(0,.193,7900,.93);burst(.019,1.57,811,1.4);tone(0,.85,186,34,.74);
      for(let i=1;i<=6;i++)burst(i*.085,.24,2650,.21/i);
      break;
    case 'thunder':burst(0,.4,1530,.24);burst(.065,2.75,310,.91);burst(.47,2.29,174,1.08);break;
    case 'heartbeat':tone(0,.147,96,46,.33);tone(.17,.183,79,39,.225);break;
    case 'door_unlock':latch(0,.27);burst(.083,.86,670,.41);metal(.58,268,.29);break;
    case 'barricade_break':for(let i=0;i<5;i++){burst(.056*i,.147,3100,.32);tone(.056*i,.178,384-i*40,83,.16);}break;
    case 'spit':for(let i=0;i<8;i++)burst(i*.023,.089,2700-i*276,.24);break;
    case 'radio':
      burst(0,.28,3200,.25);tone(.06,.13,930,940,.21);
      burst(.18,.51,1950,.11);burst(.66,.09,5600,.16);
      break;
    case 'glass':
      burst(0,.19,6900,.82);
      for(let i=0;i<22;i++){
        const f=1600+Math.abs(noise())*6300;
        tone(.02+i*.024,.095+.19*Math.abs(noise()),f,f*.985,.14*(1-i/28));
      }
      break;
    case 'alarm':tone(0,.75,460,835,.46);tone(.62,.77,835,460,.39);break;
    case 'grid_on':latch(0,.37);tone(.08,1.44,44,113,.23);burst(.093,.93,630,.35);break;
    case 'grid_off':metal(0,363,.42);tone(.04,1.36,328,37,.22);burst(.15,.59,2500,.17);break;
    case 'wave_start':case 'inbound':{
      let phase=0;
      layer(0,1.42,(t,u)=>{
        phase+=tau*(id==='inbound'?395+66*sin(t*13):212+145*sin(u*Math.PI))/sampleRate;
        return (.139*sin(phase)+.056*sin(phase*2.013)+.038*sin(phase*3))*Math.min(1,u*9,(1-u)*4);
      });
      burst(0,.35,1900,.21);break;
    }
    case 'wave_end':case 'objective':case 'powerup':case 'purchase':
      burst(0,.18,3800,.085);tone(.026,.14,985,985,.084);
      if(id!=='purchase')tone(.163,.22,id==='wave_end'?625:1470,id==='wave_end'?625:1470,.082);
      break;
    case 'drip':tone(0,.082,672,1420,.132);burst(.007,.073,2500,.089);break;
    case 'pipe':metal(0,326,.134);metal(.147,283,.094);tone(.024,.83,146,142,.076);break;
  }
  const out=data.slice(0,end);
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]*1.13)*.84;
  return out;
}
