import type { PendingScan } from '@/types';

const DB = 'contagem-veiculos';
const STORE = 'scans';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'clientRequestId' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    let result: T;
    req.onsuccess = () => { result = req.result; };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => { db.close(); resolve(result!); };
    tx.onerror = () => { db.close(); reject(tx.error ?? req.error); };
    tx.onabort = () => { db.close(); reject(tx.error ?? req.error); };
  });
}

export const queue = {
  put: (p: PendingScan) => run('readwrite', (s) => s.put(p)),
  remove: (id: string) => run('readwrite', (s) => s.delete(id)),
  async all(): Promise<PendingScan[]> {
    const list = await run<PendingScan[]>('readonly', (s) => s.getAll());
    return list.sort((a, b) => a.createdAt - b.createdAt);
  },
};
