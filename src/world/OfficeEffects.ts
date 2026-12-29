import * as T from 'three';
import {randomStream} from '../core/SeededRandom';

// A single transparent point batch for all rising trails. Phase offsets keep
// the smoke rooted at each ember as particles curl into the ceiling lights.
export class OfficeEffects extends T.Group {
  private clock=0;
  // Switch existing fixture and light-pool instances without more GPU lights.
  private circuits=new Map<string,Array<{batch:T.InstancedMesh;index:number;color:number}>>();
  registerFixture(batch:T.InstancedMesh,index:number,x:number,z:number,color:number){
    // The boardroom is the central south suite. The accounts and typing
    // circuits share their respective rows with the adjoining offices.
    const id=z>5 && Math.abs(x)<10 ? 'brk_boardroom' : z<0 ? 'brk_typing' : 'brk_accounts';
    const circuit=this.circuits.get(id)??[];
    circuit.push({batch,index,color});
    this.circuits.set(id,circuit);
  }
  setCircuit(id:string,on:boolean){
    const tint=new T.Color();
    for(const {batch,index,color} of this.circuits.get(id)??[]){
      batch.setColorAt(index,tint.setHex(on?color:0x282529));
      batch.instanceColor!.needsUpdate=true;
    }
  }
  private mist=new T.BufferGeometry();
  private ash:T.Mesh[]=[];
  private plumes=Array.from({length:12},()=>new T.Vector3());
  private shards=new T.InstancedMesh(new T.TetrahedronGeometry(1),new T.MeshPhongMaterial({
    color:0xb2ebea,transparent:true,opacity:.67,depthWrite:false,shininess:100,specular:0xffffff
  }),240);
  private bits=Array.from({length:240},()=>({part:new T.Object3D(),v:new T.Vector3(),life:0}));
  private next=0;
  constructor(){
    super();
    const a=new T.BufferAttribute(new Float32Array(this.plumes.length*18*3),3);
    this.mist.setAttribute('position',a);
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying float age;
      void main(){
        age=position.y-.87;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp((19.+age*48.)/max(.15,-p.z),1.,160.);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader:`varying float age;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.71,.75,.77,(1.-smoothstep(0.,.5,r))*.26*(1.-smoothstep(.18,1.68,age)));
      }`
    });
    const smoke=new T.Points(this.mist,mat);
    smoke.frustumCulled=this.shards.frustumCulled=false;
    this.shards.count=0;
    this.add(smoke,this.shards);
  }
  register(ember:T.Mesh){ember.name='ember';this.ash.push(ember);}
  reset(seed:number){
    const rng=randomStream(seed^1966);
    this.next=this.shards.count=this.clock=0;
    for(const b of this.bits)b.life=0;
    const choices=this.ash.slice();
    for(const m of choices)m.visible=false;
    const n=Math.min(choices.length,this.plumes.length);
    for(let i=0;i<n;i++){
      const [m]=choices.splice(Math.floor(rng()*choices.length),1);
      m.visible=true;
      m.getWorldPosition(this.plumes[i]);
    }
    this.mist.setDrawRange(0,n*18);
    this.update(0,false);
  }
  shatter(x:number,z:number){
    for(let i=0;i<80;i++){
      const b=this.bits[this.next++%this.bits.length];
      b.life=2.2+Math.random();
      b.part.position.set(x+Math.random()*2.9-1.45,.2+Math.random()*2.5,z);
      b.part.scale.set(.03+Math.random()*.12,.008,.06+Math.random()*.17);
      b.v.set(Math.random()*3-1.5,Math.random()*2,Math.random()*5-2.5);
    }
  }
  update(dt:number,steady:boolean){
    if(!dt && this.clock>0)return;
    this.clock+=dt*(steady?.25:1);
    const a=this.mist.getAttribute('position');
    for(let i=0;i<this.mist.drawRange.count;i++){
      const p=this.plumes[Math.floor(i/18)],h=((i%18+this.clock*3.4)%18)/10;
      a.setXYZ(i,p.x+h*(.09+.085*Math.sin(5*h+this.clock+p.z)),p.y+h,p.z+h*.1*Math.sin(7*h+this.clock+p.x));
    }
    a.needsUpdate=true;
    if(!this.next&&!this.shards.count)return;
    let n=0;
    for(const b of this.bits){
      if(b.life<=0)continue;
      b.life-=dt;
      const o=b.part;
      b.v.y-=12*dt;
      o.position.addScaledVector(b.v,dt);
      if(o.position.y<.022){o.position.y=.022;b.v.multiplyScalar(.38);b.v.y*=-1;o.rotation.set(0,b.life,0);}
      else {o.rotation.x+=dt*8;o.rotation.z+=dt*4;}
      if(b.life<.3)o.scale.multiplyScalar(Math.exp(-dt*14));
      o.updateMatrix();
      this.shards.setMatrixAt(n++,o.matrix);
    }
    this.shards.count=n;
    if(!n)this.next=0;
    if(n)this.shards.instanceMatrix.needsUpdate=true;
  }
}
