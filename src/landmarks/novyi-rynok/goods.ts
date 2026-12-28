// What lies on the counters: the Privoz stall catalogue in one BatchedMesh, four geometry levels per stall by distance, a sheet over it after closing time.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { Builder } from '../privoz/builder';
import { VARIANTS, buildIdle, buildStall, farStall, type TagSpec } from '../privoz/goods';
import { signs, type Sign } from '../privoz/mats';
import { step } from '../hist_lib/lib';
import { SX, stalls } from './layout';

const SPAN = 3; // positions in 1/32767 of ±3 m, normals in bytes, colours in 16 bits with gloss as fourth value
function pack(b: Builder) {
  const s = b.buf('m'), n = s.p.length / 3, P = new Int16Array(n * 4), N = new Int8Array(n * 4), C = new Uint16Array(n * 4), u = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 65535);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, s.p[i * 3 + k] / SPAN)) * 32767); N[i * 4 + k] = Math.round(s.n[i * 3 + k] * 127); C[i * 4 + k] = u(s.c[i * 3 + k]); } C[i * 4 + 3] = u(s.g[i]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(new THREE.Uint32BufferAttribute(s.i, 1)); return g;
}
export async function counters(ctx: GameContext, y: (x: number, z: number) => number) {
  const S = stalls(), used = [...new Set(S.map((s) => s.variant))], rows = new Map<number, THREE.BufferGeometry[]>(), tags = new Map<number, TagSpec[]>(), T = (n: string, fn: () => void) => step('novyi:' + n, fn);
  for (const v of used) { const l: THREE.BufferGeometry[] = []; rows.set(v, l); for (let q = 0; q < 3; q++) { let r!: ReturnType<typeof buildStall>; await T('stall ' + VARIANTS[v].kind + q, () => { r = buildStall(VARIANTS[v], q); }); if (!q) tags.set(v, r.tags); await T('pack ' + VARIANTS[v].kind + q, () => { l.push(pack(r.b)); if (q === 2) l.push(pack(farStall(VARIANTS[v], r.b))); }); } }
  const idle: THREE.BufferGeometry[][] = []; for (const k of [4, 5]) await T('sheet', () => { const l = [0, 1, 2].map((q) => pack(buildIdle(k, q))); idle.push([...l, l[2]]); });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }); mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.86, 0.2, vColor.a);'); }; mat.customProgramCacheKey = () => 'pz-goods4'; ctx.gfx.prepMaterial(mat);
  const uniq = [...new Set([...[...rows.values()].flat(), ...idle.flat()])], batch = new THREE.BatchedMesh(S.length, uniq.reduce((n, g) => n + g.attributes.position.count, 0), uniq.reduce((n, g) => n + g.index!.count, 0), mat), ids = new Map<THREE.BufferGeometry, number>();
  batch.name = 'novyi:goods'; batch.sortObjects = false; batch.receiveShadow = true; batch.castShadow = false; batch.userData.moving = true; for (let i = 0; i < uniq.length; i += 4) await T('upload', () => { for (const g of uniq.slice(i, i + 4)) { ids.set(g, batch.addGeometry(g)); g.dispose(); } });
  const m = new THREE.Matrix4(), sc = new THREE.Matrix4(), c = new THREE.Color(), box = new THREE.Box3(), cards: Sign[] = [];
  for (let i = 0; i < S.length; i++) { if (i % 60 === 0) await T('place', () => {}); const s = S[i], Y = y(s.x, s.z), t = 0.92 + ((i * 7) % 11) / 90; batch.addInstance(ids.get(rows.get(s.variant)![3])!); batch.setMatrixAt(i, m.makeRotationY(s.ry).setPosition(s.x, Y, s.z).multiply(sc.makeScale(SX * SPAN, SPAN, SPAN))); batch.setColorAt(i, c.setRGB(t, t, t)); box.expandByPoint(new THREE.Vector3(s.x, Y, s.z)); const cs = Math.cos(s.ry), sn = Math.sin(s.ry); for (const g of tags.get(s.variant)!) { const x = g.x * SX, z = g.z + 0.01; cards.push({ x: s.x + x * cs + z * sn, y: Y + g.y, z: s.z - x * sn + z * cs, ry: s.ry + g.ry, tilt: g.tilt, h: g.h, text: g.text, style: 'cardboard_sign' }); } }
  box.expandByScalar(3.5); batch.boundingBox = box; batch.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const seen = new Set<string>(), words = cards.filter((k) => !seen.has(k.text) && seen.add(k.text)); for (let i = 0; i < words.length; i += 2) await T('lettering', () => { signs(ctx, words.slice(i, i + 2), 'novyi').children.forEach((o) => (o as THREE.Mesh).geometry.dispose()); });
  let tagsG!: THREE.Group; await T('cards', () => { tagsG = signs(ctx, cards, 'novyi:cards'); }); tagsG.traverse((o) => { o.userData.moving = true; });
  const q = new Int8Array(S.length).fill(3), shut = new Uint8Array(S.length), last = new THREE.Vector3(1e9, 0, 0); let vs = -1, hq = -1;
  return { batch, cards: tagsG, update(c2: GameContext) {
    const h = c2.time.hours, hk = Math.floor(h * 12), p = c2.camera.position; if (hk === hq && vs === c2.settings.viewScale && last.distanceToSquared(p) < 2.2) return; hq = hk; vs = c2.settings.viewScale; last.copy(p); tagsG.visible = h > 6 && h < 17.4;
    let a0 = -1, a1 = -1, d0 = 1e9, d1 = 1e9; for (let i = 0; i < S.length; i++) { const d = (S[i].x - p.x) ** 2 + (S[i].z - p.z) ** 2; if (d < d0) { a1 = a0; d1 = d0; a0 = i; d0 = d; } else if (d < d1) { a1 = i; d1 = d; } } /* a counter of grapes is 50 000 triangles: full detail for the two nearest only */
    const k = vs * vs, R = [4.2 * 4.2 * k, 12 * 12 * k, 30 * 30 * k]; for (let i = 0; i < S.length; i++) { const s = S[i], off = h < 6 || h > s.until ? 1 : 0, dy = p.y - (y(s.x, s.z) + 1.7), d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2 + dy * dy, n = d < R[0] && (i === a0 || i === a1) ? 0 : d < R[1] ? 1 : d < R[2] ? 2 : 3; if (n === q[i] && off === shut[i]) continue; q[i] = n; shut[i] = off; batch.setGeometryIdAt(i, ids.get(off ? idle[i % 2][n] : rows.get(s.variant)![n])!); }
  }, dispose() { batch.dispose(); mat.dispose(); } };
}
