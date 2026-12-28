// Taller grass tufts scattered over terrain's own short blades (terrain-grass): sparse, coloured like the ground, within ~32 m of the camera wherever the ground cover says lawn / meadow / steppe / forest floor.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { rand01 } from '@/shared/rng';
import { leafLayer } from './layers';
import { plantMaterials } from './materials';
import { countDraw } from './meter';
import { PAVED, EARTH, ENCLOSED, type Yards } from './yards';

const CELL = 0.5, R = 32, MAX = 6000;
const SOFT = new Set(['grass']); const CRACKED = new Set(['asphalt', 'concrete']);
export class Grass {
  private meshes: { g: THREE.InstancedBufferGeometry; m: THREE.Mesh; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute }[] = [];
  private last = new THREE.Vector3(1e9, 0, 0); private ctx: GameContext; private group = new THREE.Group(); enabled = true; private yards: Yards; private ground = new Map<number, number>(); private busy = false;
  constructor(ctx: GameContext, yards: Yards) {
    this.yards = yards;
    this.ctx = ctx; this.group.name = 'veg-grass'; ctx.scene.add(this.group); const mat = plantMaterials(ctx, { name: 'grass', range: [0, 0, R * 0.55, R - 1] }).material; mat.alphaTest = 0.34; mat.depthWrite = false; // drawn after everything solid and kept out of the depth buffer: ambient occlusion would take the thin cards for walls and blacken them
    for (const [layer, h, w] of [[leafLayer('grass'), 0.19, 0.3], [leafLayer('grassDry'), 0.34, 0.3]] as const) {
      const p: number[] = [], n: number[] = [], uv: number[] = [], A: number[] = [], B: number[] = [], ix: number[] = [];
      for (let k = 0; k < 2; k++) { const an = k * 1.5 + 0.3, cx = Math.cos(an) * w, cz = Math.sin(an) * w, s = p.length / 3, off = (k - 0.5) * 0.14; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(cx * x + off * Math.sin(an), y * h - 0.015, cz * x + off); n.push(0, 1, 0); uv.push((x + 1) / 2, y); A.push(layer, 255, y * 90, k * 80); B.push(y ? 255 : 205, 128, 0, 0); } ix.push(s, s + 1, s + 2, s, s + 2, s + 3); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aA', new THREE.Uint8BufferAttribute(A, 4)); g.setAttribute('aB', new THREE.Uint8BufferAttribute(B, 4)); g.setIndex(ix);
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.name = 'veg-grass'; m.renderOrder = 40; m.onBeforeRender = () => countDraw(g); this.group.add(m); this.meshes.push({ g, m, a, b });
    }
  }
  invalidate() { this.last.set(1e9, 0, 0); this.ground.clear(); }
  update() {
    const b = this.ctx.busy.count > 0; if (b !== this.busy) { this.busy = b; this.invalidate(); } // road and yard tiles arrived: classify again
    const f = this.ctx.camera.position; if (Math.hypot(f.x - this.last.x, f.z - this.last.z, f.y - this.last.y) < 3) return; this.last.copy(f);
    const t = this.ctx.terrain as GameContext['terrain'] & { coverAt?(x: number, z: number): number }; const road = this.ctx.use<{ surfaceAt(x: number, z: number): { kind: string | null; lift?: number } }>('roads'); const n = [0, 0];
    const lm = this.ctx.use<{ cleared(l: string, x: number, z: number): boolean }>('landmarks');
    const h = t.heightAt(f.x, f.z); this.group.visible = this.enabled && !!t.coverAt && f.y - h < R; if (!this.group.visible) return;
    const ox = Math.round(f.x / 64) * 64, oz = Math.round(f.z / 64) * 64; const c0 = Math.floor((f.x - R) / CELL), c1 = Math.ceil((f.x + R) / CELL), r0 = Math.floor((f.z - R) / CELL), r1 = Math.ceil((f.z + R) / CELL);
    // ground under each half-metre cell: bits 0–7 cover class, 256 paved or cleared, 512 cracked surface, 1024 enclosed yard. Kept while walking.
    const G = this.ground; if (G.size > 90000) G.clear(); const Y = this.yards;
    const at = (c: number, r: number) => { const k = (c + 40000) * 131072 + r + 40000; let v = G.get(k); if (v !== undefined) return v; const x = (c + 0.5) * CELL, z = (r + 0.5) * CELL; const s = road?.surfaceAt(x, z).kind, y = Y.at(x, z); v = 0;
      if (s && !SOFT.has(s)) v = 256 | (CRACKED.has(s) ? 512 : 0); else if (y & (PAVED | EARTH)) v = 256 | (y & PAVED ? 512 : 0); else if (lm?.cleared('vegetation', x, z)) v = 256; else v = (t.coverAt!(x, z) & 255) | (y & ENCLOSED ? 1024 : 0); G.set(k, v); return v; };
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const j = rand01(c, r, 5), j2 = rand01(c, r, 9), x = (c + j) * CELL, z = (r + j2) * CELL, d2 = (x - f.x) ** 2 + (z - f.z) ** 2; if (d2 > R * R) continue; const g = at(c, r); let k0 = 1, weed = 1, v = g & 255; const e = at(c - 1, r), w = at(c + 1, r), nn = at(c, r - 1), ss = at(c, r + 1); let dens = 0, dry = 0;
      if (g & 256) { const q = [e, w, nn, ss].find((a) => !(a & 256)); if (!(g & 512) || q === undefined) continue; v = q & 255; k0 = 0.45; weed = 0.16; } // a weed in a crack along the edge, never further in
      else if ((e | w | nn | ss) & 256) { k0 = 0.6; weed = 0.7; }
      if (g & 1024) { const wall = !(e & w & nn & ss & 1024) && !((e | w | nn | ss) & 256); k0 *= wall ? 0.85 : 0.5; weed *= wall ? 0.7 : 0.1; } // yards are trodden bare: grass keeps to the foot of the walls
      if (v === 5) { dens = 0.1; dry = 0.02; } else if (v === 15) { dens = 0.28; dry = 0.45; } else if (v === 4) { dens = 0.24; dry = 0.72; } else if (v === 6) { dens = 0.16; dry = 0.12; } else if (v === 11) { dens = 0.24; dry = 0.3; } else if (v === 8) { dens = 0.12; dry = 0.1; } else if (v === 7) { dens = 0.07; dry = 0.35; }
      if (!dens) continue; const patch = 0.55 + 0.9 * rand01(Math.floor(x / 4), Math.floor(z / 4), 3); if (rand01(c, r, 1) > dens * patch * weed) continue; const k = rand01(c, r, 2) < dry ? 1 : 0; if (n[k] >= MAX) continue;
      const y0 = t.heightAt(x, z), sl = Math.hypot(t.heightAt(x + 1, z) - y0, t.heightAt(x, z + 1) - y0); if (rand01(c, r, 4) < (sl - 0.15) * 2.2) continue; // thin on rough slopes
      const o = n[k]++ * 4, q = this.meshes[k], y = y0; q.a.array[o] = x - ox; q.a.array[o + 1] = y; q.a.array[o + 2] = z - oz; q.a.array[o + 3] = ( 0.45 + 0.8 * rand01(c, r, 7) ) * (0.75 + 0.5 * patch) * (v === 7 ? 0.62 : 1) * k0; q.b.array[o] = j * 6.28; q.b.array[o + 1] = k * 0.5 + 0.5 * rand01(c, r, 6); q.b.array[o + 2] = v; q.b.array[o + 3] = 16;
    }
    this.meshes.forEach((q, k) => { q.g.instanceCount = n[k]; q.m.visible = n[k] > 0; q.m.position.set(ox, 0, oz); q.m.updateMatrixWorld(); for (const a of [q.a, q.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * 4); a.needsUpdate = true; } });
  }
}
