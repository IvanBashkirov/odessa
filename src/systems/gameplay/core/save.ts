// Save state: small things in localStorage (versioned), pictures in IndexedDB.
import type { Pin } from '../api';
const KEY = 'odessa.gameplay', VERSION = 1;
export interface SaveState {
  v: number;
  money: number;
  items: Record<string, number>;
  /** place id → minutes since epoch, in the order found */
  found: Record<string, number>;
  /** street names walked, district keys walked (metres) */
  streets: Record<string, number>; districts: Record<string, number>;
  pins: Pin[];
  /** activity id → { n: times finished, best, data } */
  acts: Record<string, { n: number; best?: number; data?: any }>;
  respect: Record<string, number>;
  flags: Record<string, any>;
  /** metres on foot */
  walked: number;
  opts: { cinema: boolean };
}
const fresh = (): SaveState => ({ v: VERSION, money: 250, items: {}, found: {}, streets: {}, districts: {}, pins: [], acts: {}, respect: {}, flags: {}, walked: 0, opts: { cinema: true } });
export const save: SaveState = fresh();
let dirty = false, t = 0, enabled = true;
export function loadSave(persist: boolean) {
  enabled = persist;
  if (!persist) return;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') { const m = migrate(s); for (const k in save) if (m[k] !== undefined && typeof m[k] === typeof (save as any)[k]) (save as any)[k] = m[k]; save.opts = { ...fresh().opts, ...m.opts }; }
  } catch (e) { console.warn('[gameplay] save unreadable, starting fresh', e); }
  addEventListener('pagehide', flush);
}
/** older formats become the current one here */
function migrate(s: any) { s.v = VERSION; return s; }
/** «Начать сначала»: everything of the story goes, settings stay */
export async function resetSave() { const f = fresh(); for (const k in f) (save as any)[k] = (f as any)[k]; mem.clear(); const d = await open(); try { d?.transaction('pics', 'readwrite').objectStore('pics').clear(); } catch { /* nothing stored */ } dirty = true; flush(); }
export const touch = () => { dirty = true; };
export function flush() { if (!enabled || !dirty) return; dirty = false; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } }
export function tickSave(dt: number) { if ((t += dt) > 2) { t = 0; flush(); } }
export const actData = <T extends object>(id: string, init: T): T => { const a = (save.acts[id] ??= { n: 0 }); return (a.data ??= init) as T; };

// ── pictures
const mem = new Map<string, string>();
let db: Promise<IDBDatabase | null> | null = null;
const open = () => (db ??= new Promise((res) => {
  try { const r = indexedDB.open('odessa', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); }
}));
export async function putPic(id: string, url: string) { mem.set(id, url); if (!enabled) return; const d = await open(); try { d?.transaction('pics', 'readwrite').objectStore('pics').put(url, id); } catch { /* full or closed: stays in memory */ } }
export async function delPic(id: string) { mem.delete(id); const d = await open(); try { d?.transaction('pics', 'readwrite').objectStore('pics').delete(id); } catch { /* nothing stored */ } }
export async function getPic(id: string): Promise<string | null> {
  const m = mem.get(id); if (m) return m;
  if (!enabled) return null;
  const d = await open(); if (!d) return null;
  return new Promise((res) => { try { const r = d.transaction('pics').objectStore('pics').get(id); r.onsuccess = () => { if (r.result) mem.set(id, r.result); res(r.result ?? null); }; r.onerror = () => res(null); } catch { res(null); } });
}
