import {deflateSync,crc32} from 'node:zlib';
import {writeFileSync} from 'node:fs';

function chunk(tag,data) {
  const bytes=Buffer.concat([Buffer.from(tag),data]), n=Buffer.alloc(4), sum=Buffer.alloc(4);
  n.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(bytes));
  return Buffer.concat([n,bytes,sum]);
}
export function png(path,w,h,sample) {
  const raw=Buffer.alloc((w*3+1)*h), header=Buffer.alloc(13);
  header.writeUInt32BE(w); header.writeUInt32BE(h,4);
  header.set([8,2],8);
  let offset=0;
  for(let y=0;y<h;y++){
    offset++;
    for(let x=0;x<w;x++) for(const v of sample(x,y)) raw[offset++]=Math.min(255,Math.max(0,v));
  }
  writeFileSync(path,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
const {floor,abs,sin,cos,hypot,exp,min,max}=Math;
function hash(x,y){
  let h=Math.imul(x,347221)^Math.imul(y,927773);
  h=Math.imul(h^(h>>>13),1597334677);
  return ((h^(h>>>16))>>>0)/4294967296;
}
function noise(x,y,k){
  x/=k; y/=k;
  const i=floor(x), j=floor(y), u=x-i,v=y-j,n=512/k;
  const at=(a,b)=>hash((i+a+n)%n,(j+b+n)%n);
  return (at(0,0)*(1-u)+at(1,0)*u)*(1-v)+(at(0,1)*(1-u)+at(1,1)*u)*v;
}
function grit(x,y){
  return (noise(x,y,64)-.5)*44+(noise(x,y,16)-.5)*34+(noise(x,y,4)-.5)*30+(hash(x,y)-.5)*48;
}
export function paint(){
  for(const surface of ['masonry','enamel','zinc']){
    png('public/art/'+surface+'.png',512,512,(x,y)=>{
      const g=grit(x,y), drip=noise(x,y/12,4), course=y%48;
      let a=212+g-68*max(0,drip-.54);
      if(surface==='masonry'){
        const joint=(x+64*(floor(y/32)%2))%128;
        a+=32*(hash(floor((x+64*(floor(y/32)%2))/128),floor(y/32))-.5);
        if(joint<3||y%32<3)a-=65;
        else if(y%32===3||joint===3)a+=30;
        // Mineral bloom over spalled block, with runs below mortar joints.
        const damp=max(0,min(1,3*(noise(x,y,64)+.34*drip-.74)));
        const pit=noise(x,y,8)+g*.004;
        if(pit<.19+damp*.14)a*=.46;
        if(pit>.84&&damp>.3)a+=32;
        const wash=a*(1-damp*.41);
        return [wash,wash*(.97-.045*damp),wash*(.93-.13*damp)];
      }
      const u=x%128,v=y%128;
      if(surface==='enamel'){
        if(u<2||v<2)a-=72;
        if(u===2||v===2)a+=28;
        if(hypot(u%32-6,v-7)<2||hypot(u-7,v%32-6)<2)a-=98;
      } else a+=18*cos(x*Math.PI/8)-23*(x%16<3);
      const rust=max(0,min(1,(drip*.6+noise(x,y,32)*.4+course*.001-g*.003-.69)*7));
      return [a*(1-.26*rust),a*(1-.61*rust),a*(1-.81*rust)];
    });
  }
  // Single world-space paint layer. North is the top edge.
  png('public/art/apron.png',1024,1024,(i,j)=>{
    const x=i*25/1024-12.5,z=j*21/1024-10.5;
    const g=grit(i,j), stain=noise(i,j,128),p=hash(i,j);
    let a=118+g-40*stain;
    const u=abs((x+13.5)%3-1.5),v=abs((z+13.5)%3-1.5);
    if(min(u,v)<.022+g*.00032)a*=.39;
    if(abs(u-.3-.12*sin(z*4)-g*.001)<.014&&stain>.46)a*=.42;
    if(stain+g*.001>.7)a=69+g*.27;
    let rgb=[a,a*.99,a*.94];
    const r=hypot(x,z), stripe=abs(x)-.96;
    if(g+p*34>1 && (abs(r-3.35)<.105 || (abs(z)<1.84&&abs(stripe)<.19) ||
      (abs(x)<1&&abs(z)<.19)|| (abs(x)>4&&abs(abs(z)-1.23)<.061&&abs(x)%1.7<1.2)))
      rgb=[197+g,164+g,91+g];
    const t=x-4.9,b=z+5.35+.255*t;
    // Torn asphalt and soot follow the impact path under the skids.
    let shade=1-.87*exp(-t*t/8-b*b/1.8)-.41*exp(-((x-5)**2+(z+4.4)**2)/5);
    shade*=1-.65*exp(-max(0,min(12.2-abs(x),9.7-abs(z)))*1.55);
    for(const [cx,cz,w,h] of [[-7,5,2.8,1.5],[6,7,2.3,1.3]])
      shade*=1-.7*exp(-(((x-cx)/w)**2+((z-cz)/h)**2));
    if(t>-2&&abs(abs(b)-.83+g*.002)<.14+p*.1)shade*=.25+p*.55;
    if(abs(hypot(x+6,z-2)-5.7)% .52<.18&&z>2&&x<0)shade*=.68;
    const trail=abs(z+4.5+x*1.16+.48*sin(x*1.7));
    if(x<1.8&&x>-4&&trail<.033+.003*g+.16*(.5+.5*sin(x*9))&&p>.24)rgb=[79+g*.4,29,22];
    // Rain gathers in chipped joints. Ochre aggregate shows through the old tar.
    const gritBed=noise(i,j,16)*.32+stain*.6+p*.08;
    if(gritBed>.57&&gritBed<.59)shade*=1.21;
    if(gritBed>.59){shade*=.64;rgb[2]+=15;}
    if(p>.94&&noise(i,j,8)>.57)rgb=[174,159,128];
    for(const sign of [-1,1]){
      const rut=abs(z-2.8+.31*x+.045*x*x+sign*.88);
      if(x<2&&rut<.17&&p>.14)shade*=.52+.22*cos(x*43+z*17);
    }
    return rgb.map(v=>v*shade);
  });
}

export function finishes(){
  for(const surface of ['porcelain','tread','fabric','parquet']){
    png('public/art/'+surface+'.png',512,512,(x,y)=>{
      const g=grit(x,y),u=x%64,v=y%64;
      let a=209+g*.78;
      if(surface==='porcelain'){
        a+=12*hash(x>>6,y>>6)-18*((floor(x/64)+floor(y/64))%2);
        if(min(u,v)<2)a-=89;
        if(u===2||v===2)a+=28;
        if(abs(v-u*.63+g*.08)<.88&&noise(x,y,64)>.64)a-=94;
        return [a*.966,a,a*.99];
      }
      if(surface==='fabric'){
        a+=12*((x+y)%2)-31*cos(x*.24+sin(y*.08))**8;
        if(x%128<3||y%256<2)a-=44;
        return [a,a*.98,a*.93];
      }
      if(surface==='parquet'){
        const board=floor(y/32),end=(x+board*79)%256;
        a+=36*noise(x*.096,y,4)+33*(hash(board,floor((x+board*79)/256))-.5);
        if(y%32<2||end<2)a-=103;
        if((end===6||end===249)&&y%16===7)a-=80;
        return [a,a*.9,a*.79];
      }
      const dx=x%16-8,dy=y%16-8;
      const t=abs(dx+dy*((floor(x/16)+floor(y/16))%2?1:-1));
      if(t<3&&abs(dx)<5)a+=t<1?32:-29;
      if(x%256<3||y%256<3)a-=89;
      const r=max(0,noise(x,y,32)-.66)*143;
      return [a,a-r,a-r*1.41];
    });
  }
}
