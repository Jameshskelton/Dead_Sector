import {inMercy} from '../world/Elevation';
import * as THREE from 'three';

export type Roof = readonly [number, number, number, number];

export function stormLevel(wave: number, seconds: number): number {
  return THREE.MathUtils.smoothstep(Math.max((wave - 1) / 8, seconds / 420), 0, 1);
}

const dusk = new THREE.Color(0x606469);
const night = new THREE.Color(0x10191c);
const sunset = new THREE.Color(0xbac2cf);
const moonlight = new THREE.Color(0x94abb0);
const overcast = new THREE.Color(0x78878a);
const midnight = new THREE.Color(0x34454d);

export class Storm {
  readonly lamp = new THREE.SpotLight(0xfff4df, 0, 30, 0.37, 0.75, 1.55);
  private rain = new THREE.BufferAttribute(new Float32Array(1800 * 6), 3);
  private streaks = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', this.rain),
    new THREE.LineBasicMaterial({ color: 0xc7e4ff, transparent: true, opacity: 0.25, depthWrite: false })
  );
  private sky = new THREE.Mesh(new THREE.SphereGeometry(155, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { wind:{value:0}, horizon: {value: new THREE.Color()}, zenith: {value: new THREE.Color()} },
      vertexShader: `varying vec3 direction;
        void main() {
          direction = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `varying vec3 direction;
        uniform vec3 horizon, zenith;
        uniform float wind;
        float cloud(vec2 p){
          vec2 f=fract(p), i=floor(p);
          f=f*f*(3.-2.*f);
          vec4 r=fract(sin(dot(i,vec2(17.,59.))+vec4(0.,17.,59.,76.))*4375.);
          return mix(mix(r.x,r.y,f.x),mix(r.z,r.w,f.x),f.y);
        }
        void main() {
          float h = max(0., normalize(direction).y);
          vec3 n=normalize(direction);
          vec2 coord=n.xz/(h+.17)*3.+vec2(wind*.024,0.);
          float bank=cloud(coord)*.58+cloud(coord*2.4)*.28+cloud(coord*6.)*.14;
          float radius=distance(n,normalize(vec3(-.36,.39,-1.)));
          vec3 sky=mix(horizon,zenith,1.-exp(-4.*h));
          float lunar=cloud(n.xz*96.)*.22+cloud(n.xz*35.)*.34+.41;
          float disc=lunar*(1.-smoothstep(.044,.046,radius));
          sky+=vec3(.76,.81,.84)*(.21*exp(-radius*9.)+disc);
          sky=mix(sky,horizon*.48,smoothstep(.28,.78,bank)*smoothstep(0.,.19,h));
          gl_FragColor=vec4(sky,1.);
          #include <colorspace_fragment>
        }`
    }));
  private elapsed = 0;
  private level = 0;
  private enabled = false;
  private density = 0.016;

  constructor(private scene: THREE.Scene, private camera: THREE.Camera,
    private sun: THREE.DirectionalLight, private fill: THREE.HemisphereLight,
    private roofs: Roof[], private indoors=false) {
    // Outdoor maps share a mutable sky color from the very first menu frame.
    if(!indoors)scene.background ??= dusk.clone();
    this.lamp.name = 'flashlight';
    this.lamp.position.set(0.09, -0.05, -0.65);
    this.lamp.target.position.set(0, 0, -10);
    this.lamp.shadow.mapSize.set(512, 512);
    this.lamp.shadow.camera.near = 0.12;
    this.lamp.shadow.normalBias = 0.014;
    this.lamp.shadow.bias = -.00018;
    this.lamp.shadow.camera.far = this.lamp.distance;
    this.lamp.penumbra = .71;
    // A chipped reflector and faint concentric spill share one shadow pass.
    const pixels=new Uint8Array(64*64*4);
    for(let i=0;i<4096;i++){
      const x=(i%64-31.5)/32,y=(Math.floor(i/64)-31.5)/32;
      const radius=Math.hypot(x,y);
      const rim=Math.exp(-((radius-.48)**2)*170);
      const notch= x<-.21 && Math.abs(y-.38*x)<.041 ? .76 : 1;
      const v=Math.round((158+79*Math.exp(-radius*radius*11)+31*rim)*notch);
      pixels.set([v,v,Math.round(v*.94),255],4*i);
    }
    this.lamp.map=new THREE.DataTexture(pixels,64,64);
    this.lamp.map.magFilter=THREE.LinearFilter;
    this.lamp.map.needsUpdate=true;
    camera.add(this.lamp, this.lamp.target);
    this.streaks.frustumCulled = false;
    this.rain.setUsage(THREE.DynamicDrawUsage);
    this.sky.renderOrder = -1;
    if(!indoors)scene.add(this.sky, this.streaks);
    this.reset();
  }

  private rainScale=1;
  configure(density: number, shadows: boolean,rainScale=1) {
    this.rainScale=rainScale;
    this.density = density;
    this.lamp.castShadow = shadows;
  }

  reset() {
    this.elapsed = this.level = 0;
    this.enabled = false;
    this.lamp.intensity = 0;
    for (let i = 0; i < this.rain.count; i += 2)
      this.rain.setXYZ(i, Math.random() * 40 - 20, Math.random() * 12, Math.random() * 40 - 20);
  }

  get intensity(){return this.level;}

  get flashlight(){return this.enabled;}

  toggle() { this.enabled = !this.enabled; }

  update(dt: number, wave: number) {
    this.lamp.shadow.autoUpdate=this.enabled||this.lamp.shadow.map===null;
    if(this.indoors){
      const fog=this.scene.fog as THREE.FogExp2;
      fog.color.setHex(0xf3ddc0);
      fog.density=.012;
      this.sun.position.set(-16,54,12);
      this.sun.color.setHex(0xfff1da);
      this.sun.intensity=1.15;
      this.fill.color.setHex(0xf5eee3);
      this.fill.groundColor.setHex(0xbc9c83);
      this.fill.intensity=1.1;
      this.lamp.intensity=THREE.MathUtils.damp(this.lamp.intensity,this.enabled?43:0,28,dt);
      return;
    }
    this.elapsed += dt;
    this.sky.material.uniforms.wind.value=this.elapsed;
    this.level = THREE.MathUtils.damp(this.level, stormLevel(wave, this.elapsed), 0.35, dt);
    const t = this.level;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerpColors(dusk, night, t);
    (this.scene.background as THREE.Color).copy(fog.color);
    this.sky.position.copy(this.camera.position);
    this.sky.material.uniforms.horizon.value.copy(fog.color);
    this.sky.material.uniforms.zenith.value.setHex(0x465c75).lerp(night, t).multiplyScalar(1 - t * 0.78);
    fog.density = this.density * .64 + 0.0035 + t * 0.0065;
    this.sun.color.lerpColors(sunset, moonlight, t);
    this.sun.intensity = 1.65 - t * 1.05;
    this.fill.color.lerpColors(overcast, midnight, t);
    this.fill.intensity = .96 - .41 * t;
    this.lamp.intensity = THREE.MathUtils.damp(this.lamp.intensity, this.enabled ? 110 : 0, 32, dt);
    if (!this.enabled && this.lamp.intensity < 0.01) this.lamp.intensity = 0;


    // Wrap the volume around the viewer without dragging falling drops along with them.
    const eye = this.camera.position;
    const ward=inMercy(eye.x);
    this.streaks.visible=!ward||eye.z<=-32;
    if(!this.streaks.visible)return;
    const data = this.rain.array;
    const count = Math.floor((700 + t * 1100)*this.rainScale);
    this.streaks.geometry.setDrawRange(0, count * 2);
    for (let i = 0; i < count * 6; i += 6) {
      let x = data[i] + dt * (1 + t * 2);
      let y = data[i + 1] - dt * (10 + t * 5);
      let z = data[i + 2];
      const base=ward?12:0;
      while (y < base) y += 12;
      if (Math.abs(x - eye.x) > 20) x -= Math.round((x - eye.x) / 40) * 40;
      if (Math.abs(z - eye.z) > 20) z -= Math.round((z - eye.z) / 40) * 40;
      let length = 0.23 + t * 0.14;
      if(ward&&z>-32)length=0;
      if (y < 3.7) {
        for (const [left, top, right, bottom] of this.roofs)
          if (x >= left && x <= right && z >= top && z <= bottom) { length = 0; break; }
      }
      this.rain.setXYZ(i / 3, x, y, z);
      this.rain.setXYZ(i / 3 + 1, x - length * 0.16, y + length, z);
    }
    this.rain.needsUpdate = true;
  }
}
