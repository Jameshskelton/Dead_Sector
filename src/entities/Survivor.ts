import * as T from 'three';

// Unwrapped arm plates. U circles the wrist, V runs toward the elbow.
// Keep marks in model space and share the same survivor across weapon swaps.
type Finish='left'|'right'|'gauze'|'hands'|'nail';
const plates=new Map<Finish,T.DataTexture>();
export function surface(finish:Finish){
  const cached=plates.get(finish);
  if(cached)return cached;
  const size=finish==='hands'||finish==='nail'?64:256;
  const data=new Uint8ClampedArray(size*size*4);
  let seed=finish==='right'?381:119;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const clamp=(v:number)=>Math.max(0,Math.min(1,v));
  function paint(x:number,y:number,color:number,alpha:number){
    const i=(Math.floor(y)*size+((Math.floor(x)+size)%size))*4;
    if(i<0||i>=data.length)return;
    for(let c=0;c<3;c++)data[i+c]+=(((color>>(16-8*c))&255)-data[i+c])*clamp(alpha);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const grain=(rand()-.5)*24;
    const mottle=7*Math.sin(.147*x+.19*y)+4*Math.sin(.37*x-.09*y)+5*Math.sin(.113*y);
    const n=grain+mottle;
    data[i+3]=255;
    if(finish==='hands'||finish==='nail'){
      const tone=finish==='nail'?235:243;
      data[i]=tone+n;data[i+1]=tone+n-4;data[i+2]=tone+n-7;
      if(rand()<.024)paint(x,y,0x522f23,.48);
    }else if(finish==='gauze'){
      const weave=(x%3===0?22:0)+(y%12<4?20:0);
      const v=n-weave-30*Math.exp(-Math.min(y,255-y)/10);
      data[i]=228+v;data[i+1]=214+v;data[i+2]=181+v;
      const d=Math.hypot((x-157)/27,(y-131)/174)+n*.012+.12*Math.sin(x*.49+y*.04);
      paint(x,y,0x63372b,(1.45-d)*.88);
      paint(x,y,0x501510,(1-d)*1.42);
      if((y===19||y===234)&&x%6<4)paint(x,y,0xffecc4,.66);
    }else{
      data[i]=187+n;data[i+1]=128+n;data[i+2]=93+n;
      if(rand()<.021)paint(x,y,0x532c20,rand()*.6);
      const vein=x-116-6*Math.sin(y*.053)-y*.09;
      paint(x,y,0x465954,.28*Math.exp(-vein*vein/11));
      const wound=finish==='left';
      const t=(y-(wound?48:16))/(wound?131:72);
      if(t>0&&t<1){
        const width=Math.sin(Math.PI*t);
        const edge=x-(wound?139:91)-36*t-2*Math.sin(t*12)-rand()*1.7;
        const d=Math.abs(edge);
        paint(x,y,0x812d25,width*(1-d/13)*.65);
        paint(x,y,0xfbbaa1,1-Math.abs(d-width*(wound?4:1))*.52);
        paint(x,y,wound?0x481413:0x893d35,(width*(wound?4:1.3)-d)*1.3);
        if(wound&&y%12<2&&d<7*width)paint(x,y,0x332722,.9);
      }
    }
  }
  if(finish==='hands'){
    // Sun damage, fine hair and a pale healed nick on the back of the hand.
    for(let i=0;i<41;i++){
      const x=rand()*size,y=rand()*size;
      for(let j=0;j<4;j++)paint(x+j*.38,y+j,0x46291f,.31-j*.063);
    }
    for(let i=0;i<22;i++){
      const y=31+i*.31+Math.sin(i*.42);
      paint(19+i,y,0x79372b,.55);
      paint(19+i,y+1,0xffdec8,.64);
    }
  }
  if(finish==='left'||finish==='right'){
    for(let i=0;i<930;i++){
      const x=rand()*256,y=rand()*256,len=3+rand()*9,drift=rand()*6-3;
      if(finish==='left'&&y>40&&y<178&&Math.abs(x-138-(y-48)*.28)<11)continue;
      for(let j=0;j<len;j++)paint(x+drift*j/len+Math.sin(j*.31),y+j,0x35271f,.68*(1-j/len));
    }
    for(const [x,y,dx,dy] of [[120,18,27,16],[117,25,21,13],[165,180,-37,41],[173,184,-25,30]]){
      for(let i=0;i<50;i++){
        const t=i/50,u=x+dx*t+Math.sin(t*7),v=y+dy*t;
        paint(u,v+1,0x733c2b,.52);paint(u,v,0xeebca4,.85);
      }
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),size,size);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  plates.set(finish,map);
  return map;
}

const cache=new Map<string,T.Mesh>();
export function forearm(left:boolean){
  const key=left?'left':'right';
  const old=cache.get(key);
  if(old)return old.clone();
  // Elliptical wrist, raised extensor ridge and wider muscle belly.
  function shell(wrap=-1){
    const positions:number[]=[],uv:number[]=[],indices:number[]=[];
    const rows=wrap<0?20:6,sides=24;
    for(let row=0;row<=rows;row++)for(let i=0;i<=sides;i++){
      const v=row/rows,a=(i/sides-.5)*Math.PI*2;
      const t=wrap<0?v:.294+wrap*.104+v*.145+.038*Math.sin(a+wrap*.4)+.004*Math.sin(9*a);
      const belly=Math.sin(t*Math.PI);
      const ridge=.002*Math.cos(a*3+t)*belly;
      const cloth=wrap<0?0:.0028+.0018*wrap+.001*Math.cos(v*12+a);
      const r=.037+.013*t+.009*belly+ridge+cloth;
      positions.push(r*Math.sin(a),r*(.82+.12*t)*Math.cos(a),t*.26);
      uv.push(i/sides+(wrap<0?0:(wrap-1)*.036),v);
      const j=row*(sides+1)+i;
      if(row<rows&&i<sides)indices.push(j,j+sides+1,j+1,j+1,j+sides+1,j+sides+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    return g;
  }
  const flesh=new T.Mesh(shell(),new T.MeshStandardMaterial({map:surface(key),roughness:.72}));
  flesh.name='forearm';
  if(left){
    const cloth=new T.MeshStandardMaterial({map:surface('gauze'),roughness:1,side:T.DoubleSide});
    for(let i=0;i<3;i++){
      const strip=new T.Mesh(shell(i),cloth);
      strip.name='field-dressing';
      flesh.add(strip);
    }
  }
  cache.set(key,flesh);
  return flesh.clone();
}
