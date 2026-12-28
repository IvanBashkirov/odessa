import { buildKit, buffers } from './kit';
self.onmessage = (e: MessageEvent<{ id: number }>) => {
  const { id } = e.data;
  try { const r = buildKit(); (self as any).postMessage({ id, result: r }, buffers(r)); } catch (err: any) { (self as any).postMessage({ id, error: String(err?.stack || err) }); }
};
