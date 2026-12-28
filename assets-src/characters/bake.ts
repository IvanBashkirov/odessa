// PartDef → finished vertex buffers (positions, normals, uv frames, weights, tints, AO, hidden-surface bits)
import type { Body, WeightOpts } from './body';
import { weightFn } from './body';
import { clip, clothMesh, cutPaint, join, refine } from './cloth';
import { SLOT, type PartDef } from './garments';
import { decimate, meshSDF, grad, ss, clamp, type F, type Raw } from './sdf';

export interface Baked {
  name: string; sex: string; layer: number; slot: number; feature: number; n: number; tris: number;
  pos: Float32Array; nor: Float32Array; uv: Float32Array; si: Uint8Array; sw: Uint8Array;
  /** rgb tint * 64, a = AO */ col: Uint8Array;
  /** slot, feature, flutter, own (see Raw) */ misc: Uint8Array;
  idx: Uint32Array; cover: Uint8Array; coverBytes: number;
}
export function sculpt(p: PartDef): Raw { let m = shape(p); if (p.fine) m = refine(m, p.fine, 0.0032); return p.paint ? cutPaint(m, p.paint) : m; }
function shape(p: PartDef): Raw {
  if (p.raw && p.edge) { const c = clothMesh(p.raw, p.edge, p.lo, p.hi, p.h, p.tris); return p.extras ? join([c, ...p.extras()]) : c; }
  let m = meshSDF(p.sdf, p.lo, p.hi, p.h);
  if (p.trim) { const t = p.trim; m = clip(m, t, p.sdf); }
  m = decimate(m, p.tris, p.zones); return p.extras ? join([m, ...p.extras()]) : m;
}
/** cover test for `p` hiding a point */
export function hider(p: PartDef): F | null {
  if (p.hides) return p.hides;
  if (p.raw && p.edge) return (x, y, z) => { const r = p.raw!(x, y, z); return r > 0 ? r : Math.max(r, p.edge!(x, y, z) + 0.028); };
  if (p.isHair && p.name.startsWith('hair_')) return (x, y, z) => p.sdf(x, y, z) + 0.001; // no scalp shows through short hair
  if (p.name === 'trainers' || p.name === 'shoes' || p.name === 'boots') return p.sdf;
  return null;
}

export function bake(b: Body, p: PartDef, parts: PartDef[]): Baked {
  const s = b.s, m = sculpt(p), W = weightFn(b), Lu = 0.285 * s;
  const n0 = m.pos.length / 3;
  // ── uv frames per triangle region; vertices duplicated on region borders and angular wraps
  const mode = p.uv ?? 'plain';
  const armD = (x: number, y: number, z: number) => { const [a, t, bb] = b.armUV(x, y, z); return { a, t, b: bb, r: Math.hypot(a, bb) }; };
  const region = (x: number, y: number, z: number): number => {
    if (mode === 'top' || mode === 'lateral' || mode === 'skirt') { const q = armD(x, y, z); if (q.t > 0.035 * s && q.a > -0.095 * s && y > 0.8 * s && Math.abs(x) > 0.16 * s) return x > 0 ? 1 : 2; }
    if ((mode === 'bottom' || mode === 'lateral') && y < 0.84 * s) return x > 0 ? 3 : 4;
    if (mode === 'lateral') return x > 0 ? 5 : 6;
    return 0;
  };
  const legC = (y: number) => [b.legT.at(Math.max(y, 0.09), 0), b.legT.at(Math.max(y, 0.09), 1)];
  const uvAt = (r: number, x: number, y: number, z: number): [number, number, number] => { // u, v, period
    if (mode === 'plain') return [x, y, 0];
    if (r === 1 || r === 2) {
      const q = armD(x, y, z), R = 0.055 * s;
      const th = Math.atan2(q.b, q.a); // 0 on the outer side
      return [th * R, q.t, 2 * Math.PI * R];
    }
    if (r === 3 || r === 4) {
      const [cx, cz] = legC(y), R = 0.075 * s, dx = Math.abs(x) - cx, dz = z - cz;
      const th = mode === 'lateral' ? Math.atan2(dz, dx) : Math.atan2(dx * (x > 0 ? 1 : -1), dz);
      return [th * R, y, 2 * Math.PI * R];
    }
    if (r === 5 || r === 6) return p.name === 'trackpants' ? [Math.atan2(z, Math.abs(x) * 1.3) * 0.12 * s, y, 0] : [x > 0 ? 0.4 + Math.atan2(x, z) * 0.15 : 0.4 - Math.atan2(x, z) * 0.15, y, 0];
    const R = mode === 'head' ? 0.1 : mode === 'skirt' ? 0.19 * s : 0.15 * s;
    return [Math.atan2(x, z + 0.005) * R, y, 2 * Math.PI * R];
  };
  const verts: { v: number; u: number; w: number }[] = [], key = new Map<string, number>(), idx: number[] = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const tri = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    const c = [0, 1, 2].map((k) => (m.pos[tri[0] * 3 + k] + m.pos[tri[1] * 3 + k] + m.pos[tri[2] * 3 + k]) / 3);
    const r = region(c[0], c[1], c[2]);
    const [cu, , per] = uvAt(r, c[0], c[1], c[2]);
    for (const v of tri) {
      let [u, w] = uvAt(r, m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
      let wr = 0;
      if (per) { if (u - cu > per / 2) { u -= per; wr = -1; } else if (cu - u > per / 2) { u += per; wr = 1; } }
      const kk = v + '_' + (mode === 'plain' ? 0 : r) + '_' + wr;
      let id = key.get(kk);
      if (id === undefined) { id = verts.length; key.set(kk, id); verts.push({ v, u, w }); }
      idx.push(id);
    }
  }
  const n = verts.length;
  const covers = parts.map((q) => ({ q, f: q.layer > p.layer && !(q.name === p.name) && (!q.isHair || p.name === 'head') ? hider(q) : null }));
  const cb = Math.ceil(parts.length / 8);
  const o: Baked = { name: p.name, sex: b.sex, layer: p.layer, slot: p.slot, feature: p.feature ?? 0, n, tris: idx.length / 3, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), si: new Uint8Array(n * 4), sw: new Uint8Array(n * 4), col: new Uint8Array(n * 4), misc: new Uint8Array(n * 4), idx: Uint32Array.from(idx), cover: new Uint8Array(n * cb), coverBytes: cb };
  // per source vertex data
  const cache = new Map<number, { si: number[]; sw: number[]; col: number[]; slot: number; fl: number; cov: Uint8Array }>();
  const occ: F = p.layer === 0 && p.name !== 'eyes' && p.name !== 'brows' ? b.all : (x, y, z) => Math.min(p.sdf(x, y, z), b.all(x, y, z));
  const wo: WeightOpts = p.weight ?? {};
  for (let k = 0; k < n; k++) {
    const { v, u, w } = verts[k];
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], nx = m.nor[v * 3], ny = m.nor[v * 3 + 1], nz = m.nor[v * 3 + 2];
    let c = cache.get(v);
    if (!c) {
      const ws = W(x, y, z, wo), si = [0, 0, 0, 0], sw = [0, 0, 0, 0]; let sum = 0;
      ws.forEach(([bi, q], i) => { si[i] = bi; sw[i] = Math.round(q * 255); sum += sw[i]; }); sw[0] += 255 - sum;
      const at = m.at ?? m.pos, pt = p.paint?.(at[v * 3], at[v * 3 + 1], at[v * 3 + 2], nx, ny, nz), t = pt?.t ?? [1, 1, 1];
      let ao = 0, tw = 0;
      for (const [h, wt] of [[0.008, 0.6], [0.02, 1], [0.045, 1], [0.09, 0.9]]) { ao += wt * clamp(occ(x + nx * h, y + ny * h, z + nz * h) / h); tw += wt; }
      ao = clamp(0.28 + 0.78 * (ao / tw));
      const cov = new Uint8Array(cb);
      covers.forEach(({ q, f }, i) => {
        if (!f || (q.isHair && y < b.hc[1] - 0.05 * s)) return;
        if (q.hides ? p.isHair && f(x, y, z) < 0 : !p.isHair && f(x, y, z) < -0.002) cov[i >> 3] |= 1 << (i & 7);
        else if (q.slot === SLOT.hat && p.name === 'head' && f(x, y - 0.007, z) < 0) cov[i >> 3] |= 1 << (i & 7); // the skull never shows through a hat
      });
      c = { si, sw, col: [...t.map((q) => clamp(q * 64, 0, 255)), ao * 255], slot: pt?.slot ?? p.slot, fl: (p.flutter?.(x, y, z) ?? 0) * 255, cov };
      cache.set(v, c);
    }
    o.pos.set([x, y, z], k * 3); o.nor.set([nx, ny, nz], k * 3); o.uv.set([u, w], k * 2);
    o.si.set(c.si, k * 4); o.sw.set(c.sw, k * 4); o.col.set(c.col, k * 4); o.misc.set([c.slot, p.feature ?? 0, c.fl, m.own?.[v] ?? 0], k * 4); o.cover.set(c.cov, k * cb);
  }
  void n0; void ss; void Lu;
  return o;
}
