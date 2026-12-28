// Paints the texture array and builds the kit off the main thread (once, at start).
import { buildKit } from './kit';
import { LAYERS, paintAll } from './textures';
self.onmessage = (e: MessageEvent) => { const { id, payload } = e.data; try { if (payload.kind === 'kit') { const k = buildKit(); (self as any).postMessage({ id, result: k }, k.flatMap((m) => [m.pos.buffer, m.nor.buffer, m.col.buffer, m.uv.buffer, m.mat.buffer, m.idx.buffer])); } else { const t = paintAll(payload.from, Math.min(payload.to, LAYERS)); (self as any).postMessage({ id, result: t }, [t.albedo.buffer, t.nrm.buffer]); } } catch (err: any) { (self as any).postMessage({ id, error: String(err?.stack || err) }); } };
