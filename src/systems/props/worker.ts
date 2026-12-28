import { Buf, G, L, type Mesh, type TextSlot } from './geo';
import { getModel, missing } from './models';
import { NOTES } from './models/wall';
import { TYPES } from './catalog';
import { buildBarrier, buildGate, type BarrierRec, type GateRec } from './barriers';
import { fountain, type FountainRec } from './models/fountain';
import { paintLayers } from './textures';

export interface PropIn { t: number; v: number; x: number; y: number; z: number; r: number; sx: number; sz: number; b: number; s?: number; text?: string }
export interface ChunkIn { kind: 'chunk'; lod: number; props: PropIn[]; barriers: BarrierRec[]; gates: GateRec[]; fountains: FountainRec[] }
export interface ChunkOut { solid: Mesh | null; cut: Mesh | null; glass: Mesh | null; texts: TextSlot[] }

function chunk(q: ChunkIn): ChunkOut {
  const g = new G(), out = { solid: new Buf(8192, 16384), cut: new Buf(256, 512), glass: new Buf(256, 512) }, texts: TextSlot[] = [];
  for (const b of q.barriers) buildBarrier(g, b, q.lod);
  if (q.lod < 2) for (const t of q.gates) buildGate(g, t, q.lod);
  if (q.lod < 2) for (const f of q.fountains) fountain(g, f, q.lod);
  const add = (m: Mesh | null, o: Buf, p: PropIn) => { if (m) o.add(m, p.x, p.y, p.z, p.r, p.s ?? 1, p.b, p.sx, p.sz); };
  for (const p of q.props) {
    const m = getModel(TYPES[p.t], p.v, q.lod); if (!m) continue;
    add(m.solid, out.solid, p); add(m.cut, out.cut, p); add(m.glass, out.glass, p);
    if (q.lod === 0) for (const t of m.texts) {
      const c = Math.cos(p.r), s = Math.sin(p.r), k = p.s ?? 1, x = t.p[0] * k, z = t.p[2] * k;
      const text = t.text === '{name}' ? p.text : t.text.startsWith('{note') ? NOTES[(Math.abs(Math.round(p.x * 100) * 31 + Math.round(p.z * 100) * 17) + +t.text[5] * 7) % NOTES.length] : t.text; if (!text) continue;
      const wx = x * c + z * s, wz = -x * s + z * c;
      texts.push({ p: [p.x + wx, p.y + t.p[1] * k + wx * p.sx + wz * p.sz, p.z + wz], rot: t.rot + p.r, w: t.w * k, h: t.h * k, text, style: t.style });
    }
  }
  const d = g.done(), id = (m: Mesh | null, o: Buf) => { if (m) o.add(m, 0, 0, 0); };
  id(d.solid, out.solid); id(d.cut, out.cut); id(d.glass, out.glass);
  if (q.lod === 0) texts.push(...d.texts);
  return { solid: out.solid.finish(), cut: out.cut.finish(), glass: out.glass.finish(), texts };
}
const buffers = (o: ChunkOut) => { const t: ArrayBuffer[] = []; for (const m of [o.solid, o.cut, o.glass]) if (m) t.push(m.pos.buffer as ArrayBuffer, m.nor.buffer as ArrayBuffer, m.col.buffer as ArrayBuffer, m.uv.buffer as ArrayBuffer, m.mat.buffer as ArrayBuffer, m.idx.buffer as ArrayBuffer); return t; };

self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data;
  try {
    if (payload.kind === 'tex') { const r = paintLayers(payload.from, payload.to); (self as any).postMessage({ id, result: r }, [r.albedo.buffer, r.nrm.buffer]); return; }
    if (payload.kind === 'stats') { const r: any = {}; for (const t of TYPES) { const m = getModel(t, 0, 0); r[t] = m ? [(m.solid?.idx.length ?? 0) / 3, (m.cut?.idx.length ?? 0) / 3, (getModel(t, 0, 1)?.solid?.idx.length ?? 0) / 3] : null; } (self as any).postMessage({ id, result: { r, missing: missing() } }); return; }
    const o = chunk(payload); (self as any).postMessage({ id, result: o }, buffers(o));
  } catch (err: any) { (self as any).postMessage({ id, error: String(err?.stack || err) }); }
};
void L;
