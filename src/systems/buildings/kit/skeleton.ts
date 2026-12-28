// Straight-skeleton roofs for arbitrary footprints (with holes). Each edge e moves inwards with speed w[e] (1 = sloped
// roof plane, 0 = vertical gable / firewall). Returns, per edge, the outline of its roof plane; heights are the "time"
// at which the wavefront reached the node, so y = t * slope.
//
// Runs in workers and node. Rings: signed area > 0 for the outer ring, < 0 for holes, no repeated closing point.
import earcut from 'earcut';

export interface RoofNode { x: number; z: number; t: number }
export interface RoofFace { ring: number; edge: number; w: number; /** outline: base start, base end, then nodes back to start */ pts: RoofNode[] }
export interface Skeleton { faces: RoofFace[]; tMax: number }

interface E { ax: number; az: number; dx: number; dz: number; nx: number; nz: number; c: number; w: number; ring: number; i: number; arcs: [RoofNode, RoofNode][]; a: RoofNode; b: RoofNode }
interface V { l: E; r: E; node: RoofNode; vx: number; vz: number; prev: V; next: V; stuck: boolean; reflex: boolean; dead: boolean }

function velocity(v: V) {
  // solve n_l . p = c_l + w_l t , n_r . p = c_r + w_r t   (n = inward normals)
  const a = v.l, b = v.r, det = a.nx * b.nz - a.nz * b.nx;
  v.stuck = false;
  if (Math.abs(det) < 1e-4) {
    if (a.nx * b.nx + a.nz * b.nz > 0) { const w = Math.max(a.w, b.w); v.vx = a.nx * w; v.vz = a.nz * w; } else { v.vx = v.vz = 0; v.stuck = true; }
  } else { v.vx = (a.w * b.nz - a.nz * b.w) / det; v.vz = (a.nx * b.w - a.w * b.nx) / det; }
  v.reflex = det < -1e-6; // ring area > 0: convex corners turn with positive cross product
}
const px = (v: V, t: number) => v.node.x + v.vx * (t - v.node.t);
const pz = (v: V, t: number) => v.node.z + v.vz * (t - v.node.t);

export function skeleton(rings: ArrayLike<number>[], weight?: (ring: number, edge: number) => number): Skeleton | null {
  const edges: E[] = []; let act: V[] = []; let total = 0;
  rings.forEach((r, ri) => {
    const n = r.length / 2; const es: E[] = []; const nodes: RoofNode[] = [];
    for (let i = 0; i < n; i++) nodes.push({ x: r[i * 2], z: r[i * 2 + 1], t: 0 });
    for (let i = 0; i < n; i++) {
      const a = nodes[i], b = nodes[(i + 1) % n]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1e-9; dx /= l; dz /= l;
      const nx = -dz, nz = dx; // inward for area > 0
      const e: E = { ax: a.x, az: a.z, dx, dz, nx, nz, c: nx * a.x + nz * a.z, w: weight ? weight(ri, i) : 1, ring: ri, i, arcs: [], a, b };
      es.push(e); edges.push(e);
      total += (a.x * b.z - b.x * a.z) / 2;
    }
    const vs = nodes.map((nd, i) => ({ l: es[(i - 1 + n) % n], r: es[i], node: nd, vx: 0, vz: 0, stuck: false, reflex: false, dead: false } as V));
    vs.forEach((v, i) => { v.prev = vs[(i - 1 + n) % n]; v.next = vs[(i + 1) % n]; velocity(v); });
    act.push(...vs);
  });
  if (!edges.length || total <= 0) return null;
  let t = 0; let guard = edges.length * 8 + 50;
  const arc = (v: V, nd: RoofNode) => { v.dead = true; if (Math.hypot(nd.x - v.node.x, nd.z - v.node.z) + Math.abs(nd.t - v.node.t) < 1e-7) { if (nd !== v.node) { v.l.arcs.push([v.node, nd]); v.r.arcs.push([v.node, nd]); } return; } v.l.arcs.push([v.node, nd]); v.r.arcs.push([v.node, nd]); };
  const mk = (l: E, r: E, nd: RoofNode, prev: V, next: V): V => { const v = { l, r, node: nd, prev, next, dead: false } as V; prev.next = v; next.prev = v; velocity(v); act.push(v); return v; };
  const settle = (v: V) => { // loop of two: a ridge between them
    if (v.dead || v.next.dead) return;
    if (v.next === v) { v.dead = true; return; }
    if (v.next.next === v) { const u = v.next; const T = Math.max(t, v.node.t, u.node.t); const a = { x: px(v, T), z: pz(v, T), t: T }, b = { x: px(u, T), z: pz(u, T), t: T };
      if (v.stuck || !isFinite(a.x)) { a.x = v.node.x; a.z = v.node.z; } if (u.stuck || !isFinite(b.x)) { b.x = u.node.x; b.z = u.node.z; }
      const na = Math.hypot(a.x - v.node.x, a.z - v.node.z) < 1e-6 ? v.node : a; const nb = Math.hypot(b.x - u.node.x, b.z - u.node.z) < 1e-6 ? u.node : b;
      if (na !== v.node) arc(v, na); if (nb !== u.node) arc(u, nb); v.dead = u.dead = true;
      v.l.arcs.push([na, nb]); v.r.arcs.push([na, nb]); }
  };
  while (guard-- > 0) {
    act = act.filter((v) => !v.dead); if (!act.length) break;
    // antiparallel pairs collapse at once towards the nearer neighbour
    const s = act.find((v) => v.stuck);
    let best = Infinity, ev: { k: 0 | 1; v: V; e?: V } | null = null;
    if (s) {
      const dp = Math.hypot(px(s.prev, t) - s.node.x, pz(s.prev, t) - s.node.z), dn = Math.hypot(px(s.next, t) - s.node.x, pz(s.next, t) - s.node.z);
      best = t; ev = { k: 0, v: dp < dn ? s.prev : s };
      const o = dp < dn ? s.prev : s.next; // merge at the neighbour's position
      const a = ev.v, b = a.next; const nd: RoofNode = { x: px(o, t), z: pz(o, t), t };
      const p = a.prev, n = b.next; arc(a, nd); arc(b, nd);
      if (p === b) continue; const nv = mk(a.l, b.r, nd, p, n); settle(nv); continue;
    }
    for (const v of act) {
      // edge between v and v.next
      const u = v.next, e = v.r; const T0 = Math.max(t, v.node.t, u.node.t);
      const l0 = (px(u, T0) - px(v, T0)) * e.dx + (pz(u, T0) - pz(v, T0)) * e.dz; const l1 = (u.vx - v.vx) * e.dx + (u.vz - v.vz) * e.dz;
      if (l0 <= 1e-6) { if (T0 < best) { best = T0; ev = { k: 0, v }; } }
      else if (l1 < -1e-9) { const T = T0 - l0 / l1; if (T < best) { best = T; ev = { k: 0, v }; } }
    }
    for (const v of act) if (v.reflex) for (const q of act) {
      const e = q.r; if (e === v.l || e === v.r) continue;
      // when does v reach the moving line of e?
      const d0 = e.nx * v.node.x + e.nz * v.node.z - (e.c + e.w * v.node.t), dv = e.nx * v.vx + e.nz * v.vz - e.w;
      if (d0 < -1e-6 || dv > -1e-9) continue;
      const T = v.node.t - d0 / dv; if (T < t - 1e-7 || T >= best - 1e-9 || T < q.node.t - 1e-7) continue;
      const x = px(v, T), z = pz(v, T); const u = q.next;
      const sa = (x - px(q, T)) * e.dx + (z - pz(q, T)) * e.dz, sb = (px(u, T) - x) * e.dx + (pz(u, T) - z) * e.dz;
      if (sa < -1e-5 || sb < -1e-5) continue;
      best = T; ev = { k: 1, v, e: q };
    }
    if (!ev || !isFinite(best) || best > 200) return null;
    t = Math.max(t, best);
    if (ev.k === 0) {
      const a = ev.v, b = a.next; if (a === b) { a.dead = true; continue; }
      let x = px(a, t), z = pz(a, t); const x2 = px(b, t), z2 = pz(b, t); x = (x + x2) / 2; z = (z + z2) / 2;
      const nd: RoofNode = { x, z, t }; const p = a.prev, n = b.next; arc(a, nd); arc(b, nd);
      if (p === b) continue; // whole loop vanished
      if (p === n) { const nv = mk(a.l, b.r, nd, p, p); nv.prev = nv.next = p; p.prev = p.next = nv; settle(nv); continue; }
      mk(a.l, b.r, nd, p, n);
    } else {
      const v = ev.v, q = ev.e!, u = q.next, e = q.r; const nd: RoofNode = { x: px(v, t), z: pz(v, t), t };
      const vp = v.prev, vn = v.next; arc(v, nd);
      if (vn === q && vp === u) { // triangle-like: both sides collapse
        const a = mk(v.l, e, nd, vp, u); void a; a.prev = vp; a.next = u; vp.next = a; u.prev = a; const b = mk(e, v.r, nd, q, vn); b.prev = q; b.next = vn; q.next = b; vn.prev = b; settle(a); settle(b); continue; }
      const a = mk(v.l, e, nd, vp, u); const b = mk(e, v.r, nd, q, vn);
      settle(a); settle(b);
    }
  }
  if (guard <= 0) return null;
  // ── assemble faces
  const faces: RoofFace[] = []; let tMax = 0; let area = 0;
  for (const e of edges) {
    const pts: RoofNode[] = [e.a, e.b]; const arcs = e.arcs.slice(); let cur = e.b; let ok = false;
    for (let g = 0; g < 400; g++) {
      const k = arcs.findIndex((q) => q[0] === cur || q[1] === cur || same(q[0], cur) || same(q[1], cur)); if (k < 0) break;
      const q = arcs.splice(k, 1)[0]; const nx = q[0] === cur || (q[1] !== cur && same(q[0], cur)) ? q[1] : q[0]; cur = nx; if (cur === e.a || same(cur, e.a)) { ok = true; break; }
      if (!same(cur, pts[pts.length - 1])) pts.push(cur);
    }
    if (!ok) return null;
    if (pts.length < 3) continue;
    for (const p of pts) tMax = Math.max(tMax, p.t);
    let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j].x * pts[i].z - pts[i].x * pts[j].z; area += a / 2;
    faces.push({ ring: e.ring, edge: e.i, w: e.w, pts });
  }
  if (Math.abs(area - total) > 0.03 * total + 0.2 || !(tMax > 0.05)) return null;
  return { faces, tMax };
}
const same = (a: RoofNode, b: RoofNode) => Math.abs(a.x - b.x) < 1e-5 && Math.abs(a.z - b.z) < 1e-5 && Math.abs(a.t - b.t) < 1e-5;

/** Triangulate one roof plane in (distance along its edge, t) space. Returns indices into face.pts. */
export function faceTris(f: RoofFace): number[] {
  const a = f.pts[0], b = f.pts[1]; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  if (f.pts.length === 3) return [0, 1, 2]; if (f.pts.length === 4) { const q = f.pts; const s = (i: number) => (q[i].x - a.x) * dx + (q[i].z - a.z) * dz; if (s(2) >= s(3) - 1e-6) return [0, 1, 2, 0, 2, 3]; }
  const c: number[] = []; for (const p of f.pts) c.push((p.x - a.x) * dx + (p.z - a.z) * dz, f.w > 0 ? p.t : p.t);
  return earcut(c);
}
export function triangulate(outer: ArrayLike<number>, holes?: ArrayLike<number>[]): { xz: number[]; tri: number[] } {
  const xz = Array.from(outer); const hi: number[] = []; if (holes) for (const h of holes) { hi.push(xz.length / 2); for (let i = 0; i < h.length; i++) xz.push(h[i]); }
  return { xz, tri: earcut(xz, hi.length ? hi : undefined) };
}
