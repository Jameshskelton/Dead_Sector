import * as THREE from 'three';
import type {GraphicsPreset,Settings} from '../core/Settings';

const lines={low:270,medium:360,high:480,ultra:640};

// Adjust only the world buffer. HUD and output raster never move on a quality change.
export class RasterBudget {
  scale=1;
  private elapsed=0;
  private frames=0;
  private healthy=0;

  sample(dt:number){
    if(dt<=0 || dt>0.15) return false;
    this.elapsed+=dt;
    this.frames++;
    if(this.elapsed<2) return false;
    const fps=this.frames/this.elapsed;
    this.frames=this.elapsed=0;
    const old=this.scale;
    if(fps<48) this.scale=Math.max(0.625,this.scale-0.125);
    this.healthy=fps>57 ? this.healthy+1 : 0;
    if(this.healthy>=3){
      this.scale=Math.min(1,this.scale+0.125);
      this.healthy=0;
    }
    return old!==this.scale;
  }

  size(w:number,h:number,preset:GraphicsPreset){
    const ratio=Math.min(1,lines[preset]*this.scale/Math.max(1,h),1440/Math.max(w,1));
    return [Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio))];
  }
}

const fragmentShader=`
uniform sampler2D source;
uniform vec2 texel;
uniform float tick, grain, distortion, injury, glow;
varying vec2 vUv;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
void main(){
  vec2 p=vUv*2.-1.;
  float edge=dot(p,p);
  // The optic axis stays fixed at the center of the crosshair.
  vec2 uv=.5+.5*p*(1.-.019*edge*distortion);
  float row=floor(uv.y/texel.y);
  uv.x+=distortion*texel.x*edge*(hash(vec2(row,tick))-.5)*.78;
  vec2 fringe=texel*p*edge*distortion*.88;
  vec3 c=texture2D(source,uv).rgb;
  if(distortion>0.){
    c.r=texture2D(source,uv+fringe).r;
    c.b=texture2D(source,uv-fringe).b;
  }
  if(glow>0.){
    vec2 d=texel*2.;
    vec3 halo=texture2D(source,uv+d).rgb+texture2D(source,uv-d).rgb+
      texture2D(source,uv+vec2(d.x,-d.y)).rgb+texture2D(source,uv+vec2(-d.x,d.y)).rgb;
    c+=max(halo*.25-.24,0.)*.21;
  }
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,.82);
  c=c*vec3(1.09,1.025,.865)+vec3(.003,.009,.009)*(1.-l);
  c*=1.-smoothstep(.17,2.,edge)*(.46+.22*injury);
  c.r+=injury*.075*edge;
  vec3 rgb=linearToOutputTexel(vec4(max(c,0.),1.)).rgb;
  vec2 cell=floor(uv/texel);
  float noise=hash(cell+tick*vec2(17.,31.))-.5;
  float stipple=fract(dot(cell,vec2(.25,.625)))-.5;
  rgb= floor(rgb*31.+.5+stipple*.82)/31.;
  rgb+=grain*noise*(.086-.038*l);
  rgb*=1.-distortion*.046*mod(row,2.);
  gl_FragColor=vec4(rgb,1.);
}`;

export class Signal {
  readonly buffer=new THREE.WebGLRenderTarget(1,1,{
    magFilter:THREE.NearestFilter,minFilter:THREE.NearestFilter,colorSpace:THREE.SRGBColorSpace,
    generateMipmaps:false,stencilBuffer:false
  });
  private budget=new RasterBudget();
  private view=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  private uniforms={
    source:{value:this.buffer.texture},texel:{value:new THREE.Vector2()},
    tick:{value:0},grain:{value:1},distortion:{value:1},injury:{value:0},glow:{value:1}
  };
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:this.uniforms,fragmentShader,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
  }));
  private clock=0;
  private preset?:GraphicsPreset;
  constructor(){
    this.quad.frustumCulled=false;
    this.view.add(this.quad);
  }
  resize(w:number,h:number,preset:GraphicsPreset){
    if(this.preset!==preset) this.budget=new RasterBudget();
    this.preset=preset;
    const [width,height]=this.budget.size(w,h,preset);
    this.buffer.setSize(width,height);
    this.uniforms.texel.value.set(1/width,1/height);
  }
  draw(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.Camera,settings:Settings,dt:number,health:number){
    if(this.budget.sample(dt)) this.resize(window.innerWidth,window.innerHeight,settings.graphics);
    this.clock+=dt;
    const u=this.uniforms;
    u.tick.value=settings.reducedMotion||settings.reducedFlashes?0:Math.floor(this.clock*18)%4096;
    u.grain.value=Number(settings.filmGrain);
    u.distortion.value=Number(settings.distortion && !settings.reducedMotion);
    u.injury.value=THREE.MathUtils.clamp(1-health*2,0,1);
    u.glow.value=Number(settings.graphics==='high'||settings.graphics==='ultra');
    renderer.info.autoReset=false;
    renderer.info.reset();
    renderer.setRenderTarget(this.buffer);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(this.view,this.camera);
  }
  dispose(){
    this.buffer.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
