// Церква св. Пантелеймона (1895): three tall storeys of striped brick and stone, five domes in a tight cluster over the street front.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import type { LandmarkInstance, LandmarkModule } from '@/systems/landmarks/api';
import type { LightsApi, Lamp } from '@/systems/atmosphere/api';
import { rngFor } from '@/shared/rng';
import { Builder, lin, pts, rectRing, type Col, type Open, type V2 } from '../privoz/builder';
import { disposeGroup, tick, toGroup } from '../privoz/mats';
import { litCol } from '../privoz/market';
import { V } from '../vokzal/layout';

const RING = [-69.1, -215.7, -70, -251.7, -70.6, -276.1, -78.3, -275.9, -94.2, -275.5, -93.7, -256.4, -77, -256.8, -76.6, -241.5, -99.2, -240.9, -99.5, -250.9, -111.7, -250.6, -111.2, -229.9, -110.8, -214.6, -88.5, -215.2];
const STONE: Col = [1.0, 0.85, 0.6], RED: Col = [0.62, 0.22, 0.13], TRIM: Col = 0xf4ead6, SILVER: Col = 0xa9bcc9, BLUE: Col = 0x5f86ab, GOLD: Col = 0xf0c04a;
const CX = -88.76, CV = -222.64, H = 16.2; const FL = [0, 5.2, 10.4];

/** striped wall: courses of red brick on stone, broken by the openings, with coupled round-headed windows */
function wall(b: Builder, L: number, seed: string, o: { rich?: boolean; door?: number } = {}) {
  const r = rngFor('pant', seed), n = Math.max(1, Math.round(L / 3.3)), bw = L / n; const opens: Open[] = [];
  for (let i = 0; i < n; i++) for (let f = 0; f < 3; f++) { const c = (i + 0.5) * bw; if (L < 3) break; const w = f === 2 ? 1.35 : 1.25; opens.push({ x: c, y: FL[f] + (f ? 1.1 : 1.3), w, h: f === 2 ? 3.35 : 2.6, arch: true, seg: 8 }); }
  b.panel('brick', STONE, 0, L, 0, H, opens, 0.35, TRIM); for (const w of opens) { b.window(w, 0.35, 0x4a3a30, 'glass', litCol(r, 0.45), 2, 3, 0.07); b.surround('stucco', TRIM, w, 0.2, 0.12, true); }
  if (b.detail) {
    for (let y = 0.95; y < H - 1.4; y += 0.62) { if (FL.some((f) => f && Math.abs(f - y - 0.1) < 0.35)) continue; const cut = opens.filter((w) => y + 0.24 > w.y - 0.15 && y < w.y + w.h + 0.2).sort((p, q) => p.x - q.x); let x = 0; for (const w of [...cut, { x: L + 1, w: 1.52 } as Open]) { const e = Math.min(L, w.x - w.w / 2 - 0.24); if (e > x) b.box('brickred', RED, (x + e) / 2, y, 0.02, e - x, 0.24, 0.04, 'bk'); x = w.x + w.w / 2 + 0.24; } }
    for (const w of opens) { b.box('stucco', TRIM, w.x, w.y - 0.16, 0.12, w.w + 0.5, 0.14, 0.3, 'k'); const R = w.w / 2 + 0.3, ys = w.y + w.h - w.w / 2; for (let q = 0; q < 9; q++) { const a0 = q / 9 * Math.PI, a1 = (q + 1) / 9 * Math.PI, R2 = R + 0.2; const P = (a: number, k: number) => [w.x + Math.cos(a) * k, ys + Math.sin(a) * k, 0.1]; b.quad('brickred', q % 2 ? TRIM : RED, P(a0, R), P(a0, R2), P(a1, R2), P(a1, R)); } }
    for (let i = 0; i <= n; i++) if (o.rich || i === 0 || i === n) { const x = Math.min(L - 0.3, Math.max(0.3, i * bw)); b.box('stone', TRIM, x, 0, 0.1, 0.55, H - 1.2, 0.2, 'bk'); }
    for (let i = 0; i < L / 0.62; i++) { const x = (i + 0.5) * L / Math.ceil(L / 0.62); if (x < L) { b.box('stucco', TRIM, x, H - 1.15, 0.14, 0.3, 0.5, 0.28, 'k'); b.box('stucco', TRIM, x, H - 1.35, 0.08, 0.18, 0.2, 0.16, 'k'); } }
  }
  b.box('rust', 0xb9a894, L / 2, 0, 0.07, L, 0.85, 0.14, 'bk'); for (const y of [FL[1], FL[2]]) b.box('stucco', TRIM, L / 2, y - 0.12, 0.12, L, 0.3, 0.24, 'k');
}
function cross(b: Builder, x: number, y: number, z: number, s: number) { b.at(x, y, z, 0, () => { b.lathe('gold', GOLD, 0, 0, 0, [[0.05, 0], [0.26, 0.24], [0.05, 0.48]], 10); b.box('gold', GOLD, 0, 0.4, 0, 0.09, 1.9, 0.09, ''); b.box('gold', GOLD, 0, 1.55, 0, 0.95, 0.09, 0.09, ''); b.box('gold', GOLD, 0, 1.9, 0, 0.45, 0.08, 0.08, ''); b.atE(0, 0.98, 0, 0, 0, -0.42, () => b.box('gold', GOLD, 0, 0, 0, 0.55, 0.08, 0.08, '')); }, s); }
/** drum with arcade, kokoshnik ring and a ribbed onion dome. Returns the top */
function dome(b: Builder, x: number, y: number, z: number, R: number, dh: number, col: Col, n: number) {
  const seg = b.detail ? 48 : 14; b.lathe('stucco', TRIM, x, y, z, [[R + 0.35, 0], [R + 0.35, 0.35], [R, 0.5]], seg); b.lathe('brick', STONE, x, y + 0.5, z, [[R, 0], [R, dh]], seg);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2, w: Open = { x: 0, y: 0.5, w: 2 * Math.PI * R / n * 0.42, h: dh - 1.35, arch: true, seg: 8 }; b.at(x + Math.cos(a) * R, y + 0.5, z + Math.sin(a) * R, -a + Math.PI / 2, () => { b.polyXY('glass', 0xffc98a, Builder.outline(w), 0.05); b.at(0, 0, 0.05, 0, () => b.surround('stucco', TRIM, w, 0.16, 0.12, true)); });
    if (b.detail) { const c = i / n * Math.PI * 2; b.lathe('stucco', TRIM, x + Math.cos(c) * (R + 0.08), y + 0.5, z + Math.sin(c) * (R + 0.08), [[0.2, 0], [0.13, 0.15], [0.13, dh - 1], [0.22, dh - 0.8]], 8); for (let q = 0; q < 2; q++) for (const f of [0.3, 0.55]) b.at(x + Math.cos(c) * R, y + 0.5 + dh * f + q * 0.6, z + Math.sin(c) * R, -c + Math.PI / 2, () => b.box('brickred', RED, 0, 0, 0, 0.62, 0.22, 0.1, 'bk')); b.at(x + Math.cos(a) * (R + 0.1), y + dh - 0.35, z + Math.sin(a) * (R + 0.1), -a + Math.PI / 2, () => { const kw = Math.PI * R / n * 0.95; const k: V2[] = []; for (let q = 0; q <= 8; q++) { const t = q / 8 * Math.PI; k.push([Math.cos(t) * kw, Math.sin(t) * kw * 0.9 + (q === 4 ? 0.22 : 0)]); } b.extrudeXY('stucco', TRIM, k, -0.1, 0.12); b.extrudeXY('brickred', RED, k.map(([p, q]) => [p * 0.66, q * 0.66] as V2), 0.12, 0.15); }); } }
  const Y = y + 0.5 + dh; b.lathe('stucco', TRIM, x, Y - 0.05, z, [[R, 0], [R + 0.35, 0.2], [R + 0.35, 0.42], [R - 0.1, 0.6]], seg);
  const k: V2[] = [[0.93, 0], [1.05, 0.18], [1.13, 0.42], [1.13, 0.66], [1.04, 0.92], [0.87, 1.17], [0.64, 1.4], [0.41, 1.6], [0.24, 1.8], [0.12, 2.02], [0.06, 2.2]]; b.lathe('dome', col, x, Y + 0.45, z, k.map(([p, q]) => [p * R, q * R] as V2), b.detail ? 64 : 16, { ribs: 16, ribH: b.detail ? 0.05 * R : 0, ribCol: lin(col, 1.25) });
  const top = Y + 0.45 + 2.2 * R; cross(b, x, top - 0.15, z, 0.55 + R * 0.24); return top;
}
function church(b: Builder, y: number) {
  let P = pts(RING); let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) P = P.reverse();
  P.forEach((p, i) => { const q = P[(i + 1) % P.length]; b.onWall(p, q, y, (L) => { b.quad('concrete', 0x9a9080, [0, -1.2, 0], [L, -1.2, 0], [L, 0, 0], [0, 0, 0]); wall(b, L, 'w' + i, { rich: p[1] > -230 }); }); });
  b.sweep('stucco', TRIM, P, [[0, -0.62], [0.35, -0.45], [0.55, -0.15], [0.55, 0], [0, 0.1]], y + H, true); const ring = P.flat(); b.poly('roof', 0x7f948c, ring, y + H + 0.05); P.forEach((p, i) => b.onWall(p, P[(i + 1) % P.length], y + H, (L) => { b.box('brick', STONE, L / 2, 0, -0.2, L, 0.75, 0.3, 'b'); b.box('stucco', TRIM, L / 2, 0.75, -0.2, L, 0.12, 0.42, ''); }));
  // raised body under the domes, gabled with kokoshniks
  const q = 8.6, cv = CV - 1.7, bd = pts(rectRing(CX - q, cv - q, CX + q, cv + q)); const bh = 5.2; for (let i = 0; i < 4; i++) b.onWall(bd[i], bd[(i + 1) % 4], y + H, (L) => { b.quad('brick', STONE, [0, 0, 0], [L, 0, 0], [L, bh, 0], [0, bh, 0]); if (b.detail) for (let yy = 0.4; yy < bh - 0.5; yy += 0.62) b.box('brickred', RED, L / 2, yy, 0.02, L, 0.24, 0.05, 'bk'); for (let k = 0; k < 3; k++) { const c = (k + 0.5) * L / 3, w = L / 6 - 0.12; const a: V2[] = []; for (let t = 0; t <= 12; t++) { const e = t / 12 * Math.PI; a.push([c + Math.cos(e) * w, bh - 0.3 + Math.sin(e) * w * 0.85 + (t === 6 ? 0.45 : t === 5 || t === 7 ? 0.1 : 0)]); } b.extrudeXY('stucco', TRIM, a, -0.5, 0.25, true); b.extrudeXY('brickred', RED, a.map(([m, n]) => [c + (m - c) * 0.74, bh - 0.3 + (n - bh + 0.3) * 0.74] as V2), 0.25, 0.3); const o: Open = { x: c, y: 1.0, w: 1.3, h: 3.2, arch: true, seg: 8 }; b.polyXY('glass', 0xffc98a, Builder.outline(o), 0.08); b.at(0, 0, 0.08, 0, () => b.surround('stucco', TRIM, o, 0.24, 0.14, true)); } });
  b.poly('roof', 0x7f948c, rectRing(CX - q, cv - q, CX + q, cv + q), y + H + bh);
  const Y = y + H + bh - 0.1; dome(b, CX, Y + 0.6, cv, 4.4, 5.8, BLUE, 10); b.box('brick', STONE, CX, Y, cv, 10.2, 0.7, 10.2); for (const s of [-1, 1]) for (const t of [-1, 1]) dome(b, CX + s * 6.35, Y, cv + t * 6.35, 1.95, 3.7, SILVER, 6);
  // street portal: projecting bay, deep arch, columns and a tent gable
  b.at(CX, y, -215.2, 0, () => { const w = 3.6; const pr = 1.5; const a: Open = { x: 0, y: 0.3, w: 2.6, h: 4.3, arch: true, seg: 14 }; b.at(0, 0, pr, 0, () => { b.panel('stone', STONE, -w, w, 0, 6.4, [a], 1.2, TRIM); b.surround('stucco', TRIM, a, 0.35, 0.18); b.at(0, 0, -1.2, 0, () => { b.polyXY('wood', 0x6a4326, Builder.outline(a), 0); if (b.detail) for (let i = 0; i < 6; i++) b.box('gold', GOLD, i % 2 ? 0.55 : -0.55, 0.8 + Math.floor(i / 2) * 1.0, 0.04, 0.7, 0.7, 0.03, 'k'); }); const g: V2[] = [[-w - 0.3, 6.4], [w + 0.3, 6.4], [w * 0.5, 7.2], [0, 8.1], [-w * 0.5, 7.2]]; b.extrudeXY('stucco', TRIM, g, -pr, 0.25); }); for (const s of [-1, 1]) { const x0 = s * w; const f = s > 0 ? [[x0, 0, pr], [x0, 0, 0], [x0, 6.4, 0], [x0, 6.4, pr]] : [[x0, 0, 0], [x0, 0, pr], [x0, 6.4, pr], [x0, 6.4, 0]]; b.quad('stone', STONE, f[0], f[1], f[2], f[3]); b.lathe('granite', 0x8a4a3c, s * 2.3, 0.3, pr + 0.4, [[0.42, 0], [0.42, 0.5], [0.26, 0.65], [0.24, 3.6], [0.4, 4], [0.4, 4.2]], 16); } for (let i = 0; i < 2; i++) b.box('granite', 0xb9a898, 0, i * 0.15, pr + 0.7 - i * 0.18, 7.8 - i * 0.6, 0.15, 1.6); cross(b, 0, 8.0, pr, 0.6); });
}
/** eight mosaic saints and the inscription, drawn as tesserae on gold */
function mosaics(ctx: GameContext, y: number): THREE.Mesh {
  const S = 128, HH = 256; const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const c = cv.getContext('2d')!; const robes = ['#8c2f2a', '#2f4f7a', '#3f6a4a', '#6a3a5a', '#7a5a2a', '#2f5f6a', '#8a3a2a', '#3a4a7a'];
  for (let i = 0; i < 8; i++) { const x = i * S; c.fillStyle = '#c99a35'; c.fillRect(x, 0, S, HH); c.fillStyle = robes[(i + 3) % 8]; c.beginPath(); c.moveTo(x + 30, HH); c.quadraticCurveTo(x + 24, 118, x + 64, 104); c.quadraticCurveTo(x + 104, 118, x + 98, HH); c.fill(); c.fillStyle = robes[i]; c.fillRect(x + 52, 112, 24, HH); c.fillStyle = '#f3d470'; c.beginPath(); c.arc(x + 64, 74, 34, 0, 7); c.fill(); c.strokeStyle = '#8c2f2a'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#5a3a24'; c.beginPath(); c.ellipse(x + 64, 74, 19, 25, 0, 0, 7); c.fill(); c.fillStyle = '#dcb088'; c.beginPath(); c.ellipse(x + 64, 74, 13, 18, 0, 0, 7); c.fill(); c.fillStyle = '#dcb088'; c.beginPath(); c.arc(x + 44, 160, 8, 0, 7); c.fill(); }
  c.fillStyle = '#234a72'; c.fillRect(0, HH, 1024, 96); c.fillStyle = '#f3d470'; c.font = 'bold 50px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('СВЯТО-ПАНТЕЛЕЙМОНІВСЬКИЙ МОНАСТИР', 512, HH + 50, 990);
  const r = rngFor('pant', 'mosaic'); for (let i = 0; i < 1024; i += 6) for (let j = 0; j < 352; j += 6) { const v = r(); c.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.18 * v})` : `rgba(255,245,215,${0.2 * (v - 0.5)})`; c.fillRect(i, j, 5, 5); c.fillStyle = 'rgba(40,30,20,0.16)'; c.fillRect(i + 5, j, 1, 6); c.fillRect(i, j + 5, 6, 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const p: number[] = [], u: number[] = [], ix: number[] = []; const q = (x: number, yy: number, w: number, h: number, u0: number, v0: number, u1: number, v1: number) => { const o = p.length / 3; p.push(x - w / 2, yy, 0, x + w / 2, yy, 0, x + w / 2, yy + h, 0, x - w / 2, yy + h, 0); u.push(u0, v0, u1, v0, u1, v1, u0, v1); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const bw = 41.7 / 13; for (let i = 0; i < 8; i++) { const k = i < 4 ? i + 1 : i + 5 - 1 + 1; const x = -110.8 + k * bw + (i < 4 ? 0 : 0) - CX; q(x, y + 6.6, 0.95, 2.1, i / 8, 0.5, (i + 1) / 8, 1); } q(0, y + 10.0 - 0.05, 9.4, 0.88, 0, 1 - 352 / 512, 1, 0.5);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.15 }))); m.position.set(CX, 0, -214.62); m.receiveShadow = true; return m;
}
const mod: LandmarkModule = {
  async build(ctx: GameContext): Promise<LandmarkInstance> {
    const w = V.toWorld(CX, -214); const y = ctx.terrain.heightAt(w[0], w[1]) + 0.12; const object = new THREE.Group(), low = new THREE.Group(); for (const o of [object, low]) { o.position.set(V.ox, 0, V.oz); o.rotation.y = V.ry; }
    const b = new Builder(); church(b, y); await tick(); object.add(toGroup(ctx, b, 'panteleimon')); const mz = mosaics(ctx, y); object.add(mz); await tick(); const l = new Builder(); l.detail = 0; church(l, y); low.add(toGroup(ctx, l, 'panteleimon-low', { cast: false }));
    const statics: StaticShape[] = [{ kind: 'poly', ring: V.ringW(RING), y0: y - 1, y1: y + H, tag: 'building' }]; for (const s of [-1, 1]) statics.push({ kind: 'poly', ring: V.ringW(rectRing(CX + (s > 0 ? 1.3 : -3.6), -215.3, CX + (s > 0 ? 3.6 : -1.3), -213.4)), y0: y - 1, y1: y + 7, tag: 'building' });
    const lamps: Lamp[] = []; const lamp = (u: number, h: number, v: number, range: number, intensity: number) => { const p = V.toWorld(u, v); lamps.push({ x: p[0], y: y + h, z: p[1], color: 0xffd9a0, range, intensity, kind: 'bulb', size: 0.3, nightOnly: true }); }; for (const s of [-1, 1]) { lamp(CX + s * 3.9, 3.4, -212.8, 12, 0.7); lamp(CX + s * 12, 1, -211.5, 18, 0.8); lamp(CX + s * 8.6, H + 1.6, CV + 6, 18, 1.1); lamp(CX + s * 8.6, H + 1.6, CV - 7, 18, 1.1); } lamp(CX, H + 6.5, CV + 6.2, 18, 1.1);
    let gone = false; void ctx.when<LightsApi>('lights').then((s) => { if (!gone) s.addGroup('landmark:panteleimon', lamps); });
    return { object, low, collision: { statics, surfaces: [] }, dispose() { gone = true; ctx.use<LightsApi>('lights')?.removeGroup('landmark:panteleimon'); const m = mz.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); disposeGroup(object); disposeGroup(low); } };
  },
};
export default mod;
