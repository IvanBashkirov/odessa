// Deployed build only (imported first by the page entry and by every worker — see vite.deploy.config.ts).
// Static hosts do not compress the game's .bin data well, and it is most of a first visit. tools/deploy/pack.mjs
// stores every `x.bin` of the build as `x.binz`: gzip of [1 filter byte][payload]. This wraps fetch so a request for
// `x.bin` reads `x.binz` and hands back the original bytes; nothing else changes for the caller.
//   filter 0: payload is the file.
//   filter 1: Uint16 grid (the terrain height field): [cols u32][rows u32][low bytes][high bytes] of the zig-zagged
//             difference from the predictor left + up − up-left. 27 MB → 2.8 MB instead of 14 MB with gzip alone.
// Requests for the same file that overlap share one download (the height field is asked for by two systems), and a
// `?v=` cache-buster on a .bin is dropped: the host's own cache lifetime is short.
const g = globalThis as any;
if (!g.__zfetch && typeof g.DecompressionStream === 'function') {
  g.__zfetch = true;
  const BASE: string = import.meta.env.BASE_URL || '/';
  const plain: typeof fetch = g.fetch.bind(g);
  const flying = new Map<string, Promise<{ status: number; body: Uint8Array | null }>>();

  const unpack = (z: Uint8Array): Uint8Array => {
    if (z[0] === 0) return z.subarray(1);
    if (z[0] !== 1) throw new Error('binz: unknown filter ' + z[0]);
    const dv = new DataView(z.buffer, z.byteOffset, z.byteLength), cols = dv.getUint32(1, true), rows = dv.getUint32(5, true), n = cols * rows;
    const lo = z.subarray(9, 9 + n), hi = z.subarray(9 + n, 9 + 2 * n), a = new Uint16Array(n);
    for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
      const zz = lo[i] | (hi[i] << 8), d = (zz >>> 1) ^ -(zz & 1);
      const L = c ? a[i - 1] : 0, U = r ? a[i - cols] : 0, UL = r && c ? a[i - cols - 1] : 0;
      a[i] = (L + U - UL + d) & 65535;
    }
    return new Uint8Array(a.buffer);
  };
  const load = async (href: string): Promise<{ status: number; body: Uint8Array | null }> => {
    const res = await plain(href);
    if (!res.ok || !res.body) return { status: res.status || 502, body: null };
    const z = new Uint8Array(await new Response(res.body.pipeThrough(new g.DecompressionStream('gzip'))).arrayBuffer());
    return { status: 200, body: unpack(z) };
  };

  g.fetch = async (input: any, init?: RequestInit): Promise<Response> => {
    let u: URL | null = null;
    try {
      const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
      const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const t = new URL(href, g.location?.href);
      if (method === 'GET' && t.origin === g.location?.origin && t.pathname.startsWith(BASE) && t.pathname.endsWith('.bin')) u = t;
    } catch { /* not ours */ }
    if (!u) return plain(input, init);
    const key = u.origin + u.pathname + 'z';
    let p = flying.get(key);
    if (!p) { p = load(key); flying.set(key, p); const drop = () => { if (flying.get(key) === p) flying.delete(key); }; p.then(drop, drop); }
    const { status, body } = await p;
    if (!body) return new Response(null, { status });
    return new Response(body as any, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(body.byteLength) } });
  };
}
export {};
