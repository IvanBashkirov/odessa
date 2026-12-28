// The quiet HUD: compass strip, minimap with its enamel street plate, clock, speedometer, waypoint distance.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { PlayerApi } from '@/systems/player/api';
import type { AudioApi } from '@/systems/audio/api';
import type { MapApi } from '@/systems/map/api';
import type { UiService } from './api';
import { h, setText } from './dom';
import { lang, placeNames, t } from './i18n';
import { prefs } from './prefs';

export interface Hud { update(dt: number): void; relabel(): void }
const CARD: Record<string, string[]> = {
  en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  uk: ['Пн', 'ПнС', 'Сх', 'ПдС', 'Пд', 'ПдЗ', 'Зх', 'ПнЗ'],
  ru: ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'],
};
CARD.uk = ['Пн', 'ПнСх', 'Сх', 'ПдСх', 'Пд', 'ПдЗх', 'Зх', 'ПнЗх'];

export function createHud(ctx: GameContext, layer: HTMLElement, ui: UiService): Hud {
  const compass = h<HTMLCanvasElement>('canvas.hud-compass');
  const mini = h<HTMLCanvasElement>('canvas.mini-canvas');
  const street = h('span.plate-t');
  const hood = h('div.hud-hood');
  const plate = h('div.plate.hud-plate', null, street);
  const north = h('div.mini-n', null, 'N');
  const wp = h('div.hud-wp');
  const mapBox = h('div.hud-map', null, h('div.mini-frame', null, mini, north, wp), plate, hood);
  const time = h('span.clock-t');
  const sky = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  sky.setAttribute('viewBox', '0 0 44 24'); sky.setAttribute('class', 'clock-sky');
  const clock = h('div.hud-clock', null, sky as any, time);
  const speed = h('div.sp-n'), unit = h('div.sp-u'), radio = h('div.sp-radio'), vname = h('div.sp-name');
  const dial = h('div.sp-dial');
  const N = 14; // 0…140 km/h
  const ang = (k: number) => (-210 + k * 240) * Math.PI / 180;
  let ticks = '';
  for (let i = 0; i <= N; i++) {
    const a = ang(i / N), r0 = i % 2 ? 53 : 49;
    ticks += `<path d="M${64 + Math.cos(a) * r0} ${64 + Math.sin(a) * r0}L${64 + Math.cos(a) * 57} ${64 + Math.sin(a) * 57}" stroke-width="${i % 2 ? 1 : 2}"/>`;
    if (i % 4 === 0) ticks += `<text x="${64 + Math.cos(a) * 39}" y="${64 + Math.sin(a) * 39 + 3.5}">${i * 10}</text>`;
  }
  dial.innerHTML = `<svg viewBox="0 0 128 112"><circle cx="64" cy="64" r="62" class="sp-face"/><g class="sp-ticks">${ticks}</g><path class="sp-needle" d="M64 64h44"/><circle cx="64" cy="64" r="4.500" class="sp-hub"/></svg>`;
  const needle = dial.querySelector('.sp-needle') as SVGPathElement;
  const speedo = h('div.hud-speed', { hidden: true }, dial, h('div.sp-read', null, speed, unit), vname, radio);
  layer.append(compass, mapBox, clock, speedo);

  void Promise.all(['700 17px "PT Sans Narrow"', '400 13px "PT Sans Narrow"', '700 14px "PT Serif"', '400 14px "PT Sans"', 'italic 400 14px "PT Serif"', '400 20px Lobster'].map((f) => document.fonts.load(f, 'Оa'))).then(() => { dirtyC = true; });
  let slow = 0, lastHood = '', lastBannerAt = -1e9, shown = 0, lastC = '', dirtyC = true, first = true;
  const dir = new THREE.Vector3();
  let stationText = '';
  ctx.bus.on('audio:station', (s) => { stationText = s.id ? `${s.name}  ${s.freq}` : ''; });
  ctx.bus.on('player:teleport', () => { lastBannerAt = ctx.elapsed; first = true; slow = 0; });
  ctx.bus.on('resize', () => { dirtyC = true; });

  const pos = () => (ctx.debug.freeCam || !ctx.has('player') ? ctx.focus : ctx.player.position);
  const heading = () => { ctx.camera.getWorldDirection(dir); return (Math.atan2(dir.x, -dir.z) * 180 / Math.PI + 360) % 360; };

  function drawCompass(hd: number, x: number, z: number) {
    const map = ctx.use<MapApi>('map');
    const key = `${hd.toFixed(1)}|${Math.round(x / 6)}|${Math.round(z / 6)}|${lang()}|${map?.waypoint?.x ?? ''}|${map?.sights.length}`;
    if (key === lastC && !dirtyC) return;
    lastC = key;
    const dpr = Math.min(2, devicePixelRatio), W = 460, H = 50;
    if (compass.width !== W * dpr) { compass.width = W * dpr; compass.height = H * dpr; }
    dirtyC = false;
    const g = compass.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const pxDeg = W / 130;
    g.textAlign = 'center';
    g.shadowColor = 'rgba(12,24,36,.75)'; g.shadowBlur = 5;
    const fade = (px: number) => Math.max(0, 1 - Math.pow(Math.abs(px - W / 2) / (W / 2), 2.4));
    const put = (deg: number, fn: (px: number) => void) => {
      const d = ((deg - hd + 540) % 360) - 180, px = W / 2 + d * pxDeg;
      if (px < 0 || px > W) return;
      g.globalAlpha = fade(px); fn(px);
    };
    g.fillStyle = '#fbf8ee';
    for (let a = 0; a < 360; a += 15) put(a, (px) => {
      if (a % 45 === 0) {
        g.font = `700 ${a % 90 === 0 ? 17 : 12.5}px "PT Sans Narrow"`;
        g.fillText(CARD[lang()][a / 45], px, a % 90 === 0 ? 18 : 16.5);
      } else g.fillRect(px - 0.5, 9, 1, 6);
    });
    // landmarks within ~1.2 km: a tick and, for the ones near the centre of view, a name
    const near: { px: number; d: number; name: string }[] = [];
    for (const s of map?.sights ?? []) {
      if (s.rank > 2) continue;
      const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
      if (d < 35 || d > (s.rank === 1 ? 1400 : 600)) continue;
      put(Math.atan2(dx, -dz) * 180 / Math.PI, (px) => { g.fillStyle = '#ffd9a0'; g.beginPath(); g.arc(px, 27, 2, 0, 7); g.fill(); near.push({ px, d, name: s.names.uk ?? '' }); });
    }
    near.sort((a, b) => Math.abs(a.px - W / 2) - Math.abs(b.px - W / 2));
    g.font = '400 13px "PT Sans Narrow"'; g.fillStyle = '#fbf8ee';
    const taken: [number, number][] = [];
    for (const n of near.slice(0, 4)) {
      const w = g.measureText(n.name).width / 2 + 8;
      if (n.px - w < 0 || n.px + w > W || taken.some(([a, b]) => n.px - w < b && n.px + w > a)) continue;
      taken.push([n.px - w, n.px + w]);
      g.globalAlpha = fade(n.px) * 0.92; g.fillText(n.name, n.px, 43);
    }
    if (map?.waypoint) put(Math.atan2(map.waypoint.x - x, -(map.waypoint.z - z)) * 180 / Math.PI, (px) => {
      g.fillStyle = '#e4572e'; g.globalAlpha = 1; g.beginPath(); g.moveTo(px - 6, 0); g.lineTo(px + 6, 0); g.lineTo(px, 8); g.fill();
    });
    g.globalAlpha = 1;
  }

  function slowTick(x: number, z: number) {
    const map = ctx.use<MapApi>('map');
    const hh = ctx.time.hours, H = Math.floor(hh) % 24, M = Math.floor((hh - Math.floor(hh)) * 60);
    setText(time, `${H}:${String(M).padStart(2, '0')}`);
    // sun (or moon) on its arc
    const day = hh > 6 && hh < 19.75, k = day ? (hh - 6) / 13.75 : ((hh + 24 - 19.75) % 24) / 10.25;
    const cx = 5 + k * 34, cy = 20 - Math.sin(Math.min(1, k) * Math.PI) * 13;
    sky.innerHTML = `<path d="M5 20A18.500 15 0 0 1 39 20" class="arc"/><path d="M1 21.500h42" class="hor"/>` + (day ? `<circle cx="${cx}" cy="${cy}" r="4" class="sun"/>` : `<path class="moon" transform="translate(${cx} ${cy})" d="M1.500-4A4 4 0 1 0 4 1.500 3.300 3.300 0 0 1 1.500-4z"/>`);

    const roads = ctx.use<any>('roads');
    let s = map?.streetAt(x, z, 45) ?? null;
    if (!s) try { s = roads?.streetName?.(x, z, 45) ?? null; } catch { /* graph still loading */ }
    const loc = map?.localityAt(x, z);
    const n = s ? placeNames(s) : null;
    const hoodName = loc?.hood ? placeNames(loc.hood) : null;
    const sea = ctx.terrain.waterAt(x, z) === 1;
    const title = n?.title || (sea ? t('sea') : hoodName?.title) || '';
    setText(street, title);
    plate.hidden = !title;
    plate.classList.toggle('long', title.length > 24);
    const raion = loc?.raion ? placeNames(loc.raion) : null;
    const gloss = n?.sub || '';
    hood.replaceChildren(...[gloss, [hoodName?.title !== title ? hoodName?.title : '', raion?.title].filter(Boolean).join(', ')].filter(Boolean).map((v) => h('div', null, v)));
    if (loc?.hood && hoodName) {
      if (first) { lastHood = hoodName.title; first = false; }
      else if (hoodName.title !== lastHood && ctx.elapsed - lastBannerAt > 75 && !ui.screen) {
        lastHood = hoodName.title; lastBannerAt = ctx.elapsed;
        ui.banner(hoodName.title, [hoodName.sub, raion ? (lang() === 'en' ? raion.sub || raion.title : raion.title) : ''].filter(Boolean).join(', '));
      }
    }
    const r = map?.route;
    setText(wp, map?.waypoint ? fmtDist(r?.length ?? Math.hypot(map.waypoint.x - x, map.waypoint.z - z)) : '');
    setText(north, CARD[lang()][0]);
  }

  return {
    relabel() { slow = 0; dirtyC = true; },
    update(dt) {
      if (ui.screen && document.body.dataset.uiScreen !== 'photo' && layer.classList.contains('hushed')) return;
      if (!ctx.settings.hud) return;
      const p = pos(), hd = heading();
      if ((slow -= dt) <= 0) { slow = 0.4; slowTick(p.x, p.z); }
      drawCompass(hd, p.x, p.z);
      const pl = ctx.player as Partial<PlayerApi> & typeof ctx.player;
      const inside = ctx.has('player') && (pl.mode === 'vehicle' || pl.mode === 'transit' || pl.mode === 'boat');
      const map = ctx.use<MapApi>('map');
      const v = Math.abs(pl.mounted?.speed ?? pl.velocity.length()) * 3.6;
      if (map?.ready) {
        map.drawMini(mini, p.x, p.z, ctx.debug.freeCam || !ctx.has('player') ? hd : pl.heading, prefs.mapRotate, inside ? Math.max(0.28, 0.5 - v * 0.0022) : 0.62);
        north.style.transform = prefs.mapRotate ? `rotate(${-hd}deg) translateY(calc(var(--mini-h) / -2 + 12px)) rotate(${hd}deg)` : 'translateY(calc(var(--mini-h) / -2 + 12px))';
        mapBox.classList.add('live');
      }
      speedo.hidden = !inside;
      if (inside) {
        shown += (v - shown) * Math.min(1, dt * 8);
        setText(speed, String(Math.round(shown))); setText(unit, t('kmh'));
        needle.style.transform = `rotate(${-210 + Math.min(1, shown / 140) * 240}deg)`;
        setText(vname, pl.mounted?.label ?? '');
        const a = ctx.use<AudioApi>('audio');
        const st = a?.radio?.on ? a.radio.stations.find((q) => q.id === a.radio.station) : null;
        setText(radio, st ? `${st.name}  ${st.freq}` : stationText || (pl.mode === 'vehicle' ? t('radioOff') : ''));
      }
    },
  };
}
export function fmtDist(m: number): string { return m < 950 ? `${Math.round(m / 10) * 10} ${t('m')}` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} ${t('km')}`; }
