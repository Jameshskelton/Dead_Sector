import * as THREE from 'three';
import type {GraphicsPreset} from '../core/Settings';

export interface EmergencySpot {
  x: number;
  y: number;
  z: number;
  /** Yaw of the wall plate. The light and cone stay vertical. */
  rot?: number;
  /** Distance from fixture to the floor of the visible shaft. */
  drop?: number;
}

const RED = 0xff3b21;
const housingGeometry = new THREE.BoxGeometry(.42, .32, .12);
const guardGeometry = new THREE.BoxGeometry(.51, .038, .17);
const lensGeometry = new THREE.BoxGeometry(.33, .19, .026);
const shaftGeometry = new THREE.ConeGeometry(.92, 2.7, 18, 1, true);
shaftGeometry.translate(0, -1.35, 0);

const shaftMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: {
    tint: {value: new THREE.Color(RED)},
    strength: {value: .25},
    time: {value: 0},
  },
  vertexShader: `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vView;
    void main(){
      vUv=uv;
      vec4 world=modelMatrix*vec4(position,1.);
      vNormal=normalize(mat3(modelMatrix)*normal);
      vView=normalize(cameraPosition-world.xyz);
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
  fragmentShader: `
    uniform vec3 tint;
    uniform float strength,time;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vView;
    float hash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    void main(){
      // The cone is brightest at the fixture and breaks up slowly toward the floor.
      float lengthFade=pow(clamp(vUv.y,0.,1.),1.35);
      float edge=pow(1.-abs(dot(normalize(vNormal),normalize(vView))),1.1);
      float grain=hash(floor(vUv*vec2(22.,34.)+vec2(time*1.7,time*.8)));
      float a=(.025+.15*edge)*lengthFade*(.82+.18*grain)*strength;
      gl_FragColor=vec4(tint*(.72+.28*lengthFade),a);
    }`,
});

interface Lamp {
  light: THREE.PointLight;
  shaft: THREE.Mesh;
  halo: THREE.Sprite;
  phase: number;
}

function haloTexture(){
  const size=64, data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const d=Math.hypot(x-31.5,y-31.5)/32;
    const a=Math.max(0,1-d)**2.6;
    const i=(y*size+x)*4;
    data.set([255,244,226,Math.round(224*a)],i);
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// A small, intentional emergency circuit. The fixtures stay visible at every
// quality level; only the volumetric shaft is folded away on low/medium.
export class EmergencyLighting extends THREE.Group {
  private lamps: Lamp[] = [];
  private lens = new THREE.MeshBasicMaterial({color: RED, toneMapped: false});
  private housing = new THREE.MeshStandardMaterial({
    color: 0x252b29, roughness: .58, metalness: .42,
  });
  private guard = new THREE.MeshStandardMaterial({
    color: 0x111514, roughness: .64, metalness: .55,
  });
  private haloMaterial = new THREE.SpriteMaterial({
    map: haloTexture(), color: RED, transparent: true, opacity: .2,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  private level = 0;
  private quality: GraphicsPreset = 'high';
  private clock = 0;

  constructor(spots: EmergencySpot[]) {
    super();
    this.name = 'Emergency circuit';
    const housings = new THREE.InstancedMesh(housingGeometry, this.housing, spots.length);
    const guards = new THREE.InstancedMesh(guardGeometry, this.guard, spots.length * 2);
    const lenses = new THREE.InstancedMesh(lensGeometry, this.lens, spots.length);
    const stamp = new THREE.Object3D();
    spots.forEach((spot, i) => {
      stamp.position.set(spot.x, spot.y, spot.z);
      stamp.rotation.set(0, spot.rot ?? 0, 0);
      stamp.scale.setScalar(1);
      stamp.updateMatrix();
      housings.setMatrixAt(i, stamp.matrix);

      stamp.position.y += .145;
      stamp.updateMatrix();
      guards.setMatrixAt(i * 2, stamp.matrix);
      stamp.position.y -= .29;
      stamp.updateMatrix();
      guards.setMatrixAt(i * 2 + 1, stamp.matrix);

      stamp.position.set(spot.x, spot.y, spot.z);
      stamp.updateMatrix();
      lenses.setMatrixAt(i, stamp.matrix);

      const light = new THREE.PointLight(RED, 5, 6.4, 1.85);
      light.position.set(spot.x, spot.y - .1, spot.z);
      light.userData.emergency = true;
      const shaft = new THREE.Mesh(shaftGeometry, shaftMaterial);
      shaft.position.set(spot.x, spot.y - .16, spot.z);
      shaft.scale.y = (spot.drop ?? 2.55) / 2.7;
      shaft.visible = false;
      const halo = new THREE.Sprite(this.haloMaterial);
      halo.position.set(spot.x, spot.y, spot.z + .08);
      halo.scale.setScalar(1.05);
      this.add(light, shaft, halo);
      this.lamps.push({light, shaft, halo, phase: i * 1.73});
    });
    housings.castShadow = guards.castShadow = true;
    this.add(housings, guards, lenses);
  }

  setQuality(preset: GraphicsPreset): void {
    this.quality = preset;
    const detailed = preset === 'high' || preset === 'ultra';
    for (const lamp of this.lamps) lamp.shaft.visible = detailed;
  }

  get intensity(): number {
    return this.level;
  }

  /** target: 0 powered and quiet, 1 full emergency. */
  update(dt: number, target: number, reducedFlashes: boolean): void {
    this.clock += dt;
    this.level = THREE.MathUtils.damp(this.level, THREE.MathUtils.clamp(target, 0, 1), 3.4, dt);
    const flicker = reducedFlashes ? .92 : .86 + .1 * Math.sin(this.clock * 2.35) + .04 * Math.sin(this.clock * 7.1);
    const power = .16 + .84 * this.level;
    const lensPower = Math.min(1.45, .25 + this.level * 1.15);
    this.lens.color.setHex(RED).multiplyScalar(lensPower);
    this.haloMaterial.opacity = .13 + this.level * .52;
    for (const lamp of this.lamps) {
      const localPulse = reducedFlashes ? 1 : .93 + .07 * Math.sin(this.clock * 3.1 + lamp.phase);
      lamp.light.intensity = power * 42 * localPulse;
      lamp.halo.scale.setScalar(.88 + .28 * this.level);
      lamp.shaft.visible = (this.quality === 'high' || this.quality === 'ultra') && this.level > .08;
    }
    shaftMaterial.uniforms.strength.value = this.level * flicker * .95;
    shaftMaterial.uniforms.time.value = this.clock;
  }
}
