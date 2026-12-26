import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function loadCourtyard(scene:T.Scene){
  const path=new URL('art/',document.baseURI).href;
  const textures=new T.TextureLoader().setPath(path);
  const names=['apron','masonry','enamel','zinc','fabric','porcelain','parquet','tread'];
  const [model,sectors,...maps]=await Promise.all([
    new GLTFLoader().loadAsync(path+'court.glb'),
    new GLTFLoader().loadAsync(path+'sectors.glb'),
    ...names.map(name=>textures.loadAsync(name+'.png'))
  ] as const);
  const surfaces=Object.fromEntries(names.map((key,i)=>[key,maps[i]]));
  const [apron]=maps;
  for(const tex of maps){
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    if(tex!==apron) tex.wrapS=tex.wrapT=T.RepeatWrapping;
  }
  const slab=scene.getObjectByName('Apron') as T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  slab.material.map=apron;
  slab.material.roughnessMap=apron;
  slab.material.roughness=.94;
  slab.material.bumpMap=apron;
  slab.material.bumpScale=.042;
  slab.material.needsUpdate=true;
  const fixtures=new T.MeshBasicMaterial({vertexColors:true});
  model.scene.add(sectors.scene);
  model.scene.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    const mat=node.material as T.MeshStandardMaterial;
    if(mat.name==='lamp'){
      // Vertex colors carry individual amber, red and green light temperatures.
      node.material=fixtures;
    }else if(mat.name==='glass'){
      mat.roughness=.18;
      mat.metalness=.04;
      node.receiveShadow=true;
    }else{
      mat.map=surfaces[mat.name];
      // One authored source per finish so masonry, enamel and metal catch
      // the emergency light differently instead of sharing a flat response.
      const finish={
        masonry:[.95,.005], enamel:[.72,.06], zinc:[.57,.24],
        tread:[.66,.16], fabric:[.96,0], porcelain:[.46,.03], parquet:[.73,0],
      }[mat.name]??[.84,0];
      if(mat.name==='masonry'||mat.name==='zinc'){
        mat.bumpMap=surfaces[mat.name];
        mat.bumpScale=mat.name==='masonry'?.065:.032;
      }
      mat.roughness=finish[0];
      mat.metalness=finish[1];
      node.castShadow=node.receiveShadow=true;
    }
  });
  scene.add(model.scene);

  // Local practicals compete for the same bounded light pool as the courtyard.
  const practicals:{light:T.PointLight,power:number}[]=[];
  for(const [x,y,z,color,power] of [
    [30,2.18,-17,0xff7852,6],[26,2.13,-27,0x80ffde,7],
    [34,1.95,-4,0x65ebf4,8],[33,1.83,5,0x70cce4,6],
    [-33,2.48,-6,0xff8f58,8],[-19,2.71,6,0xff5435,9],
    [0,2.35,28,0xf4bb66,11],[-24.5,2.36,16,0xafff81,5],
    [-29,3.61,-20,0xffaa4a,26],[-35,3.61,-16,0xff833e,14],
    [40,3,-32,0xff4837,10],[24,-1.65,34.1,0xff4930,4],
    [14,-1.35,34.2,0x47f9db,5],[-19,-1.28,34.2,0xe7652e,5],
    [6,2.85,-25,0xffa45a,12],[6,2.85,-17,0xffa45a,9]
  ]){
    const light=new T.PointLight(color,power*2.2,8);
    light.position.set(x,y,z);
    scene.add(light);
    practicals.push({light,power:power*2.2});
  }
  const spill=new T.PointLight(0x83e3da,26,8);
  spill.position.set(10.94,2.76,0);
  const flare=new T.PointLight(0xff5b19,18,7);
  flare.position.set(5.98,2.82,-4.68);
  scene.add(spill,flare);

  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d')!;
  const fade=ctx.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'white');
  fade.addColorStop(.45,'rgba(255,255,255,.51)');
  fade.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=fade;
  ctx.fillRect(0,0,96,96);
  const map=new T.CanvasTexture(canvas);
  const wisps=Array.from({length:12},(_,i)=>{
    const ember=i<4;
    const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,
      blending:ember?T.AdditiveBlending:T.NormalBlending,color:ember?0xff711f:0x17191a}));
    scene.add(sprite);
    return sprite;
  });
  let clock=0;
  return (dt:number,steady:boolean,dim:boolean,blackout:number,online:boolean)=>{
    if(!steady)clock+=dt;
    const voltage=(online?1.35:1)*(1-.92*blackout);
    for(const {light,power} of practicals)light.intensity=power*voltage;
    fixtures.color.setScalar(.14+.63*voltage);
    spill.intensity=26*(1-blackout);
    flare.intensity=dim?8:18+2.1*Math.sin(clock*9)+1.4*Math.sin(clock*17);
    wisps.forEach((sprite,i)=>{
      const ember=i<4;
      const u=(clock*(ember ? .79 : .23)+i*.381966)%1;
      const size=ember ? .58-.25*u : .56+2.1*u;
      sprite.position.set(6.18+.25*Math.sin(i*7+u*3)+u*u*(ember ? .1 : 1.58),
        2.76+u*(ember ? .74 : 3.9),-5.04+.22*Math.cos(i*4+u));
      sprite.scale.set(size,size*(ember?1.86:1.2),1);
      sprite.material.opacity=Math.sin(Math.PI*u)*(ember?(dim ? .32 : .96):.49);
    });
  };
}
