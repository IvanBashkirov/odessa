// Minimal worker pool. Heavy geometry generation must run off the main thread.
//
//   // my.worker.ts
//   self.onmessage = (e) => { const { id, payload } = e.data; const out = build(payload);
//     (self as any).postMessage({ id, result: out }, [out.positions.buffer]); };
//   // on error: postMessage({ id, error: String(err) })
//
//   const pool = new WorkerPool(() => new Worker(new URL('./my.worker.ts', import.meta.url), { type: 'module' }), 3);
//   const result = await pool.run(payload, [transferables], signal);

// One limit on jobs in flight across EVERY pool on the page. Each system has its own pool, and while the world
// loads they all want threads at once (30+ on a 14-core machine, times every open page). Idle workers cost
// nothing; busy ones do. Under automation (the screenshot tool) several pages share the machine, so stay small.
const LIMIT = typeof navigator !== 'undefined' && navigator.webdriver ? 3
  : Math.max(2, Math.min(6, ((typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4) - 2));
let inFlight = 0;
const pools: WorkerPool[] = [];
let turn = 0;
function pumpAll() {
  // start from a different pool each time so one busy system cannot starve the rest
  for (let i = 0; i < pools.length && inFlight < LIMIT; i++) pools[(turn + i) % pools.length]['pump']();
  turn = (turn + 1) % Math.max(1, pools.length);
}

export class WorkerPool<In = any, Out = any> {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: { id: number; payload: In; transfer: Transferable[]; resolve: (v: Out) => void; reject: (e: any) => void; signal?: AbortSignal }[] = [];
  private jobs = new Map<number, { resolve: (v: Out) => void; reject: (e: any) => void; worker: Worker }>();
  private nextId = 1;
  private factory: () => Worker;
  private size: number;
  private failures = 0;

  constructor(factory: () => Worker, size = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2))) {
    this.factory = factory; this.size = size;
    pools.push(this);
  }

  run(payload: In, transfer: Transferable[] = [], signal?: AbortSignal): Promise<Out> {
    return new Promise<Out>((resolve, reject) => {
      if (signal?.aborted) return reject(new DOMException('aborted', 'AbortError'));
      this.queue.push({ id: this.nextId++, payload, transfer, resolve, reject, signal });
      this.pump();
    });
  }

  private spawn(): Worker {
    const w = this.factory();
    w.onmessage = (e: MessageEvent) => {
      const { id, result, error } = e.data || {};
      const job = this.jobs.get(id);
      if (!job) return;
      this.jobs.delete(id);
      this.idle.push(w);
      inFlight--;
      if (error) job.reject(new Error(error)); else job.resolve(result);
      pumpAll();
    };
    w.onerror = (e) => {
      // An uncaught error (or a script that failed to load) leaves the worker dead: never hand it out again.
      // Drop it so the pool spawns a fresh one for the next job; `failures` stops an endless respawn loop when
      // the worker script itself is broken.
      const msg = e.message || `worker failed to load or crashed (${(e as any).filename || 'unknown file'}:${(e as any).lineno || 0})`;
      console.error('[worker] error', msg);
      for (const [id, job] of this.jobs) if (job.worker === w) { this.jobs.delete(id); inFlight--; job.reject(new Error(msg)); }
      try { w.terminate(); } catch {}
      this.workers = this.workers.filter((x) => x !== w);
      this.idle = this.idle.filter((x) => x !== w);
      this.failures++;
      if (this.failures > this.size * 4) {
        for (const job of this.queue.splice(0)) job.reject(new Error('worker pool disabled after repeated worker failures: ' + msg));
        pumpAll();
        return;
      }
      pumpAll();
    };
    this.workers.push(w);
    return w;
  }

  private pump() {
    if (this.failures > this.size * 4) {
      for (const job of this.queue.splice(0)) job.reject(new Error('worker pool disabled after repeated worker failures'));
      return;
    }
    while (this.queue.length) {
      if (this.queue[0].signal?.aborted) { this.queue.shift()!.reject(new DOMException('aborted', 'AbortError')); continue; }
      if (inFlight >= LIMIT) return;
      let w = this.idle.pop();
      if (!w) { if (this.workers.length >= this.size) return; w = this.spawn(); }
      const job = this.queue.shift()!;
      if (job.signal?.aborted) { this.idle.push(w); job.reject(new DOMException('aborted', 'AbortError')); continue; }
      inFlight++;
      this.jobs.set(job.id, { resolve: job.resolve, reject: job.reject, worker: w });
      w.postMessage({ id: job.id, payload: job.payload }, job.transfer);
    }
  }

  dispose() {
    for (const w of this.workers) w.terminate();
    for (const [, job] of this.jobs) { inFlight--; job.reject(new Error('worker pool disposed')); }
    this.jobs.clear(); this.workers = []; this.idle = [];
    const i = pools.indexOf(this); if (i >= 0) pools.splice(i, 1);
    pumpAll();
  }
}
