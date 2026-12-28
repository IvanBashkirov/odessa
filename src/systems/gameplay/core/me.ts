// «Кто вы сегодня?» — the four people one can be, their portraits, and what grammar makes of it.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { CharactersApi, PlayerLook } from '@/systems/characters/api';
import type { PlayerApi } from '@/systems/player/api';
import { h } from '@/systems/ui/dom';
import type { Game } from './game';
import { L, setSex, tx } from './text';

const spec = (): any => { try { return JSON.parse(localStorage.getItem('odessa.avatar') || 'null'); } catch { return null; } };
export function readMe() { setSex(spec()?.sex === 'f' ? 'f' : 'm'); }
export const looks = (ctx: GameContext): readonly PlayerLook[] => ctx.use<CharactersApi>('characters')?.playerLooks ?? [];
/** index of the look in use */
export function lookNow(ctx: GameContext): number { const s = spec(); if (!s) return 0; const w = JSON.stringify(s); const i = looks(ctx).findIndex((l) => JSON.stringify(l.spec) === w); return i; }
export function choose(ctx: GameContext, i: number) { const l = looks(ctx)[i]; if (!l) return; if (lookNow(ctx) === i) { readMe(); return; } (ctx.player as PlayerApi).setAvatar(l.spec); readMe(); }

const pics = new Map<string, string>();
/** a passport photograph, developed once: the real figure under a window light */
async function portrait(ctx: GameContext, l: PlayerLook): Promise<string | null> {
  if (pics.has(l.id)) return pics.get(l.id)!;
  const W = 300, H = 420, C = ctx.use<CharactersApi>('characters'); if (!C) return null;
  const me = C.create(l.spec), S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 30), rt = new THREE.WebGLRenderTarget(W * 2, H * 2, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  try {
    S.background = new THREE.Color(0xd9ccb0); const k = new THREE.DirectionalLight(0xfff0d8, 3.2), f = new THREE.HemisphereLight(0xdfe8f2, 0xa08a66, 2.1); k.position.set(-2.5, 3.5, 3); S.add(k, f, me.object);
    me.play(l.spec.style.idle, { fade: 0, phase: 0.2 }); for (let i = 0; i < 80 && !me.ready; i++) await new Promise((r) => setTimeout(r, 50)); for (let i = 0; i < 3; i++) { me.update(0.05); await new Promise((r) => setTimeout(r, 30)); }
    const box = new THREE.Box3().setFromObject(me.object), top = Number.isFinite(box.max.y) && box.max.y > 1 && box.max.y < 2.4 ? box.max.y : 1.8; me.object.rotation.y = -0.35; cam.position.set(0, top * 0.7, 2.75); cam.lookAt(0, top * 0.635, 0); S.updateMatrixWorld(true);
    const R = ctx.renderer as THREE.WebGLRenderer, old = R.getRenderTarget(), auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setRenderTarget(rt); R.clear(); R.render(S, cam); const px = new Uint8Array(W * H * 16); R.readRenderTargetPixels(rt, 0, 0, W * 2, H * 2, px); R.setRenderTarget(old); R.shadowMap.autoUpdate = auto;
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d')!, im = g.createImageData(W * 2, H * 2); for (let y = 0; y < H * 2; y++) im.data.set(px.subarray((H * 2 - 1 - y) * W * 8, (H * 2 - y) * W * 8), y * W * 8); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0);
    const u = c.toDataURL('image/jpeg', 0.88); pics.set(l.id, u); return u;
  } catch (e) { console.warn('[gameplay] portrait', e); return null; } finally { rt.dispose(); me.object.removeFromParent(); me.dispose(); }
}

/** four portraits side by side; the picked one is worn at once */
export function picker(g: Game, picked?: (i: number) => void): HTMLElement {
  const now = Math.max(0, lookNow(g.ctx)), row = h('div.gp-who');
  looks(g.ctx).forEach((l, i) => {
    const img = h<HTMLImageElement>('img', { alt: '' }); img.hidden = true;
    const b = h(`button.gp-me${i === now ? '.on' : ''}`, { onclick: () => { choose(g.ctx, i); for (const q of row.children) q.classList.toggle('on', q === b); picked?.(i); } }, h('div', null, img), h('b', null, L(l.label)));
    row.append(b);
  });
  void (async () => { for (const [i, l] of looks(g.ctx).entries()) { const u = await portrait(g.ctx, l); const im = row.children[i]?.querySelector('img'); if (u && im) { im.src = u; im.hidden = false; } } })();
  row.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' || e.code === 'KeyD' ? 1 : e.key === 'ArrowLeft' || e.code === 'KeyA' ? -1 : 0, n = row.children.length; if (!d) { const k = Number(e.key); if (k >= 1 && k <= n) (row.children[k - 1] as HTMLElement).click(); return; } const i = [...row.children].indexOf(document.activeElement as HTMLElement); (row.children[(i + d + n) % n] as HTMLElement).focus(); });
  return row;
}
export const WHO = tx('Who are you today?', 'Хто ви сьогодні?', 'Кто вы сегодня?');
/** the same choice on a dark page of its own, while the train rolls in */
export function registerWho(g: Game) {
  g.ctx.bus.on('player:look', readMe);
  g.ui.registerScreen('who', { mount(el) { el.classList.add('gp-whos'); const row = picker(g, () => setTimeout(() => { if (g.ui.screen === 'who') g.ui.closeScreen(); }, 260)); el.append(h('h2', null, L(WHO)), row, h('p', null, L(tx('Grandma will recognise any of them.', 'Бабуся впізнає будь-кого.', 'Бабушка узнает любого.')))); setTimeout(() => ((row.querySelector('.on') ?? row.firstElementChild) as HTMLElement | null)?.focus(), 30); return () => {}; } });
}
export async function askWho(g: Game) { if (!looks(g.ctx).length) return; g.open('who'); await new Promise<void>((ok) => { const iv = setInterval(() => { if (g.ui.screen !== 'who') { clearInterval(iv); ok(); } }, 60); }); }
