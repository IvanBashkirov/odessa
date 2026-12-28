// Tiny fetch helpers for static data under /data and /assets. A 404 resolves to null (missing tiles are normal).

const BASE = import.meta.env.BASE_URL || '/';
export function dataUrl(path: string): string { return BASE !== '/' && path.startsWith(BASE) ? path : BASE + path.replace(/^\//, ''); } // idempotent: a deployed build already has the base in its path strings

async function get(path: string, signal?: AbortSignal): Promise<Response | null> {
  const res = await fetch(dataUrl(path), { signal });
  if (res.status === 404) return null;
  // vite's dev server answers unknown paths with index.html (200) — treat that as missing too
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/html') && !path.endsWith('.html')) return null;
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res;
}

export async function fetchJson<T = any>(path: string, signal?: AbortSignal): Promise<T | null> {
  const r = await get(path, signal);
  return r ? ((await r.json()) as T) : null;
}
export async function fetchBin(path: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const r = await get(path, signal);
  return r ? r.arrayBuffer() : null;
}
export async function fetchText(path: string, signal?: AbortSignal): Promise<string | null> {
  const r = await get(path, signal);
  return r ? r.text() : null;
}

/**
 * Names of sub-folders of `dir` ('src/systems' | 'src/landmarks') that contain `file`, straight from disk.
 * Dev server only (returns null in a production build — fall back to import.meta.glob there).
 * Use this instead of relying on import.meta.glob alone: with HMR off, a glob list goes stale when folders are added.
 * Load a discovered module with a dynamic import of `/${dir}/${name}/${file}` marked with the vite-ignore comment
 * (see src/core/boot.ts for the exact line).
 */
export async function devList(dir: 'src/systems' | 'src/landmarks', file = 'index.ts'): Promise<string[] | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const r = await fetch(`/__ls?dir=${dir}&file=${encodeURIComponent(file)}`, { cache: 'no-store' });
    const ct = r.headers.get('content-type') || '';
    if (!r.ok || !ct.includes('json')) return null;
    return (await r.json()) as string[];
  } catch { return null; }
}
