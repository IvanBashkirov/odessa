import { run, type Job } from './render';
self.onmessage = (e: MessageEvent) => {
  const { id, payload } = e.data;
  try { const r = run(payload as Job); (self as any).postMessage({ id, result: r }, r ? [...new Set(r.ch.map((c) => c.buffer))] : []); } catch (err) { (self as any).postMessage({ id, error: String(err) }); }
};
