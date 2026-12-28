import * as THREE from 'three';

type Finish='fatigues'|'skin'|'gunmetal'|'rubber'|'shell'|'walnut';
const maps=new Map<Finish,THREE.DataTexture>();

// Small, stable texture plates shared between every actor and weapon rig.
export function patina(kind:Finish){
  const old=maps.get(kind);
  if(old) return old;
  const data=new Uint8Array(32*32*4);
  let seed=173;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<32;y++) for(let x=0;x<32;x++){
    const i=(32*y+x)*4;
    const n=rand(),edge=Math.min(x,y,31-x,31-y);
    let v=214+Math.floor(n*38);
    let g=1,b=1;
    if(kind==='fatigues'){
      v-=(y%2)*14+(x%2)*7;
      if(x===15||y===8||y===29) v-=64;
      if(x>16 && x<28 && y>15 && y<23) v-=32;
      if((x-8)**2+(y-24)**2<14+n*20 || (x===9&&y>12)){g=.32;b=.28;}
    }else if(kind==='skin'){
      if(Math.sin(x*.48+y*.2)+Math.cos(y*.65)+n>1.65){v-=54;g=.62;b=.55;}
      if(n<.035) v=65;
    }else if(kind==='gunmetal'){
      v=edge===0?255:165+n*53;
      if((y===3||y===27)&&x>5&&x<23) v=246;
      // Worn edges, brushed steel and angled machining marks.
      v+=Math.sin(y*13)*9;
      if((x+2*y)%31===0 && n>.37)v=244;
      if(edge===1)v*=.79;
      if(n<.05){v=135;g=.67;b=.45;}
    }else if(kind==='walnut'){
      const grain=y+.83*Math.sin(x*.29)+.35*Math.cos(y*.21+x*.16);
      v=190+24*Math.sin(grain*2.9)+18*Math.cos(grain*.91)+n*17;
      if(edge===0)v+=32;
      if(n<.034)v-=46;
      g=.94;b=.83;
    }else if(kind==='shell'){
      v=195+50*n;
      if(y<3||x%12===0) v-=42;
      if(y>18 && x>4 && x<27){g=.46;b=.31;}
    }else v=185+25*((x+y)%4)+n*12;
    v=Math.min(255,Math.max(0,v));
    data.set([v,v*g,v*b,255],i);
  }
  const tex=new THREE.DataTexture(data,32,32);
  tex.magFilter=THREE.NearestFilter;
  tex.minFilter=THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  maps.set(kind,tex);
  return tex;
}
