import { expect, it, vi } from 'vitest';
import { chapters, chapter, objectiveMeta, objectives } from '../../src/systems/Operation';
import { safeRoomAt } from '../../src/systems/SafeRooms';
import { encodeSave, migrateEnvelope, decodeSave, SaveStore, checksum } from '../../src/core/SaveStore';

it('has eight chapters covering waves 1–30 and metadata for every objective', () => {
  expect(chapters).toHaveLength(8);
  expect(chapter(1)).toBe(0);
  expect(chapter(30)).toBe(7);
  expect(Object.keys(objectiveMeta).length).toBe(objectives.length);
  for (const [i, meta] of Object.entries(objectiveMeta)) {
    expect(meta.chapter).toBeGreaterThanOrEqual(0);
    expect(meta.chapter).toBeLessThan(8);
    expect(objectives[Number(i)]).toBeDefined();
  }
});

it('safe rooms are recognized only inside their radii', () => {
  expect(safeRoomAt(24, -18)?.name).toBe('Hospital triage');
  expect(safeRoomAt(-27, 0)?.name).toBe('Armory');
  expect(safeRoomAt(0, 0)).toBeUndefined();
  expect(safeRoomAt(40, 40)).toBeUndefined();
});

it('save envelopes validate, migrate v1, and reject corruption', () => {
  const data = { wave: 5, op: { step: 2 } };
  const env = encodeSave(0, data);
  expect(decodeSave(env)).toEqual(data);
  const tampered = { ...env, body: env.body + 'x' };
  expect(decodeSave(tampered)).toBeUndefined();
  const v1 = { version: 1, body: JSON.stringify(data), sum: checksum(JSON.stringify(data)) };
  const migrated = migrateEnvelope(v1);
  expect(migrated?.version).toBe(2);
  expect(decodeSave(migrated!)).toEqual(data);
  expect(migrateEnvelope({ version: 99, body: 'x', sum: 0 })).toBeUndefined();
});

it('SaveStore round-trips through the localStorage fallback and deletes', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  const s = new SaveStore();
  expect(await s.write(1, { wave: 12, seed: 42 })).toBe(true);
  expect(await s.read(1)).toEqual({ wave: 12, seed: 42 });
  expect(await s.delete(1)).toBe(true);
  expect(await s.read(1)).toBeUndefined();
});

import {CampaignSave,type Checkpoint} from '../../src/core/CampaignSave';

it('retires only the completed attempt and its location backup',async()=>{
  const data=new Map<string,string>();
  vi.stubGlobal('localStorage',{
    getItem:(k:string)=>data.get(k)??null,
    setItem:(k:string,v:string)=>data.set(k,v),
    removeItem:(k:string)=>data.delete(k),
  });
  try{
    const outpost=new CampaignSave(),mercy=new CampaignSave(true),store=new SaveStore();
    const save={wave:5,attempt:'run',op:{}} as Checkpoint;
    outpost.write(save);
    mercy.write(save);
    mercy.finish('silence','other',0);
    expect(await store.read(1)).toEqual(save);
    mercy.finish('silence','run',0);
    expect(await store.read(1)).toBeUndefined();
    expect(await store.read(0)).toEqual(save);
  }finally{vi.unstubAllGlobals();}
});
