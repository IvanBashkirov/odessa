// pnpm exec tsx assets-src/opera/mid.ts — light copies of the opera's figures for the view from across the square (beyond ~35 m).
// data/work/opera/sculpt/<name>.json (written by sculpt.ts) -> public/assets/models/opera-sculpture-mid.glb
import fs from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
const T: Record<string, number> = { keymask: 90, festoon: 120, putto: 260, muse: 420, cartouche: 260, bust_pushkin: 160, bust_glinka: 160, bust_griboyedov: 160, bust_gogol: 160, melpomene: 1000, panther: 560, panther2: 560, orpheus: 800, terpsichore: 800, comedy: 900, tragedy: 900 };
const LOW: Record<string, number> = { melpomene: 280, panther: 130, panther2: 130, orpheus: 180, terpsichore: 180, comedy: 180, tragedy: 180 }; // for the version beyond 250 m: '<name>_l'
await MeshoptSimplifier.ready;
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(); let total = 0;
for (const [n, t] of [...Object.entries(T), ...Object.entries(LOW).map(([k, v]): [string, number] => [k + '_l', v])]) {
  const m = JSON.parse(fs.readFileSync(`data/work/opera/sculpt/${n.replace('_l', '')}.json`, 'utf8')) as { pos: number[]; nor: number[]; ao: number[]; ind: number[] };
  const P = new Float32Array(m.pos), N = new Float32Array(m.nor); let I = MeshoptSimplifier.simplify(new Uint32Array(m.ind), P, 3, t * 3, 1)[0];
  if (I.length > t * 3 * 1.25) I = MeshoptSimplifier.simplifySloppy(new Uint32Array(m.ind), P, 3, null, t * 3, 1)[0];
  const map = new Map<number, number>(), ix = Array.from(I, (v) => { let q = map.get(v); if (q === undefined) map.set(v, (q = map.size)); return q; });
  const nv = map.size, p = new Float32Array(nv * 3), q = new Float32Array(nv * 3), c = new Uint8Array(nv * 4);
  for (const [v, k] of map) { for (let i = 0; i < 3; i++) { p[k * 3 + i] = P[v * 3 + i]; q[k * 3 + i] = N[v * 3 + i]; } const a = Math.round(Math.min(1, m.ao[v]) * 255); c.set([a, a, a, 255], k * 4); }
  const acc = (a: any, ty: any, norm = false) => doc.createAccessor().setArray(a).setType(ty).setNormalized(norm).setBuffer(buf);
  scene.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(doc.createPrimitive().setAttribute('POSITION', acc(p, 'VEC3')).setAttribute('NORMAL', acc(q, 'VEC3')).setAttribute('COLOR_0', acc(c, 'VEC4', true)).setIndices(acc(new Uint16Array(ix), 'SCALAR')))));
  total += ix.length / 3; console.log(n, m.ind.length / 3, '->', ix.length / 3);
}
await new NodeIO().write('public/assets/models/opera-sculpture-mid.glb', doc); console.log('total', total, fs.statSync('public/assets/models/opera-sculpture-mid.glb').size, 'bytes');
