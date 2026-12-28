import { buildSpecies } from './gen';
import { paintLayer } from './paint';
import { LAYER_SIZE } from './layers';

self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data;
  try {
    if (payload.kind === 'paint') {
      const n: number = payload.count, out = new Uint8Array(LAYER_SIZE * LAYER_SIZE * 4 * n);
      const size = LAYER_SIZE * LAYER_SIZE * 4; for (let k = 0; k < n; k++) paintLayer(payload.first + k, out.subarray(k * size, (k + 1) * size));
      (self as any).postMessage({ id, result: { first: payload.first, data: out } }, [out.buffer]);
    } else {
      const geos = buildSpecies(payload.species, payload.variant); const tr: Transferable[] = [];
      for (const g of geos) tr.push(g.pos.buffer, g.nor.buffer, g.uv.buffer, g.a.buffer, g.b.buffer, g.c.buffer, g.idx.buffer);
      (self as any).postMessage({ id, result: geos }, tr);
    }
  } catch (err) { (self as any).postMessage({ id, error: String((err as Error)?.stack || err) }); }
};
