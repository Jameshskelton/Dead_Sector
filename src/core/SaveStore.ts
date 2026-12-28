// Versioned, checksummed save envelopes with IndexedDB primary storage and
// a localStorage fallback (headless/test environments have no IndexedDB).
export const SAVE_VERSION = 2;

export interface SaveEnvelope {
  version: number;
  slot: number;
  savedAt: number;
  body: string;
  sum: number;
}

export function checksum(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) n = (Math.imul(n, 31) + text.charCodeAt(i)) | 0;
  return n;
}

export function encodeSave(slot: number, data: unknown, savedAt = Date.now()): SaveEnvelope {
  const body = JSON.stringify(data);
  return { version: SAVE_VERSION, slot, savedAt, body, sum: checksum(body) };
}

/** Migrate a v1 envelope ({version:1,body,sum}) to v2; v2 passes through. */
export function migrateEnvelope(raw: unknown): SaveEnvelope | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const e = raw as Record<string, unknown>;
  if (e.version === 2 && typeof e.body === 'string' && typeof e.sum === 'number' && checksum(e.body) === e.sum) {
    return e as unknown as SaveEnvelope;
  }
  if (e.version === 1 && typeof e.body === 'string' && typeof e.sum === 'number' && checksum(e.body) === e.sum) {
    return { version: SAVE_VERSION, slot: 0, savedAt: 0, body: e.body, sum: e.sum };
  }
  return undefined;
}

export function decodeSave(envelope: SaveEnvelope): unknown | undefined {
  try {
    if (envelope.version !== SAVE_VERSION || checksum(envelope.body) !== envelope.sum) return undefined;
    return JSON.parse(envelope.body);
  } catch { return undefined; }
}

function idbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('dead-sector-saves', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('slots', { keyPath: 'slot' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function transact<T>(mode:IDBTransactionMode, action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await openDb();
  try{
    return await new Promise<T>((resolve,reject)=>{
      const tx=db.transaction('slots',mode);
      const request=action(tx.objectStore('slots'));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{
    db.close();
  }
}

export class SaveStore {
  private static key(slot: number) { return `dead-sector.slot.${slot}.v${SAVE_VERSION}`; }

  async write(slot: number, data: unknown): Promise<boolean> {
    const envelope = encodeSave(slot, data);
    if (idbAvailable()) {
      try {
        await transact('readwrite',store=>store.put(envelope));
        return true;
      } catch { /* fall through to localStorage */ }
    }
    try { localStorage.setItem(SaveStore.key(slot), JSON.stringify(envelope)); return true; } catch { return false; }
  }

  async read(slot: number): Promise<unknown | undefined> {
    if (idbAvailable()) {
      try {
        const env = await transact('readonly',store=>store.get(slot));
        if (env) return decodeSave(migrateEnvelope(env) ?? env);
      } catch { /* fall through */ }
    }
    try {
      const raw = localStorage.getItem(SaveStore.key(slot)) ?? localStorage.getItem('dead-sector.checkpoint.v4'+(slot===1?'.mercy':''));
      const env = migrateEnvelope(JSON.parse(raw ?? 'null'));
      return env ? decodeSave(env) : undefined;
    } catch { return undefined; }
  }

  async delete(slot: number): Promise<boolean> {
    let ok=true;
    if (idbAvailable()) {
      try { await transact('readwrite',store=>store.delete(slot)); }
      catch { ok=false; }
    }
    // A previous offline write may also have left a fallback copy.
    try { localStorage.removeItem(SaveStore.key(slot)); } catch { ok=false; }
    return ok;
  }
}
