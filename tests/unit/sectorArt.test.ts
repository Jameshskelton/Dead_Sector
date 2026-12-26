import {readFileSync,existsSync} from 'node:fs';
import {Mesh,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {expect,it} from 'vitest';
import {OUTPOST_13,SECTORS,THRESHOLDS,links} from '../../src/world/MapData';
import {floorAt,lanes} from '../../src/world/Elevation';

const glb=readFileSync('public/art/sectors.glb');
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'');
scene.updateMatrixWorld();

it('ships the area meshes, surface maps and vertex colors used at startup',()=>{
  for(const name of ['Quarters','Ordnance','Dynamo','Infirmary','Virology','Shelter',
    'ConcreteStructure','Isolation','Relay','Garage','Extraction','MotorPool','Transmitter','Waterworks'])
    expect(scene.getObjectByName(name),name).toBeDefined();
  scene.traverse(node=>{
    if(!(node instanceof Mesh))return;
    expect(node.geometry.attributes.color.count).toBe(node.geometry.attributes.position.count);
    const key=node.material.name;
    if(key!=='lamp'&&key!=='glass')expect(existsSync('public/art/'+key+'.png'),key).toBe(true);
  });
});

it('keeps sector identity and structural thresholds in the level data',()=>{
  expect(OUTPOST_13.sectors).toBe(SECTORS);
  expect(SECTORS.map(s=>s.name)).toEqual(['Quarters','Infirmary','Ordnance','Virology','Shelter','Dynamo']);
  expect(SECTORS.filter(s=>s.hero)).toHaveLength(3);
  for(const sector of SECTORS){
    expect(sector.l).toBeLessThan(sector.r);
    expect(sector.n).toBeLessThan(sector.s);
    expect(sector.structural).toBeGreaterThan(0);
  }
  expect(THRESHOLDS).toHaveLength(8);
  expect(THRESHOLDS.every(t=>t.width>2&&t.height>=2.6&&['x','z'].includes(t.axis))).toBe(true);
  expect(OUTPOST_13.doors.find(d=>d.id==='bunker_door')?.style).toBe('blast');
  expect(OUTPOST_13.doors.find(d=>d.id==='annex_door')?.style).toBe('bulkhead');
});

it('leaves destructible openings and doorways clear through the art layer',()=>{
  const openings=[...OUTPOST_13.walls.filter(w=>w.breach),...OUTPOST_13.doors,
    ...links.map(({x,n,s,side})=>({x,z:side>0?n:s,w:3,d:.6})),
    ...OUTPOST_13.barricades.map(b=>({...b,w:b.axis==='x'?b.width:.6,d:b.axis==='z'?b.width:.6})),
    {x:-29,z:-8,w:4,d:.6},{x:-14,z:-21,w:.6,d:3.4},{x:-18,z:-21,w:.6,d:3.4},
    {x:37,z:-31,w:.6,d:4},{x:27,z:-8,w:3.4,d:.6},
    ...THRESHOLDS.map(t=>({x:t.x,z:t.z,w:t.axis==='x'?t.width:.6,d:t.axis==='z'?t.width:.6}))];
  for(const {x,z,w,d} of openings){
    const direction=new Vector3(w>d?0:1,0,w>d?1:0);
    for(const y of [.52,1.6])for(const offset of [-.78,0,.78]){
      const origin=new Vector3(x+offset*direction.z,y,z+offset*direction.x).addScaledVector(direction,-.61);
      const ray=new Raycaster(origin,direction,0,1.22);
      expect(ray.intersectObject(scene).map(h=>h.object.name),x+','+z).toEqual([]);
    }
  }
});

it('aligns the new decks with the playable heights and keeps lanes clear',()=>{
  for(const l of lanes){
    const x=(l.left+l.right)/2,z=(l.north+l.south)/2,y=floorAt(x,z);
    const down=new Raycaster(new Vector3(x,y+1,z),new Vector3(0,-1,0),0,1.1);
    expect(down.intersectObject(scene)[0]?.point.y).toBeCloseTo(y,1);
    const along=new Raycaster(new Vector3(l.left+7,y+1.6,z),new Vector3(1,0,0),0,l.right-l.left-14);
    expect(along.intersectObject(scene)).toHaveLength(0);
  }
});
