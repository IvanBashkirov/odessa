import earcut from 'earcut';
import { inflateSync } from 'fflate';
import { expand, unpackTile } from './format';
import { buildFlat, buildNear, setEarcut, type Job, type Out } from './mesh';
setEarcut((r) => earcut(r, undefined, 2));
self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data as { id: number; payload: Job };
  try {
    const { a, meta } = unpackTile(inflateSync(new Uint8Array(payload.buf)).slice().buffer as ArrayBuffer); expand(a);
    const out: Out = payload.kind === 'near' ? buildNear(payload, a, meta) : buildFlat(payload, a);
    const tr = new Set<ArrayBuffer>(); const add = (g: any) => { if (g) for (const k of Object.values(g)) if (ArrayBuffer.isView(k)) tr.add(k.buffer as ArrayBuffer); };
    for (const g of out.groups) add(g.geo); add(out.lite); add(out.kerb); add(out.marks); add(out.steel); add(out.stone); add({ a: out.sleepers, b: out.raster });
    (self as any).postMessage({ id, result: out }, [...tr]);
  } catch (err) { (self as any).postMessage({ id, error: String((err as Error)?.stack ?? err) }); }
};
