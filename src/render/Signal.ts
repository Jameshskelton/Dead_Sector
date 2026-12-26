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
uniform sampler2D sceneDepth;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
uniform vec3 fogColor;
uniform vec2 texel;
uniform float tick, grain, distortion, injury, glow, office, focus, exposure;
uniform float stress, deck;
uniform float fogDensity, fogHeight, fogTime, atmosphere;
varying vec2 vUv;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float valueNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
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
  vec3 mist=vec3(0.);
  float veil=0.;
  // Depth-aware, low-lying atmosphere. Height and two noise scales keep the
  // haze out of the upper frame and stop it reading as a flat screen filter.
  float depth=texture2D(sceneDepth,uv).x;
  if(depth<.9999){
    vec4 eye=inverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
    eye/=eye.w;
    float distance=length(eye.xyz);
    vec3 world=(cameraWorld*eye).xyz;
    float height=max(world.y-deck,.0);
    vec2 drift=world.xz*.115+vec2(fogTime*.009,fogTime*.004);
    float broad=valueNoise(drift);
    float fine=valueNoise(drift*2.7+vec2(5.3,17.1));
    float ground=exp(-height*max(.04,fogHeight));
    float bank=(.34+.66*ground)*(.66+.34*broad)*(.86+.14*fine);
    float amount=(1.-exp(-distance*fogDensity*1.15))*bank*atmosphere;
    // Head-height light shafts break up distant silhouettes on each deck.
    float shaft=smoothstep(.55,.95,broad)*smoothstep(3.,19.,distance);
    veil=clamp(amount*(1.+shaft*.58),.0,.76);
    mist=fogColor+vec3(.018,.032,.027)*shaft*(1.-office);
  }

  if(glow>0.){
    // Share the four samples between restrained sharpening and highlight bleed.
    vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
    vec3 mean=.25*(texture2D(source,uv+dx).rgb+texture2D(source,uv-dx).rgb+
                    texture2D(source,uv+dy).rgb+texture2D(source,uv-dy).rgb);
    c+=clamp((c-mean)*.23,vec3(-.025),vec3(.042));
    c+=max(mean-.52,0.)*mix(.13,.045,office);
  }
  c=mix(c,mist,veil);
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,mix(.80,.96,office));
  vec3 cold=c*mix(vec3(.90,1.015,1.075),vec3(1.085,1.02,.89),smoothstep(.038,.52,l));
  vec3 cream=c*vec3(1.035,1.,.943);
  c=mix(cold,cream,office)+vec3(.004,.008,.005)*(1.-l);
  c*=exposure*(1.-smoothstep(.17,2.,edge)*(mix(.49,.25,office)+.22*injury));
  c.r+=injury*.075*edge;
  // Pull color from the periphery under stress, retaining sight contrast.
  float rim=smoothstep(.25,1.6,edge)*stress*(1.-focus*.85);
  c=mix(c,vec3(dot(c,vec3(.28,.59,.13)))*vec3(.77,.91,.84),rim*.48);
  // Warm halation around sodium lights and blood-red warning lamps.
  c+=vec3(.038,.007,.002)*max(0.,c.r-c.b)*glow*(1.-office);

  // Gentle filmic shoulder and a cool-to-warm industrial grade before the
  // five-bit world palette. The HUD is never routed through this pass.
  vec3 shaped=c*c*(3.-2.*c);
  c=mix(c,shaped,mix(.13,.06,office));
  c.r+=smoothstep(.54,.9,l)*.018;
  c.g+=smoothstep(.42,.85,l)*.006;

  vec3 rgb=linearToOutputTexel(vec4(max(c,0.),1.)).rgb;
  vec2 cell=floor(uv/texel);
  float noise=hash(cell+tick*vec2(17.,31.))-.5;
  float chroma=hash(cell*1.31+tick*vec2(7.,43.))-.5;
  // Fixed 4x4 ordered dither locked to the source raster, even when grain is off.
  vec2 a=mod(cell,2.),b=mod(floor(cell*.5),2.);
  float stipple=(4.*(2.*mod(a.x+a.y,2.)+a.y)+2.*mod(b.x+b.y,2.)+b.y-7.5)/16.;
  rgb= floor(rgb*31.+.5+stipple*.82)/31.;
  float grainAmount=grain*(.064-.032*l)*(1.-.78*focus*(1.-smoothstep(.02,.36,edge)));
  rgb+=grainAmount*noise*vec3(.92,1.,1.04);
  rgb+=grainAmount*.18*chroma*vec3(.9,.98,1.08);
  rgb*=1.-distortion*.042*mod(row,2.);
  gl_FragColor=vec4(rgb,1.);
}`;

export class Signal {
  readonly depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedShortType);
  readonly buffer=new THREE.WebGLRenderTarget(1,1,{
    magFilter:THREE.NearestFilter,minFilter:THREE.NearestFilter,colorSpace:THREE.SRGBColorSpace,
    generateMipmaps:false,stencilBuffer:false,depthTexture:this.depthTexture
  });
  private budget=new RasterBudget();
  private view=new THREE.Scene();
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  private uniforms={
    stress:{value:0},deck:{value:0},office:{value:0},focus:{value:0},exposure:{value:1},
    source:{value:this.buffer.texture},sceneDepth:{value:this.depthTexture},
    inverseProjection:{value:new THREE.Matrix4()},cameraWorld:{value:new THREE.Matrix4()},
    fogColor:{value:new THREE.Color(0x0a0d12)},fogDensity:{value:.01},
    fogHeight:{value:.26},fogTime:{value:0},atmosphere:{value:1},
    texel:{value:new THREE.Vector2()},
    tick:{value:0},grain:{value:1},distortion:{value:1},injury:{value:0},glow:{value:1}
  };
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:this.uniforms,fragmentShader,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
  }));
  private clock=0;
  private preset?:GraphicsPreset;
  constructor(){
    this.buffer.depthTexture=this.depthTexture;
    this.depthTexture.format=THREE.DepthFormat;
    this.quad.frustumCulled=false;
    this.view.add(this.quad);
  }

  resize(w:number,h:number,preset:GraphicsPreset){
    if(this.preset!==preset) this.budget=new RasterBudget();
    this.preset=preset;
    const [width,height]=this.budget.size(w,h,preset);
    this.buffer.setSize(width,height);
    this.depthTexture.image.width=width;
    this.depthTexture.image.height=height;
    this.uniforms.texel.value.set(1/width,1/height);
  }

  draw(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.Camera,settings:Settings,dt:number,health:number,office=false,focus=0,stress=0,deck=0){
    if(this.budget.sample(dt)) this.resize(window.innerWidth,window.innerHeight,settings.graphics);
    this.clock+=dt;
    const u=this.uniforms;
    camera.updateMatrixWorld();
    u.stress.value=stress;
    u.deck.value=deck;
    u.office.value=Number(office);
    u.focus.value=focus;
    u.exposure.value=settings.brightness;
    u.tick.value=settings.reducedMotion||settings.reducedFlashes?0:Math.floor(this.clock*18)%4096;
    u.grain.value=Number(settings.filmGrain);
    u.distortion.value=Number(settings.distortion && !settings.reducedMotion);
    u.injury.value=THREE.MathUtils.clamp(1-health*2,0,1);
    u.glow.value=Number(settings.graphics==='high'||settings.graphics==='ultra');
    const fog=scene.fog instanceof THREE.FogExp2?scene.fog:null;
    if(fog)u.fogColor.value.copy(fog.color);
    else u.fogColor.value.setHex(office?0x796b5b:0x0a0d12);
    const presence={low:.38,medium:.68,high:1,ultra:1}[settings.graphics];
    u.fogDensity.value=(fog?.density??.01)*.34*presence;
    u.fogHeight.value=office?.62:.24;
    u.fogTime.value=settings.reducedMotion?0:this.clock;
    u.atmosphere.value=presence;
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.cameraWorld.value.copy(camera.matrixWorld);
    renderer.info.autoReset=false;
    renderer.info.reset();
    renderer.setRenderTarget(this.buffer);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    renderer.render(this.view,this.camera);
  }
  dispose(){
    this.depthTexture.dispose();
    this.buffer.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
