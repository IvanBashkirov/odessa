// Odesa National Academic Opera and Ballet Theatre — Fellner & Helmer, 1884–1887.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { Mason, column, disposeTree, landmarkMaterial, stats, type LandmarkModule } from '@/systems/landmarks/kit';
import type { LightsApi } from '@/systems/atmosphere/api';
import { makeFrame, outline, PORT, PORT_Z, PORCH_X, WING_X, WING_Z0, WING_Z1, PORCH_PIERS, PORCH_PW } from './plan';
import { C, newSpots, warmGlass } from './facade';
import { buildOpera } from './building';
import { buildLow } from './low';
import { Lean, casters, leanFigures, leanMeshes, leanParts } from './lean';

let sculptures: Promise<Map<string, THREE.BufferGeometry>> | null = null;
/** Shared by the opera, Palais-Royal and Passage: the SDF-sculpted figures of assets-src/opera/sculpt.ts */
export function loadSculptures() {
  return (sculptures ??= loadFigures('opera-sculpture').then((m) => { if (!m.size) sculptures = null; return m; }));
}
async function loadFigures(file: string): Promise<Map<string, THREE.BufferGeometry>> {
  const m = new Map<string, THREE.BufferGeometry>();
  try {
    const g = await new GLTFLoader().loadAsync(`/assets/models/${file}.glb`), all: THREE.Mesh[] = []; g.scene.traverse((o: any) => { if (o.isMesh) all.push(o); }); let t = performance.now();
    for (const o of all) { // plain arrays: the packed colours in the shared buffer read as NaN floats
      const geo = o.geometry, c = geo.attributes.color, q = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) q.fill(Math.pow(c.getX(i), 0.6), i * 3, i * 3 + 3); geo.setAttribute('color', new THREE.BufferAttribute(q, 3));
      for (const k of ['position', 'normal']) { const a = geo.attributes[k] as any; if (a.isInterleavedBufferAttribute) geo.setAttribute(k, a.clone()); }
      m.set(o.name || o.parent!.name, geo); if (performance.now() - t > 4) { await new Promise((r) => setTimeout(r)); t = performance.now(); }
    }
  } catch (e) { console.error('[opera] ' + file, e); m.clear(); }
  return m;
}
export function sculptMaterial(ctx: GameContext, color: number, name = 'stone', rough = 0.8): THREE.Material {
  void name; const m = new THREE.MeshStandardMaterial({ color, roughness: rough, vertexColors: true }); return ctx.gfx.prepMaterial(m);
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const f0 = makeFrame(0), a = f0.toWorld(-12, 12), c = f0.toWorld(12, 12); const y = Math.max(ctx.terrain.heightAt(a.x, a.z), ctx.terrain.heightAt(c.x, c.z));
    const f = makeFrame(y + 0.12), sp = newSpots(), object = new THREE.Group(), near = new THREE.Group(), extra: THREE.Material[] = []; object.add(near); near.userData.shadow = 'none';
    // ~5 ms at a time: the game goes on while the theatre is being built
    let t0 = performance.now(); const breathe = async () => { if (performance.now() - t0 > 4) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } };
    const spread = async <T>(g: Generator<void, T>, each?: () => void): Promise<T> => { for (;;) { const r = g.next(); if (r.done) return r.value; each?.(); await breathe(); } };

    // ── near: everything, in portions (the loader joins them again)
    const b = new Mason('stone', C.trim), flush = (min: number) => { if (b.triangles > min) { warmGlass(b); near.add(b.build(ctx, { frame: f, name: 'opera' })); } };
    // the generator holds on to one mason, so a portion is cut by emptying that mason
    await spread(buildOpera(b, sp), () => flush(6000)); flush(0);
    const inst = async (name: string, ms: THREE.Matrix4[], fn: (m: Mason) => void) => { const m = new Mason('stone', C.trim); fn(m); near.add(m.buildInstanced(ctx, ms, { frame: f, name: 'opera:' + name })); await breathe(); };
    await inst('tuscan', sp.tuscan, (m) => { m.color(0xe6dbc0); column(m, 'tuscan', { H: 2.8, D: 0.44, segs: 11 }); });
    await inst('ionic', sp.ionic, loggiaIonic);
    await inst('corinthian', sp.corinthian, (m) => column(m, 'corinthian', { H: 6.9, D: 0.72, segs: 26 }));
    await inst('baluster', sp.baluster, (m) => m.lathe([[0.075, 0], [0.075, 0.06], [0.045, 0.1], [0.08, 0.28], [0.036, 0.57], [0.072, 0.66], [0.072, 0.7]], 5));
    await inst('urn', sp.urn, (m) => { m.block(0, 0, 0, 0.46, 0.14, 0.46, 0.02); m.lathe([[0.2, 0.14], [0.12, 0.2], [0.1, 0.32], [0.2, 0.4], [0.36, 0.62], [0.4, 0.82], [0.34, 0.92], [0.24, 1.0], [0.3, 1.08], [0.3, 1.12], [0.14, 1.2], [0.09, 1.3], [0.13, 1.38], [0, 1.52]], 14); });
    const geos = await loadSculptures(), mat = sculptMaterial(ctx, C.sculpt); extra.push(mat); t0 = performance.now();
    const grp = new THREE.Group(); f.matrix.decompose(grp.position, grp.quaternion, grp.scale); near.add(grp);
    for (const [name, ms] of sp.sculpt) {
      const g = geos.get(name); if (!g) { console.warn('[opera] missing sculpture', name); continue; }
      // three needs separate meshes for mirrored matrices: InstancedMesh cannot flip winding per instance
      for (const flip of [false, true]) { const sel = ms.filter((m) => m.determinant() < 0 === flip); if (!sel.length) continue; const gg = flip ? flipped(g) : g; const im = new THREE.InstancedMesh(gg, mat, sel.length); sel.forEach((m, i) => im.setMatrixAt(i, m)); im.name = 'opera:' + name; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); await breathe(); }
    }

    // ── from across the square: the lean shell, which also casts the shadow at every distance
    const lb = new Lean('stone', C.trim), sp2 = newSpots(); const cut = () => { if (lb.triangles > 6000) lb.take(ctx); }; await spread(buildOpera(lb, sp2), cut); await spread(leanParts(lb, sp2), cut);
    const mid = await spread(leanMeshes(ctx, lb, f)); const mg = await loadFigures('opera-sculpture-mid'); await breathe(); const figs = leanFigures(mg, sp2, mat); if (figs) { figs.receiveShadow = true; mid.add(figs); }
    mid.name = 'mid'; mid.userData.moving = true; /* stays a separate object: update() swaps it with the near one */ mid.visible = false; object.add(mid, casters(mid)); await breathe();
    // flag on the stage tower
    const flagMat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })); extra.push(flagMat);
    const fg = new THREE.PlaneGeometry(3.6, 2.4, 14, 4), fc = new Float32Array(fg.attributes.position.count * 3), blue = new THREE.Color(0x2f66b8), yel = new THREE.Color(0xf2c63c); const rest = (fg.attributes.position.array as Float32Array).slice();
    for (let i = 0; i < fc.length / 3; i++) (rest[i * 3 + 1] > 0.01 ? blue : yel).toArray(fc, i * 3); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3)); const flag = new THREE.Mesh(fg, flagMat); flag.position.set(1.85, 46.1, -56.8); flag.frustumCulled = false; flag.userData.moving = true; const fgrp = new THREE.Group(); fgrp.position.copy(grp.position); fgrp.quaternion.copy(grp.quaternion); fgrp.userData.moving = true; fgrp.add(flag); object.add(fgrp); await breathe();

    await breathe(); const lowM = new Mason('stone', C.trim); buildLow(lowM, sp2); const low = lowM.build(ctx, { frame: f, name: 'opera:low', shadow: true }), lf = leanFigures(mg, sp2, mat, true); if (lf) { lf.castShadow = lf.receiveShadow = true; low.add(lf); } await breathe();
    const toW = (l: (typeof sp.lamps)[number]) => { const p = f.toWorld(l.x, l.z); return { ...l, x: p.x, y: f.y + l.y, z: p.z }; };
    let lit = false; const lamps = sp.lamps.map(toW);
    const tryLights = () => { const L = ctx.use<LightsApi>('lights'); if (!lit && L?.addGroup) { L.addGroup('landmark:opera', lamps); lit = true; } }; tryLights();
    const s = stats(near), q = stats(mid); console.log(`[opera] near ${s.tris}, mid ${q.tris} tris in ${q.calls} meshes, ${lamps.length} lamps; low ${stats(low).tris}`);
    // near <-> lean, by how large a metre is on screen (a zoomed photo camera counts as nearer)
    let home: THREE.Object3D | undefined, lean = false; const inv = f.matrix.clone().invert(), eye = new THREE.Vector3();
    const swap = (cam: THREE.PerspectiveCamera) => {
      eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv); const d = Math.hypot(Math.max(Math.abs(eye.x) - 41, 0), Math.max(eye.z - 11, -80 - eye.z, 0), Math.max(eye.y - 25, 0)) * Math.tan(((cam.fov || 60) * Math.PI) / 360) / 0.577;
      const want = d > (lean ? 30 : 33); if (want === lean && mid.visible === lean) return; lean = want; mid.visible = lean; for (const c of home!.children) if (c.name !== 'shade') c.visible = !lean;
    };
    return {
      object, low, collision: collision(f),
      update(_dt, c2) { tryLights(); if (!object.visible) return; if (home ??= object.getObjectByName('thrift')) swap(c2.camera as THREE.PerspectiveCamera); const t = ctx.elapsed, w = c2.gfx.uniforms.uWind.value, p = fg.attributes.position as THREE.BufferAttribute; flag.rotation.y = -f.matrix.elements[2] - Math.atan2(w.y, w.x || 0.01) * 0.6; for (let i = 0; i < p.count; i++) { const x = rest[i * 3] + 1.8; p.setZ(i, Math.sin(x * 2.1 - t * 5) * 0.13 * x * 0.55 + Math.sin(x * 3.7 - t * 7.3 + rest[i * 3 + 1]) * 0.04 * x); p.setY(i, rest[i * 3 + 1] - x * x * 0.02); } p.needsUpdate = true; fg.computeVertexNormals(); },
      dispose() { disposeTree(object); disposeTree(low); extra.forEach((m) => m.dispose()); if (lit) ctx.use<LightsApi>('lights')?.removeGroup('landmark:opera'); sculptures = null; },
    };
  },
};
export default mod;
function flipped(g: THREE.BufferGeometry) { const q = g.clone(), i = q.index!.array as Uint16Array; const n = i.slice(); for (let k = 0; k < n.length; k += 3) { const t = n[k + 1]; n[k + 1] = n[k + 2]; n[k + 2] = t; } q.setIndex(new THREE.BufferAttribute(n, 1)); return q; }
void landmarkMaterial;
/** Ionic column of the upper loggias, 4.25 m: real volutes, but light enough for 44 of them */
function loggiaIonic(m: Mason) {
  const R = 0.23, T = 0.195, y1 = 3.96, sg = 12; m.box(-0.31, 0, -0.31, 0.31, 0.09, 0.31);
  m.lathe([[0.28, 0.09], [0.3, 0.13], [0.28, 0.17], [0.245, 0.19], [0.265, 0.23], [R, 0.27], [R, 1.5], [0.222, 2.6], [T, y1], [T + 0.02, y1 + 0.02], [T, y1 + 0.05], [T, y1 + 0.09], [0.255, y1 + 0.18]], sg);
  for (const s of [-1, 1]) for (const f of [-1, 1]) m.at({ x: s * 0.245, y: y1 + 0.13, z: 0, ry: f < 0 ? Math.PI : 0 }, () => { m.at({ rx: Math.PI / 2 }, () => m.lathe([[0.085, 0], [0.105, 0.14], [0.125, 0.2], [0.125, 0.225], [0.1, 0.225], [0.095, 0.205], [0.06, 0.205], [0.05, 0.225], [0, 0.235]], 11)); });
  m.box(-0.25, y1 + 0.17, -0.21, 0.25, y1 + 0.24, 0.21, ''); m.block(0, y1 + 0.24, 0, 0.56, 0.05, 0.52, 0.012, true);
}

function collision(f: ReturnType<typeof makeFrame>): { statics: StaticShape[]; surfaces: SurfacePatch[] } {
  const statics: StaticShape[] = [f.poly(outline(), -3, 17, 'building')], surfaces: SurfacePatch[] = [];
  for (const s of [-1, 1]) {
    statics.push(f.rect(s * 2.4, PORT_Z - 1.15, s * PORT, PORT_Z, -1, 7), f.rect(s * 3.95, PORT_Z, s * 6.15, 8.5, -1, 7), f.rect(s * (PORT - 0.9), 0, s * PORT, 1.4, -1, 7), f.rect(s * (PORT - 0.9), 5.8, s * PORT, PORT_Z, -1, 7), f.rect(s * 3.6, 9.0, s * 6.6, 11.3, -1, 5));
    const zc = (WING_Z0 + WING_Z1) / 2; void zc;
    for (const z of PORCH_PIERS) statics.push(f.rect(s * (PORCH_X - 0.7), z - PORCH_PW / 2, s * (PORCH_X + 0.7), z + PORCH_PW / 2, -2, 5));
    for (const [z0, z1] of [[WING_Z0 - 0.1, WING_Z0 - 0.7], [WING_Z1 + 0.1, WING_Z1 + 0.7]]) statics.push(f.rect(s * WING_X, z0, s * (WING_X + 0.85), z1, -2, 5), f.rect(s * (PORCH_X - 0.85), z0, s * PORCH_X, z1, -2, 5));
    surfaces.push(f.surface([s * WING_X, WING_Z0, s * (PORCH_X + 0.2), WING_Z0, s * (PORCH_X + 0.2), WING_Z1, s * WING_X, WING_Z1], 0.03));
    surfaces.push(f.surface([s * (PORT - 0.3), 1.4, s * (PORT + 3.4), 1.4, s * (PORT + 3.4), 5.8, s * (PORT - 0.3), 5.8], (lx) => 0.45 - Math.max(0, Math.min(1, (Math.abs(lx) - PORT + 0.25) / 3.65)) * 0.42));
    for (const [x, z] of [[8.7, 11.4], [13.6, 5.6]]) statics.push(f.circle(s * x, z, 0.6, -1, 5, 'lamp'));
  }
  surfaces.push(f.surface([-PORT + 0.2, 0, PORT - 0.2, 0, PORT - 0.2, PORT_Z + 0.3, -PORT + 0.2, PORT_Z + 0.3], 0.45), f.surface([-3.8, 7, 3.8, 7, 3.8, 9.4, -3.8, 9.4], (_x, z) => (z < 8.5 ? 0.45 : z < 8.9 ? 0.3 : 0.15)), );
  return { statics, surfaces };
}
