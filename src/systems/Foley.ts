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
export const shotIds = [...Object.keys(firearms),'plasma'];
export const shotDuration = .85;
export const vocalProfiles:Record<string,[number,number,number,number,number]>={
  // fundamental, length, first and second formants, aspiration
  groan:[85,.96,428,1010,.11], runner:[145,.49,678,1580,.33],
  crawler:[112,.76,555,1850,.46], armored:[76,1.08,334,810,.19],
  brute:[56,1.34,320,783,.15], boss:[48,1.74,297,686,.21],
  screamer:[184,.89,616,1670,.24], scream:[265,1.41,733,1560,.15],
  zombie_attack:[142,.396,467,1230,.36], wake:[71,1.23,364,1070,.28],
  grab:[101,.62,520,1300,.42], pain:[159,.34,759,1340,.32],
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
    // The first pressure wave is bipolar. Follow it with a turbulent low end
    // and short, uneven reflections, leaving the room tail to the live bus.
    const weight=145/base;
    layer(0,.052,t=>{
      const x=t*base*5;
      return 1.65*(1-x)*exp(-x*.77);
    });
    burst(0,.029,9800,.96);
    burst(.002,tail,cut,1.05);
    burst(.006,tail*1.92,870,1.27);
    tone(.001,tail*1.1,base*1.78,base*.59,.55);
    tone(.009,tail*1.28,base*.78,base*.42,.23*weight);
    for(let j=0;j<6;j++){
      const delay=.017+j*.016+Math.abs(noise())*.012;
      burst(delay,tail*.86,2600-j*305,.34/(1+j*.35));
    }
    if(id==='shotgun'||id==='marksman'||id==='hammer'){
      burst(.015,.26,3200,.67);
      tone(.021,.3,97,43,.35);
    }
    if(id==='lmg'){metal(.032,481,.22);metal(.079,1270,.12);}
    if(id==='ak')metal(.023,751,.16);
    latch(action,.25);
    if(id==='shotgun')latch(action+.144,.34);
    const at=.275+variant*.043;
    metal(at,2740+317*variant,.073);
    metal(at+.08+variant*.015,3310,.033);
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
  }else if(vocalProfiles[id]){
    const scream=id==='scream',attack=['zombie_attack','grab','pain'].includes(id);
    const [fundamental,length,first,second,air]=vocalProfiles[id];
    const duration=length*(.92+variant*.08);
    let phase=0,breath=0,cycle=0;
    // Irregular glottal pulses excite three resonances in the vocal tract.
    const bands=[first+variant*33,second,second*1.88].map(f=>{
      const r=exp(-Math.PI*112/sampleRate);
      return {a:2*r*Math.cos(tau*f/sampleRate),b:r*r,x:0,y:0};
    });
    layer(0,duration,(t,u)=>{
      const pitch=(fundamental+variant*5)*(1.19-.53*u+.26*sin(u*4)+.047*sin(t*36));
      phase+=pitch/sampleRate;
      const pulse=phase>=1;
      if(pulse){phase-=1;cycle++;}
      breath+=.45*(noise()-breath);
      const stress=.65+.3*sin(t*18+variant)+.17*sin(7*t);
      const fold=cycle%2===0?1:.43;
      const input=(pulse?fold*(stress+noise()*.33):0)+breath*air;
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
    if(id==='armored')latch(.18,.105);
    if(id==='boss'||id==='brute')tone(.078,duration*.92,98,39,.24);
    if(id==='runner'||id==='crawler')burst(.24,.39,2400,.22);
    if(id==='wake')burst(0,.52,1850,.26);
    if(attack)burst(.021,.212,3700,.31);
  }else switch(id){
    case 'draw':burst(0,.17,1150,.26);metal(.105,980,.12);break;
    case 'shoulder':burst(0,.135,1840,.14);tone(.052,.085,176,83,.105);break;
    case 'release':metal(0,1620,.18);burst(.026,.157,2400,.18);metal(.113,650,.1);break;
    case 'cell':tone(0,.27,230,1520,.145);latch(.063,.16);break;
    case 'belt':for(let j=0;j<5;j++)metal(.032*j,687+j*211,.135);break;
    case 'wood_hit':
      tone(0,.152,337,98,.31);burst(0,.083,2450,.54);
      for(let j=0;j<5;j++)burst(.017*j,.032,5500,.22);
      break;
    case 'metal_hit':metal(0,817,.43);tone(.004,.36,1342,1339,.11);burst(.018,.12,3800,.3);break;
    case 'glass_hit':burst(0,.064,7900,.44);for(let j=0;j<7;j++)metal(.016*j,1870+311*j,.09);break;
    case 'stone_hit':
      burst(0,.104,6400,.6);tone(.008,.106,243,92,.24);
      for(let j=1;j<=7;j++)burst(.035*j,.035,3600,.22/j);
      break;
    case 'kill':burst(0,.071,3300,.24);tone(0,.103,408,97,.21);metal(.022,1290,.083);break;
    case 'phone':
      for(const at of [0,1.12])for(let j=0;j<11;j++){
        const f=j%2?953:785;
        tone(at+j*.042,.21,f,f,.16);tone(at+j*.042,.16,f*2.37,f*2.37,.077);
      }
      break;
    case 'keys':
      for(const at of [0,.102,.23,.274,.49,.61,.74,1.04]){
        metal(at,610+noise()*200,.095);burst(at,.048,2400,.17);
      }
      tone(1.17,.41,1520,1520,.091);break;
    case 'paper':
      for(let j=0;j<12;j++)burst(j*.083,.19,4600,.057+.05*sin(j*.7));break;
    case 'pounding':
      for(const at of [0,.28,.51,1.39]){
        burst(at,.22,760,.47);tone(at,.32,137,64,.28);metal(at+.032,331,.083);
      }
      break;
    case 'vent':
      burst(0,1.63,1250,.175);
      for(let i=0;i<8;i++)metal(.05+i*.134,232+noise()*43,.081);
      tone(.37,1.47,476,164,.064);break;
    case 'curtain':burst(0,.92,3250,.11);for(let j=0;j<8;j++)metal(.064*j,1930,.039);break;
    case 'elevator':tone(0,1.42,692,692,.19);tone(0,.74,1389,1389,.073);burst(.47,.94,420,.26);break;
    case 'distant_steps':for(const at of [0,.55,1.04]){burst(at,.17,985,.24);tone(at,.15,163,68,.16);}break;
    case 'wreck':metal(0,283,.19);tone(.041,1.36,178,91,.109);burst(.46,.74,930,.21);break;
    case 'exhale':burst(0,.81,1650,.15);burst(.34,.61,2780,.093);break;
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
    case 'gasp':{
      for(const [at,d,rate,volume] of [[0,.44,.53,.26],[.53,.67,.27,.39]]){
        let air=0,chest=0;
        layer(at,d,(_,u)=>{
          air+=rate*(noise()-air);
          chest+=.045*(air-chest);
          return (air-chest)*volume*sin(Math.PI*u)*(1+.21*sin(u*31));
        });
      }
      break;
    }
    case 'far_rifle':
      for(const t of [0,.18,.77]){
        burst(t,.09,2300,.64);tone(t,.24,145,51,.48);
        for(const delay of [.12,.27,.49])burst(t+delay,.52,630,.27);
      }
      break;
    case 'door_pound':
      for(const t of [0,.29,.83]){
        tone(t,.35,144,58,.56);burst(t,.17,970,.54);metal(t+.04,373,.21);
      }
      break;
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
    case 'radio_static':
      burst(0,.34,4200,.32);burst(.05,.3,2600,.2);tone(.02,.3,940,940,.05);break;
    case 'radio_tune':
      metal(0,2100,.16);burst(0,.09,3600,.2);
      for(let j=0;j<5;j++)burst(.03+j*.035,.06,1800+j*300,.12);
      break;
    case 'radio_on':metal(0,1640,.2);tone(.02,.12,880,920,.14);burst(.04,.1,2400,.12);break;
    case 'radio_off':metal(0,980,.18);tone(.015,.09,420,380,.12);break;
    case 'radio_speaker':
      // Crackly, band-limited voice through a small loudspeaker.
      burst(0,.22,2600,.2);tone(0,.16,210,190,.18);burst(.07,.2,1900,.14);tone(.09,.14,260,230,.14);
      break;
    case 'metal_drop':
      metal(0,817,.5);metal(.018,2310,.3);tone(.004,.22,620,410,.2);burst(.02,.12,4200,.3);
      for(let j=0;j<3;j++)metal(.07+j*.045,1400+j*410,.14);
      break;
    case 'fluorescent':
      tone(0,.5,120,120,.12);tone(0,.5,240,240,.06);burst(0,.5,5200,.05);
      for(let j=0;j<3;j++)metal(.07+j*.13,2900,.05);
      break;
    case 'monitor_beep':tone(0,.14,880,880,.2);tone(.18,.14,880,880,.16);break;
    case 'typewriter':
      for(let j=0;j<9;j++){metal(j*.062,1250+noise()*500,.16);burst(j*.062,.05,3200,.2);}
      metal(.6,420,.22);burst(.6,.09,1500,.18);break;
    case 'machinery':
      tone(0,1.1,58,54,.3);burst(0,1.1,720,.22);metal(.12,340,.12);metal(.5,340,.1);
      break;
    case 'wind_gust':burst(0,.9,900,.3);burst(.12,.8,500,.24);break;
    case 'roof_impact':
      tone(0,.3,210,120,.4);burst(0,.14,2600,.35);metal(.02,950,.2);
      break;
    case 'structural':
      burst(0,.5,900,.45);tone(0,.6,120,52,.4);
      for(let j=0;j<6;j++)burst(.09+j*.08,.12,2000-j*200,.2);
      break;
    case 'clothing_rustle':burst(0,.16,3800,.14);burst(.09,.13,4400,.1);break;
    case 'distant_door':metal(0,760,.14);burst(.02,.12,1300,.12);tone(.01,.16,190,150,.1);break;
  }
  const out=data.slice(0,end);
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]*1.13)*.84;
  return out;
}
