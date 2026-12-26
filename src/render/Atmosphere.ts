import * as THREE from 'three';
import type {GraphicsPreset} from '../core/Settings';

const MAX_MOTES = 320;
const MAX_HAZE = 48;
const RADIUS = 17;
const HAZE_RADIUS = 13.5;

interface Mote {
  x: number;
  y: number;
  z: number;
  drift: number;
  rise: number;
  phase: number;
  size: number;
}

// One camera-local batch of soft dust and ash. This is deliberately sparse:
// the particles reveal depth and practical light without becoming weather.
export class Atmosphere extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private motes: Mote[];
  private positions: Float32Array;
  private hazePositions: Float32Array;
  private hazeSizes: Float32Array;
  private hazeSeeds: Float32Array;
  private haze: THREE.Points;
  private hazeMaterial: THREE.ShaderMaterial;
  private clock = 0;
  private ceiling = 4.1;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_MOTES * 3);
    const seeds = new Float32Array(MAX_MOTES);
    const sizes = new Float32Array(MAX_MOTES);
    const motes: Mote[] = [];
    for (let i = 0; i < MAX_MOTES; i++) {
      positions[i * 3] = (Math.random() - .5) * RADIUS * 2;
      positions[i * 3 + 1] = .25 + Math.random() * 3.4;
      positions[i * 3 + 2] = (Math.random() - .5) * RADIUS * 2;
      seeds[i] = Math.random();
      const large = i % 13 === 0;
      sizes[i] = large ? .07 + Math.random() * .055 : .012 + Math.random() * .038;
      motes.push({
        x: 0, y: 0, z: 0,
        drift: .018 + Math.random() * .05,
        rise: large ? .012 : .028 + Math.random() * .05,
        phase: Math.random() * Math.PI * 2,
        size: sizes[i],
      });
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setDrawRange(0, 180);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        tint: {value: new THREE.Color(0xaebdb6)},
        alpha: {value: .38},
        time: {value: 0},
      },
      vertexShader: `
        attribute float seed;
        attribute float size;
        uniform float time;
        varying float vFade;
        varying float vSeed;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          float distanceFade=(1.-smoothstep(14.,28.,-mv.z))*smoothstep(.25,2.2,-mv.z);
          gl_PointSize=clamp(size*480./max(.4,-mv.z),1.,15.);
          vFade=distanceFade*(.55+.45*sin(time*.55+seed*31.7));
          vSeed=seed;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float alpha;
        varying float vFade;
        varying float vSeed;
        void main(){
          float d=length(gl_PointCoord-.5);
          if(d>.5)discard;
          float soft=1.-smoothstep(.08,.5,d);
          gl_FragColor=vec4(tint,soft*alpha*vFade*(.65+.35*vSeed));
        }`,
    });
    super(geometry, material);
    this.motes = motes;
    this.positions = positions;
    this.frustumCulled = false;
    this.renderOrder = 2;

    // Larger, dimmer cards sit close to the floor and carry low fog. They are
    // camera-local like the dust but move slowly enough to read as standing air.
    const hazeGeo = new THREE.BufferGeometry();
    this.hazePositions = new Float32Array(MAX_HAZE * 3);
    this.hazeSizes = new Float32Array(MAX_HAZE);
    this.hazeSeeds = new Float32Array(MAX_HAZE);
    for (let i = 0; i < MAX_HAZE; i++) {
      this.hazePositions[i * 3] = (Math.random() - .5) * HAZE_RADIUS * 2;
      this.hazePositions[i * 3 + 1] = .08 + Math.random() * .85;
      this.hazePositions[i * 3 + 2] = (Math.random() - .5) * HAZE_RADIUS * 2;
      this.hazeSizes[i] = .24 + Math.random() * .82;
      this.hazeSeeds[i] = Math.random();
    }
    hazeGeo.setAttribute('position', new THREE.BufferAttribute(this.hazePositions, 3).setUsage(THREE.DynamicDrawUsage));
    hazeGeo.setAttribute('size', new THREE.BufferAttribute(this.hazeSizes, 1));
    hazeGeo.setAttribute('seed', new THREE.BufferAttribute(this.hazeSeeds, 1));
    hazeGeo.setDrawRange(0, 28);
    this.hazeMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        tint: {value: new THREE.Color(0x819087)},
        alpha: {value: .13},
        time: {value: 0},
      },
      vertexShader: `
        attribute float size;
        attribute float seed;
        uniform float time;
        varying float vFade;
        varying float vSeed;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          float nearFade=smoothstep(.35,3.,-mv.z);
          float farFade=1.-smoothstep(13.,30.,-mv.z);
          gl_PointSize=clamp(size*(360.+seed*160.)/max(.4,-mv.z),10.,150.);
          vFade=nearFade*farFade*(.72+.28*sin(time*.21+seed*39.));
          vSeed=seed;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float alpha;
        uniform float time;
        varying float vFade;
        varying float vSeed;
        float hash(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=length(p);
          if(d>.5)discard;
          float soft=(1.-smoothstep(.05,.5,d));
          soft*=soft;
          float grain=.72+.28*hash(floor(gl_PointCoord*18.+time*.07+vec2(vSeed*23.)));
          gl_FragColor=vec4(tint,soft*alpha*grain*vFade);
        }`,
    });
    this.haze = new THREE.Points(hazeGeo, this.hazeMaterial);
    this.haze.renderOrder = 1;
    this.haze.frustumCulled = false;
    this.add(this.haze);
  }

  setQuality(preset: GraphicsPreset): void {
    const count = {low: 55, medium: 120, high: 220, ultra: MAX_MOTES}[preset];
    this.geometry.setDrawRange(0, count);
    const haze = {low: 10, medium: 18, high: 30, ultra: MAX_HAZE}[preset];
    this.haze.geometry.setDrawRange(0, haze);
  }

  update(dt: number, camera: THREE.Camera, indoor: boolean, active: boolean): void {
    const step = active ? dt : dt * .2;
    this.clock += step;
    this.material.uniforms.time.value = this.clock;
    this.material.uniforms.alpha.value = indoor ? .22 : .16;
    this.material.uniforms.tint.value.setHex(indoor ? 0xb6c1b6 : 0x97a5a1);
    this.hazeMaterial.uniforms.alpha.value = indoor ? .09 : .145;
    this.hazeMaterial.uniforms.tint.value.setHex(indoor ? 0x9aa59a : 0x788984);
    this.hazeMaterial.uniforms.time.value = this.clock;
    this.ceiling = indoor ? 4.05 : 10;
    const eye = camera.position;
    for (let i = 0; i < Math.min(this.motes.length,this.geometry.drawRange.count); i++) {
      const p = this.motes[i];
      const off = i * 3;
      let x = this.positions[off] + Math.sin(this.clock * .17 + p.phase) * p.drift * step;
      let y = this.positions[off + 1] + p.rise * step;
      let z = this.positions[off + 2] + Math.cos(this.clock * .13 + p.phase * 1.7) * p.drift * step;
      if (y > this.ceiling) y = .16;
      while (x - eye.x > RADIUS) x -= RADIUS * 2;
      while (x - eye.x < -RADIUS) x += RADIUS * 2;
      while (z - eye.z > RADIUS) z -= RADIUS * 2;
      while (z - eye.z < -RADIUS) z += RADIUS * 2;
      this.positions[off] = x;
      this.positions[off + 1] = y;
      this.positions[off + 2] = z;
    }
    for (let i = 0; i < Math.min(MAX_HAZE,this.haze.geometry.drawRange.count); i++) {
      const off = i * 3;
      const phase = this.hazeSeeds[i] * 19.7;
      let x = this.hazePositions[off] + Math.sin(this.clock * .031 + phase) * .006 * step;
      let y = this.hazePositions[off + 1] + Math.sin(this.clock * .043 + phase * .7) * .0015 * step;
      let z = this.hazePositions[off + 2] + Math.cos(this.clock * .027 + phase * 1.3) * .006 * step;
      while (x - eye.x > HAZE_RADIUS) x -= HAZE_RADIUS * 2;
      while (x - eye.x < -HAZE_RADIUS) x += HAZE_RADIUS * 2;
      while (z - eye.z > HAZE_RADIUS) z -= HAZE_RADIUS * 2;
      while (z - eye.z < -HAZE_RADIUS) z += HAZE_RADIUS * 2;
      this.hazePositions[off] = x;
      this.hazePositions[off + 1] = Math.min(this.ceiling, Math.max(.04, y));
      this.hazePositions[off + 2] = z;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.haze.geometry.attributes.position.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.haze.geometry.dispose();
    this.hazeMaterial.dispose();
  }
}
