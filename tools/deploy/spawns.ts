// Checks the public "jump" links: does ?spawn=lat,lon,heading put a visitor where it says?
//   pnpm exec tsx tools/deploy/spawns.ts [origin]      (default https://ivanbashkirov.com/odessa)
// The first link is opened through the /odesa alias as a first-time visitor (title screen and all);
// the rest are opened with shot=1 so the picture shows the place itself.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const origin = (process.argv[2] || 'https://ivanbashkirov.com/odessa').replace(/\/$/, '');
const alias = origin.replace(/\/odessa$/, '/odesa');
const OUT = 'shots/deploy/spawns';
fs.mkdirSync(OUT, { recursive: true });

const SPAWNS: [string, number, number, number][] = [
  ['stairs', 46.48838, 30.74125, 25],
  ['deribasivska', 46.48432, 30.7356, 100],
  ['privoz', 46.469, 30.7335, 140],
  ['lanzheron', 46.476, 30.764, 110],
];

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
  let first = true;
  for (const [name, lat, lon, h] of SPAWNS) {
    const q = `?spawn=${lat},${lon},${h}`;
    const url = first ? `${alias}/${q}` : `${origin}/${q}&shot=1&t=17.5`;
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let ready = true;
    try { await page.waitForFunction('window.__ready === true', null, { timeout: 90000 }); } catch { ready = false; }
    try { await page.waitForFunction('window.__odessa && window.__odessa.busy.count === 0', null, { timeout: 120000 }); } catch { console.log(`[spawns] ${name}: still busy`); }
    await page.waitForTimeout(2500);
    const got = await page.evaluate(`(() => { const c = window.__odessa, p = c && c.player && c.player.position; if (!p) return null;
      const g = c.collision && c.collision.groundAt ? c.collision.groundAt(p.x, p.z) : null;
      return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), z: +p.z.toFixed(1), ground: g === null ? null : +g.toFixed(2), mode: c.player.mode, heading: Math.round(c.player.heading ?? -1) }; })()`) as any;
    // metres between asked and got (same projection as src/shared/coords.ts, good to a metre here)
    const mLat = 111132.954 - 559.822 * Math.cos(2 * 46.488 * Math.PI / 180), mLon = 111412.84 * Math.cos(46.488 * Math.PI / 180) - 93.5 * Math.cos(3 * 46.488 * Math.PI / 180);
    const wx = (lon - 30.741) * mLon, wz = -(lat - 46.488) * mLat;
    const off = got ? Math.hypot(got.x - wx, got.z - wz) : NaN;
    await page.screenshot({ path: `${OUT}/${name}.png` });
    console.log(`[spawns] ${name}: ${first ? 'first visit via alias' : 'shot'} ready=${ready} ${((Date.now() - t0) / 1000).toFixed(1)} s  landed=${page.url().replace(/\?.*/, '')}  player=${JSON.stringify(got)}  off=${off.toFixed(1)} m`);
    first = false;
  }
} finally { await browser.close(); }
