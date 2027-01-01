import * as THREE from 'three';

const texCache = new Map<string, THREE.Texture>();

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function noise(ctx: CanvasRenderingContext2D, size: number, amount: number, dark: number, light: number): void {
  for (let i = 0; i < size * size * amount; i++) {
    const x = Math.floor(Math.random() * size);
    const y = Math.floor(Math.random() * size);
    const v = Math.random() < 0.5 ? dark : light;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.15 + Math.random() * 0.2})`;
    ctx.fillRect(x, y, 1, 1);
  }
}

function finish(canvas: HTMLCanvasElement, repeat = 1): THREE.Texture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export function concreteTexture(tint = 0.5): THREE.Texture {
  const key = `concrete-${tint}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  const g = Math.floor(70 + tint * 50);
  ctx.fillStyle = `rgb(${g},${g + 2},${g + 4})`;
  ctx.fillRect(0, 0, 64, 64);
  noise(ctx, 64, 0.9, g - 25, g + 20);
  // Board-form joints, rust stains beneath tie holes and spalled lower edge.
  for(const x of [8,55]) for(const y of [6,42]){
    ctx.fillStyle='#231f1bc0'; ctx.fillRect(x,y,2,2);
    ctx.fillStyle='#64311755'; ctx.fillRect(x,y+2,1,9);
  }
  for(let y=0;y<64;y+=16){
    ctx.fillStyle='#25271e55';ctx.fillRect(0,y,64,1);
    ctx.fillStyle='#e5d8bf22';ctx.fillRect(0,y+1,64,1);
  }
  for(let i=0;i<85;i++){
    ctx.fillStyle='#1f281f33';ctx.fillRect(Math.random()*64,62-Math.random()*5,2,5);
  }
  // Undercut paint chips. A pale lip catches the light over exposed aggregate.
  for(const [x,y,r] of [[14,49,6],[45,21,3],[31,60,4]]){
    for(let row=-r;row<=r;row++){
      const span=Math.floor(Math.sqrt(r*r-row*row));
      const start=x-span+Math.floor(Math.random()*3);
      ctx.fillStyle='#d8cbaa91';
      ctx.fillRect(start-1,y+row,2*span+1,1);
      ctx.fillStyle=row===-r+1?'#221f1a':'#40392ec9';
      ctx.fillRect(start,y+row,2*span,1);
      ctx.fillStyle='#886849aa';
      ctx.fillRect(start+1,y+row,span,1);
    }
  }
  // cracks
  ctx.strokeStyle = `rgba(${g - 40},${g - 40},${g - 38},0.5)`;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    let x = Math.random() * 64;
    let y = Math.random() * 64;
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (Math.random() - 0.5) * 16;
      y += (Math.random() - 0.5) * 16;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // stains
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(30,28,20,${0.08 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 64, Math.random() * 64, 8 + Math.random() * 12, 5 + Math.random() * 8, Math.random() * 3, 0, 7);
    ctx.fill();
  }
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

export function brickTexture(): THREE.Texture {
  const key = 'brick';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = '#3f3a34';
  ctx.fillRect(0, 0, 64, 64);
  const colors = ['#514b42', '#595248', '#48443c', '#5c5347'];
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : 8;
    for (let col = -1; col < 5; col++) {
      ctx.fillStyle = colors[(row * 3 + col + 49) % colors.length];
      ctx.fillRect(col * 16 + offset + 1, row * 8 + 1, 14, 6);
    }
  }
  noise(ctx, 64, 0.3, 40, 90);
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

export function metalPanelTexture(tint: [number, number, number] = [80, 88, 80]): THREE.Texture {
  const key = `metal-${tint.join(',')}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
  ctx.fillRect(0, 0, 64, 64);
  // rivets and seams
  ctx.strokeStyle = `rgba(${tint[0] - 30},${tint[1] - 30},${tint[2] - 30},0.8)`;
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 60, 60);
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.lineTo(32, 62);
  ctx.stroke();
  ctx.fillStyle = `rgba(${tint[0] + 30},${tint[1] + 30},${tint[2] + 30},0.9)`;
  for (const [x, y] of [[8, 8], [56, 8], [8, 56], [56, 56], [28, 32], [36, 32]]) {
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
  noise(ctx, 64, 0.4, tint[0] - 40, tint[0] + 20);
  // rust streaks
  for (let i = 0; i < 4; i++) {
    const x = Math.random() * 64;
    ctx.fillStyle = `rgba(110,60,30,${0.15 + Math.random() * 0.2})`;
    ctx.fillRect(x, Math.random() * 40, 2, 10 + Math.random() * 20);
  }
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

export function sandbagTexture(): THREE.Texture {
  const key = 'sandbag';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(32);
  ctx.fillStyle = '#6e6350';
  ctx.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 32;
    const y = Math.random() * 32;
    ctx.fillStyle = Math.random() < 0.5 ? '#7a6e58' : '#5d5343';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + Math.random() * 3, 2.5 + Math.random() * 2, Math.random() * 3, 0, 7);
    ctx.fill();
  }
  noise(ctx, 32, 0.4, 50, 110);
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

// Long-grain lumber with inset nails and a worn civil-defense paint band.
export function boardTexture(variant:number){
  const key='board-'+variant;
  const cached=texCache.get(key);
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=32;
  const c=canvas.getContext('2d')!;
  let state=317+variant;
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  c.fillStyle=['#ae8055','#a08065','#976742'][variant];
  c.fillRect(0,0,512,32);
  for(let i=0;i<410;i++){
    c.fillStyle=i%3?'#36190931':'#fff4c83a';
    const x=rand()*560-48,y=rand()*32;
    c.beginPath();
    c.moveTo(x,y);
    c.lineTo(x+rand()*135,y+rand()*2-1);
    c.lineTo(x+8,y+rand()*1.6);
    c.fill();
  }
  for(let i=0;i<5;i++){
    const x=40+rand()*430,y=4+rand()*24;
    for(let r=6;r>0;r--){
      c.beginPath();
      c.ellipse(x,y,r*2.5,r*.66,0,0,Math.PI*2);
      c.strokeStyle='#381a1070';
      c.stroke();
    }
    c.fillStyle='#32190db0';
    c.fillRect(x-4,y-1,8,2);
    c.fillRect(x,y,rand()*68,1);
  }
  c.fillStyle='#39211288';
  c.fillRect(0,30,512,2);
  c.fillRect(0,0,512,1);
  const tex=finish(canvas);
  texCache.set(key,tex);
  return tex;
}

export function woodTexture(): THREE.Texture {
  const key = 'wood';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(32);
  ctx.fillStyle = '#504438';
  ctx.fillRect(0, 0, 32, 32);
  for (let i = 0; i < 32; i += 2) {
    ctx.fillStyle = Math.random() < 0.5 ? '#5a4d3e' : '#453b30';
    ctx.fillRect(0, i, 32, 2);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = 'rgba(35,25,15,0.4)';
    ctx.fillRect(Math.random() * 30, Math.random() * 30, 3, 1);
  }
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

export function asphaltTexture(): THREE.Texture {
  const key = 'asphalt';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = '#373b39';
  ctx.fillRect(0, 0, 64, 64);
  noise(ctx, 64, 1.2, 20, 60);
  for(let i=0;i<40;i++){
    ctx.fillStyle=i%3?'#181b1a42':'#89999d33';
    ctx.fillRect(Math.random()*62,Math.random()*62,2+Math.random()*9,1);
  }
  // painted lines
  ctx.strokeStyle = 'rgba(180,170,120,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(64, 32);
  ctx.stroke();
  const tex = finish(c, 1);
  tex.repeat.set(44,44);
  texCache.set(key, tex);
  return tex;
}

export function floorTileTexture(): THREE.Texture {
  const key = 'floortile';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = '#3d4245';
  ctx.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 4; x++) {
    for (let y = 0; y < 4; y++) {
      const v = ((x+y)%2?71:106) + Math.floor(Math.random()*15);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 5})`;
      ctx.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
    }
  }
  for(let i=0;i<80;i++){
    ctx.fillStyle='#4228144c';
    ctx.fillRect(Math.random()*64,Math.floor(Math.random()*4)*16,1+Math.random()*4,Math.random()*4);
  }
  noise(ctx, 64, 0.5, 30, 80);
  const tex = finish(c);
  texCache.set(key, tex);
  return tex;
}

export function bloodDecalTexture(): THREE.Texture {
  const key = 'blood';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(120,10,12,0.85)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(20 + Math.random() * 24, 20 + Math.random() * 24, 4 + Math.random() * 10, 3 + Math.random() * 7, Math.random() * 3, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = 'rgba(90,5,8,0.9)';
    ctx.fillRect(Math.random() * 64, Math.random() * 64, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

export function glowTexture(color: string): THREE.Texture {
  const key = `glow-${color}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}