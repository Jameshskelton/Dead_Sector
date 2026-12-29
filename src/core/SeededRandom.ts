export function randomStream(seed:number){
  const draw=()=>{
    seed=(seed+0x6d2b79f5)|0;
    let n=Math.imul(seed^(seed>>>15),1|seed);
    n^=n+Math.imul(n^(n>>>7),61|n);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
  return Object.assign(draw,{state:()=>seed,restore:(v:number)=>{seed=v>>>0;}});
}

export function parseSeed(value:string):number|undefined {
  const input=value.trim();
  if (!input) return undefined;
  if (!/^\d{1,10}$/.test(input) || Number(input)>0xffffffff)
    throw new RangeError('Enter a whole number from 0 to 4294967295 or leave blank.');
  return Number(input);
}

export function freshSeed(previous:number){
  const seed=Math.floor(Math.random()*0x100000000);
  return seed===previous ? (seed+1)>>>0 : seed;
}

// Stable domain names keep unrelated draws independent across refactors.
export function runStreams(seed:number){
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff) throw new RangeError('Invalid run seed');
  function stream(name:string){
    let state=seed;
    for(const char of name) state=Math.imul(state^char.charCodeAt(0),16777619);
    return randomStream(state);
  }
  return {
    traits:stream('traits'),layout:randomStream(seed), dormant:stream('dormant'), waves:stream('waves'), director:stream('director'),
    approaches:stream('approaches'), weapons:stream('weapons'), zombies:stream('zombies'),
    events:stream('events'), loot:stream('loot'), drops:stream('drops'), scavenger:stream('scavenger'), crate:stream('crate'), skills:stream('skills'), anomalies:stream('anomalies'), radio:stream('radio')
  };
}
