// «Подивись на моє вікно»: the camera climbs to one window of the house, at dusk, with the light on.
import * as THREE from 'three';
import type { Pin } from '../api';
import type { Game } from './game';
import { save, touch } from './save';
import { h } from '@/systems/ui/dom';
import { L, tx } from './text';
const D = Math.PI / 180;

/** curtains, a geranium, somebody's lamp, and the cat */
function windowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const g = c.getContext('2d')!;
  const l = g.createRadialGradient(140, 110, 8, 130, 190, 270); l.addColorStop(0, '#fff3cf'); l.addColorStop(0.35, '#ffd894'); l.addColorStop(1, '#c97f3a'); g.fillStyle = l; g.fillRect(0, 0, 256, 384);
  g.fillStyle = '#a4642e55'; g.fillRect(152, 170, 78, 214); g.fillStyle = '#8a4c2266'; for (let i = 0; i < 6; i++) g.fillRect(158 + i * 11, 190, 8, 60); // a bookcase
  g.fillStyle = '#f2b866'; g.beginPath(); g.moveTo(112, 66); g.lineTo(168, 66); g.lineTo(184, 104); g.lineTo(96, 104); g.fill(); g.fillRect(138, 0, 3, 66); // the orange lampshade
  for (const [x, s] of [[0, 1], [256, -1]] as const) { // tulle
    const t = g.createLinearGradient(x, 0, x + 78 * s, 0); t.addColorStop(0, '#fff8e6e8'); t.addColorStop(1, '#fff4d870'); g.fillStyle = t; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 92 * s, 0); g.quadraticCurveTo(x + 70 * s, 200, x + 40 * s, 384); g.lineTo(x, 384); g.fill();
    g.strokeStyle = '#c9905a55'; g.lineWidth = 2; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x + i * 14 * s, 0); g.quadraticCurveTo(x + i * 11 * s, 200, x + i * 6.5 * s, 384); g.stroke(); }
  }
  g.fillStyle = '#7a3a1c'; g.fillRect(84, 334, 40, 34); g.fillStyle = '#31461f'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(76 + i * 7, 322 - (i % 3) * 13, 11, 7, i, 0, 7); g.fill(); } g.fillStyle = '#c23a2c'; for (const [x, y] of [[84, 288], [106, 280], [122, 294]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  g.fillStyle = '#2a1c14'; g.beginPath(); g.ellipse(176, 344, 24, 26, 0, 0, 7); g.fill(); g.beginPath(); g.arc(176, 308, 14, 0, 7); g.fill(); g.beginPath(); g.moveTo(163, 302); g.lineTo(166, 286); g.lineTo(175, 297); g.lineTo(184, 286); g.lineTo(189, 303); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let mats: { glow: THREE.MeshStandardMaterial; frame: THREE.MeshStandardMaterial } | null = null;
function windowMesh(g: Game): THREE.Group {
  if (!mats) {
    const map = windowTexture();
    mats = { glow: new THREE.MeshStandardMaterial({ color: 0x0a0806, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1.15, roughness: 0.4 }), frame: new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.7 }) };
    g.ctx.gfx.prepMaterial(mats.glow); g.ctx.gfx.prepMaterial(mats.frame);
  }
  const o = new THREE.Group(), W = 1.2, H = 1.8, q = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mats.glow); q.position.z = 0.05; o.add(q);
  const bar = (x: number, y: number, w: number, hh: number, d = 0.1) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mats!.frame); b.position.set(x, y, 0.06); o.add(b); };
  bar(-W / 2, 0, 0.09, H + 0.09); bar(W / 2, 0, 0.09, H + 0.09); bar(0, H / 2, W, 0.09); bar(0, -H / 2, W, 0.09); bar(0, 0.32, W, 0.055); bar(0, -0.3, 0.055, H * 0.68); bar(0, -H / 2 - 0.09, W + 0.24, 0.07, 0.3);
  // the sashes of a real window, which the light would otherwise paint over
  const n = o.children.length; bar(0, 0, 0.1, H, 0.05); bar(0, H * 0.19, W, 0.06, 0.05); bar(0, -H * 0.16, W, 0.035, 0.05); for (const x of [-1, 1]) bar(x * (W / 2 - 0.03), 0, 0.06, H, 0.05); for (const y of [-1, 1]) bar(0, y * (H / 2 - 0.03), W, 0.06, 0.05);
  o.children.forEach((c, i) => { if (i >= n) { c.userData.real = true; c.visible = false; } });
  return o;
}
interface Wall { p: THREE.Vector3; n: THREE.Vector3; base: number; top: number; levels: number; step: number; id: string; bx: number; bz: number }
/** the facade the pin looks at */
export function findWall(g: Game, pin: { x: number; z: number; h: number }): Wall | null {
  const y = g.ground(pin.x, pin.z), b = g.ctx.use<any>('buildings');
  for (const up of [5, 3, 8]) for (const a of [0, 12, -12, 28, -28, 50, -50, 90, -90, 180]) {
    const r = (pin.h + a) * D, hit = g.col.raycast(new THREE.Vector3(pin.x, y + up, pin.z), new THREE.Vector3(Math.sin(r), 0, -Math.cos(r)), 45);
    if (!hit || Math.abs(hit.normal.y) > 0.4) continue;
    const n = hit.normal.clone().setY(0).normalize(); if (n.x * Math.sin(r) - n.z * Math.cos(r) > 0) n.negate();
    const i = b?.at?.(hit.point.x - n.x * 0.8, hit.point.z - n.z * 0.8); if (!i || i.height < 2.5) continue;
    const levels = Math.max(1, Math.round(i.levels || i.height / 3)); return { p: hit.point.clone(), n, base: i.baseY, top: i.topY, levels, step: i.height / levels, id: i.id, bx: i.x, bz: i.z };
  }
  return null;
}

interface Pane { a: number; y: number; w: number; h: number; d: number }
/** The real windows of this wall. Facade meshes free their arrays after upload, so the one house is built again in the
 *  buildings layer's own worker (same input, same facade) and its glass is read. */
async function realWindows(g: Game, w: Wall, side: THREE.Vector3): Promise<Pane[]> {
  const out: { x0: number; x1: number; y0: number; y1: number; d: number }[] = [], T = g.ctx.terrain, S = 512;
  const [ix, f] = await Promise.all(['index', `t/${Math.floor(w.bx / S)}_${Math.floor(w.bz / S)}`].map((n) => fetch(`/data/buildings/${n}.json`).then((r) => (r.ok ? r.json() : null))));
  const rec = f?.b?.find((b: any) => (b.o ?? b.i) === w.id); if (!rec || !ix) return [];
  const ox = Math.floor(w.bx / S) * S, oz = Math.floor(w.bz / S) * S, gr: number[] = []; for (const r of [rec.r, ...(rec.h ?? [])]) for (let i = 0; i < r.length; i += 2) gr.push(T.heightAt(r[i] / 100 + ox, r[i + 1] / 100 + oz));
  const wk = new Worker(new URL('../../buildings/worker.ts', import.meta.url), { type: 'module' });
  const res: any = await new Promise((done) => { const t = setTimeout(() => done(null), 12000); wk.onmessage = (e) => { clearTimeout(t); done(e.data?.result); }; wk.onerror = () => { clearTimeout(t); done(null); }; wk.postMessage({ id: 1, payload: { kind: 'near', recs: [rec], ground: new Float32Array(gr), ox, oz, kinds: ix.districtKinds } }); });
  wk.terminate(); const G = res?.near?.glass; if (!G) return [];
  const p = G.pos as Float32Array, P = [0, 0, 0].map(() => new THREE.Vector3()), v = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i + 2 < G.idx.length; i += 3) {
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) { const q = G.idx[i + k] * 3; P[k].set(p[q], p[q + 1], p[q + 2]); v.copy(P[k]).sub(w.p); const d = v.x * w.n.x + v.z * w.n.z, a = v.x * side.x + v.z * side.z; ok = d > -0.75 && d < 0.45 && Math.abs(a) < 42 && P[k].y > w.base + 0.4 && P[k].y < w.top + 0.5; }
    if (!ok) continue; n.crossVectors(e.subVectors(P[1], P[0]), v.subVectors(P[2], P[0])).normalize(); if (Math.abs(n.x * w.n.x + n.z * w.n.z) < 0.95) continue;
    const A = P.map((q) => (q.x - w.p.x) * side.x + (q.z - w.p.z) * side.z), Y = P.map((q) => q.y); out.push({ x0: Math.min(...A), x1: Math.max(...A), y0: Math.min(...Y), y1: Math.max(...Y), d: (P[0].x - w.p.x) * w.n.x + (P[0].z - w.p.z) * w.n.z });
  }
  // panes of one window touch or nearly touch
  for (let again = true; again;) { again = false; for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) { const a = out[i], b = out[j], G = 0.2; if (a.x0 < b.x1 + G && b.x0 < a.x1 + G && a.y0 < b.y1 + G && b.y0 < a.y1 + G) { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.d = Math.max(a.d, b.d); out.splice(j, 1); again = true; } } }
  return out.map((q) => ({ a: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2, w: q.x1 - q.x0, h: q.y1 - q.y0, d: q.d })).filter((q) => q.w > 0.45 && q.w < 3.4 && q.h > 0.6 && q.h < 3.6);
}

export async function lookAtWindow(g: Game, pin: Pin): Promise<boolean> {
  if (g.cine.on) return false;
  const p = g.pos;
  if (Math.hypot(p.x - pin.x, p.z - pin.z) > 70) {
    g.map?.goTo({ x: pin.x, z: pin.z, heading: pin.h, title: pin.name });
    const T = performance.now(); while (performance.now() - T < 25000) { await zz(300); if (g.free && Math.hypot(p.x - pin.x, p.z - pin.z) < 70) break; }
  }
  let w = findWall(g, pin); for (let i = 0; !w && i < 8; i++) { await zz(500); w = findWall(g, pin); }
  if (!w) { g.toast(tx('No wall to look at here. Stand facing the house and pin it again.', 'Тут немає стіни навпроти. Станьте обличчям до будинку й позначте ще раз.', 'Напротив нет стены. Станьте лицом к дому и отметьте ещё раз.'), 'house', 5000); return false; }
  const W = w, { ctx } = g, side = new THREE.Vector3(-W.n.z, 0, W.n.x), v = { floor: Math.min(W.levels, pin.window?.floor ?? Math.min(W.levels, 3)), along: pin.window?.along ?? 0 };
  const real = await realWindows(g, W, side).catch((e) => { console.warn('[gameplay] windows', e); return [] as Pane[]; });
  const hours = ctx.time.hours, speed = ctx.time.speed; if (!g.cine.hold()) return false;
  ctx.time.set(20.15); ctx.time.speed = 0;
  const o = windowMesh(g); ctx.scene.add(o); o.rotation.y = Math.atan2(W.n.x, W.n.z);
  const lamp = ctx.use<any>('lights')?.dynamic?.({ color: new THREE.Color(0xffc27a), range: 9, cone: 0, intensity: 1.1 });
  const cur = { floor: v.floor, along: v.along }, at = new THREE.Vector3(), eye = new THREE.Vector3(); let t = 0, back = 9.5;
  const yOf = (f: number) => W.base + (f - 1) * W.step + W.step * 0.52 + 0.25; let sel: Pane | null = null;
  const floorOf = (y: number) => THREE.MathUtils.clamp(Math.round((y - W.base - W.step * 0.52 - 0.25) / W.step) + 1, 1, W.levels);
  if (real.length) { sel = real.reduce((a, b) => (Math.hypot(b.a - v.along, (b.y - yOf(v.floor)) * 1.5) < Math.hypot(a.a - v.along, (a.y - yOf(v.floor)) * 1.5) ? b : a)); o.children.forEach((c, i) => { c.visible = i === 0 || !!c.userData.real; }); }
  /** the next window that way */
  const step = (dx: number, dy: number) => { let b: Pane | null = null, bs = 1e9; for (const q of real) { if (q === sel) continue; const a = q.a - sel!.a, y = q.y - sel!.y, f = dx ? a * dx : y * dy, c = dx ? Math.abs(y) : Math.abs(a); if (f < 0.4 || (dx ? c > 1.3 : c > 4)) continue; const s = f + c * 2.2; if (s < bs) { bs = s; b = q; } } if (b) sel = b; };
  const sync = () => { if (!sel) return; v.along = sel.a; v.floor = floorOf(sel.y); };  sync(); Object.assign(cur, v); let cy = sel ? sel.y : yOf(v.floor);
  const place = () => { at.copy(W.p).addScaledVector(side, cur.along); at.y = cy; };
  const room = () => { place(); const h1 = g.col.raycast(at.clone().addScaledVector(W.n, 0.6), W.n, 14); back = Math.max(3.2, Math.min(9.5, (h1?.distance ?? 14) - 0.8)); }; room();
  const foot = W.p.clone().addScaledVector(W.n, Math.min(11, back + 2)).addScaledVector(side, 3); foot.y = g.ground(foot.x, foot.z) + 1.6;
  const T = (en: string, uk: string, ru: string) => L(tx(en, uk, ru)), info = h('p');
  const ui = h('div.gp-win', null, h('h3', null, pin.name), info, h('p.k', null, h('kbd', null, '←'), h('kbd', null, '→'), h('kbd', null, '↑'), h('kbd', null, '↓'), ` ${T('find your window', 'знайдіть своє вікно', 'найдите своё окно')}   `, h('kbd', null, 'Enter'), ` ${T('this one', 'оце', 'вот оно')}   `, h('kbd', null, 'Esc'), ` ${T('back down', 'униз', 'вниз')}`)); g.layer.append(ui);
  const say = () => { info.textContent = T(`Floor ${v.floor} of ${W.levels}`, `${v.floor} поверх із ${W.levels}`, `${v.floor} этаж из ${W.levels}`); }; say();
  const kept = await new Promise<boolean>((done) => {
    const key = (e: KeyboardEvent) => {
      const k = e.key; if (!/^(Arrow|Enter|Escape)/.test(k)) return; e.preventDefault(); e.stopImmediatePropagation();
      if (sel) { if (k === 'ArrowUp') step(0, 1); if (k === 'ArrowDown') step(0, -1); if (k === 'ArrowLeft') step(1, 0); if (k === 'ArrowRight') step(-1, 0); sync(); } else {
      if (k === 'ArrowUp') v.floor = Math.min(W.levels, v.floor + 1); if (k === 'ArrowDown') v.floor = Math.max(1, v.floor - 1);
      if (k === 'ArrowLeft') v.along += sgn * 0.5; if (k === 'ArrowRight') v.along -= sgn * 0.5; v.along = THREE.MathUtils.clamp(v.along, -40, 40); } say();
      if (k === 'Enter' || k === 'Escape') { removeEventListener('keydown', key, true); off(); done(k === 'Enter'); }
    };
    const sgn = 1; addEventListener('keydown', key, true);
    const tick = (dt: number) => {
      t += dt; const u = Math.min(1, t / 6), e = u * u * (3 - 2 * u); const k = 1 - Math.exp(-dt * 4); cur.floor += (v.floor - cur.floor) * k; cur.along += (v.along - cur.along) * k; cy += ((sel ? sel.y : yOf(v.floor)) - cy) * k; place();
      if (sel) { o.position.copy(W.p).addScaledVector(side, sel.a).addScaledVector(W.n, sel.d - 0.046); o.position.y = sel.y; o.scale.set(sel.w / 1.2, sel.h / 1.8, 1); mats!.glow.emissiveMap!.repeat.y = THREE.MathUtils.clamp((sel.h / sel.w) / 1.5, 0.74, 1); } else o.position.copy(at); eye.copy(at).addScaledVector(W.n, back).addScaledVector(side, 1.6 * Math.sin(t * 0.12)); eye.y += 0.7;
      g.cine.live.pos.lerpVectors(foot, eye, e); g.cine.live.look.copy(at); if (u < 1) g.cine.live.look.y -= (1 - e) * 1.2; g.cine.live.fov = 58 - 16 * e;
      if (lamp) { lamp.position?.copy(at).addScaledVector(W.n, 0.7); lamp.direction?.copy(W.n); }
      if (!g.cine.on) { removeEventListener('keydown', key, true); off(); done(false); }
    };
    g.ticks.push(tick); const off = () => { const i = g.ticks.indexOf(tick); if (i >= 0) g.ticks.splice(i, 1); }; void ctx;
  });
  let saved = false; const mine = save.pins.find((q) => q.id === pin.id);
  if (kept && mine) { mine.window = { floor: v.floor, along: Math.round(v.along * 10) / 10 }; saved = true; touch(); g.pic(pin.id); await zz(700); }
  ui.remove(); o.removeFromParent(); o.traverse((q) => (q as THREE.Mesh).geometry?.dispose()); lamp?.remove?.(); lamp?.dispose?.(); g.cine.end(); ctx.time.speed = speed; ctx.time.set(hours);
  if (saved) g.toast(tx('The light will be on when you come back.', 'Світло горітиме, коли повернетеся.', 'Свет будет гореть, когда вернётесь.'), 'house', 4500);
  return saved;
}
export const zz = (ms: number) => new Promise((r) => setTimeout(r, ms));
