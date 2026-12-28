// The complete wardrobe: every SDF part, per sex.
import { clothMesh, ribbon } from './cloth';
import type { Raw } from './sdf';
import { eyeSlit, type Body } from './body';
import { FEAT, SLOT, Tailor, type PartDef } from './garments';
import { Table, box, clamp, column, cone, ellip, mix, noise, smax, smin, sphere, ss, type F } from './sdf';

const TOP = (s: number, x = 0.72) => ({ lo: [-x * s, 0.6 * s, -0.24], hi: [x * s, 1.62 * s, 0.27] });

export function allParts(b: Body): PartDef[] {
  const s = b.s, M = b.sex === 'm', T = new Tailor(b), out: PartDef[] = [];
  const add = (p: PartDef) => out.push(p);
  const hs = s * (M ? 1 : 0.985), hc = b.hc;
  const HL = (f: F): F => (x, y, z) => f((x - hc[0]) / hs, (y - hc[1]) / hs, (z - hc[2]) / hs) * hs;
  const hbox = (lo: number[], hi: number[]) => ({ lo: lo.map((v, i) => hc[i] + v * hs), hi: hi.map((v, i) => hc[i] + v * hs) });

  // ═════════════════════════════════════════ skin
  const browS = (X: number, Y: number) => { const a = (X - 0.0115) / 0.034, yy = Y - (M ? 0.0202 : 0.0222) - (M ? 0.0024 : 0.0034) * Math.sin(clamp(a, 0, 1.1) * 2.5), w = (M ? 0.0031 : 0.0024) * (1 - 0.5 * ss(0.45, 1, a)); return Math.max(Math.abs(yy) - w, (Math.abs(a - 0.5) - 0.5) * 0.034); };
  const skinPaint: PartDef['paint'] = (x, y, z) => {
    const X = Math.abs(x) / hs, Y = (y - hc[1]) / hs, Z = (z - hc[2]) / hs;
    if (Y < -0.2) {
      // knees, elbows a touch redder
      const [, t] = b.armUV(x, y, z);
      const e = Math.exp(-(((t / s - 0.285) / 0.03) ** 2)) * (Math.abs(x) > 0.25 ? 0.5 : 0) + Math.exp(-(((y / s - 0.49) / 0.04) ** 2)) * 0.4;
      return { t: [1, 1 - 0.1 * e, 1 - 0.12 * e] };
    }
    let r = 1, g = 1, bl = 1;
    const cheek = Math.exp(-(((X - 0.042) / 0.018) ** 2) - (((Y + 0.024) / 0.017) ** 2)) * ss(0.02, 0.06, Z);
    const nose = Math.exp(-((X / 0.013) ** 2) - (((Y + 0.03) / 0.012) ** 2)) * ss(0.07, 0.09, Z);
    const ear = ss(0.071, 0.078, X) * Math.exp(-((Y / 0.03) ** 2));
    const red = cheek * 0.16 + nose * 0.13 + ear * 0.18;
    g -= red; bl -= red * 1.05;
    const lip = Math.exp(-((X / 0.021) ** 4) - (((Y + 0.0645) / 0.0085) ** 4)) * ss(0.07, 0.082, Z);
    g -= lip * (M ? 0.20 : 0.34); bl -= lip * (M ? 0.16 : 0.24); r -= lip * 0.06;
    const eye = Math.exp(-(((X - 0.031) / 0.02) ** 2) - (((Y - 0.006) / 0.012) ** 2)) * ss(0.04, 0.06, Z);
    r -= eye * 0.20; g -= eye * 0.27; bl -= eye * 0.25;
    const lid = Math.exp(-(((X - 0.0305) / 0.0135) ** 4) - (((Y - 0.0005) / 0.0030) ** 2)) * ss(0.045, 0.06, Z), line = Math.exp(-((X / 0.021) ** 4) - (((Y + 0.0642) / 0.0024) ** 2)) * ss(0.07, 0.082, Z), brow = Math.exp(-(((X - 0.030) / 0.020) ** 4) - (((Y - 0.0225) / 0.0055) ** 2)) * ss(0.04, 0.06, Z) * (M ? 1 : 0.7);
    const dk = lid * 0.05 + line * 0.26 + brow * 0.05; r -= dk; g -= dk; bl -= dk; // closed-lid shadow, lip line, brow: tone only
    if (M) { const st = ss(-0.03, -0.055, Y) * ss(-0.02, 0.02, Z) * ss(-0.135, -0.115, Y) * (1 - lip); r -= st * 0.12; g -= st * 0.10; bl -= st * 0.05; }
    if (Z > 0.045 && Y > -0.02 && Y < 0.045) { if (eyeSlit(X, Y, M) < 0) return { t: [1, 1, 1], slot: SLOT.eye }; if (browS(X, Y) < 0) return { t: [1, 1, 1], slot: SLOT.brow }; }
    return { t: [r, g, bl] };
  };
  const all = b.all;
  add({ name: 'head', layer: 0, slot: SLOT.skin, sdf: all, trim: (x, y) => 1.462 * s - y, lo: [-0.13 * s, 1.44 * s, -0.17], hi: [0.13 * s, 1.80 * s, 0.17], h: 0.0026, tris: 900,
    zones: [{ in: (x, y, z) => { const Y = (y - hc[1]) / hs, Z = (z - hc[2]) / hs; return Z > 0.045 && Y < 0.035 && Y > -0.115; }, tris: 1250 }, { in: (x, y, z) => Math.abs(x) / hs > 0.0675 && Math.abs((y - hc[1]) / hs) < 0.042 && Math.abs((z - hc[2]) / hs + 0.01) < 0.032, tris: 300 }], uv: 'plain', paint: skinPaint,
    fine: (x, y, z) => { const X = Math.abs(x) / hs, Y = (y - hc[1]) / hs; return z - hc[2] > 0.045 && X > 0.009 && X < 0.049 && Y > 0.016 && Y < 0.030; } });
  // where two skin pieces meet, the coarser one dips just below the finer one
  const skinB: F = (x, y, z) => { const d = all(x, y, z); if (Math.abs(d) > 0.05) return d; const u = y / s; let k = u > 1.45 ? ss(1.462, 1.474, u) : u < 0.13 ? ss(0.118, 0.108, u) : 0; if (Math.abs(x) > 0.3) { const [, t] = b.armUV(x, y, z); k = Math.max(k, ss(T.Lu + T.Lf - 0.018, T.Lu + T.Lf - 0.008, t)); } return d + 0.0028 * k; };
  add({ name: 'body', layer: 0, slot: SLOT.skin, sdf: skinB, trim: (x, y, z) => { const [, t] = b.armUV(x, y, z); return Math.max(y - (1.492 + 0.1 * ss(0.080, 0.100, Math.abs(x) / s)) * s, 0.095 * s - y, Math.abs(x) > 0.3 ? t - T.Lu - T.Lf - 0.010 : -1); }, lo: [-0.64 * s, 0.07 * s, -0.2], hi: [0.64 * s, 1.53 * s, 0.2], h: 0.0062, tris: 2600, uv: 'plain', paint: skinPaint });
  add({ name: 'hands', layer: 0, slot: SLOT.skin, sdf: all, trim: (x, y, z) => { const [, t] = b.armUV(x, y, z); return T.Lu + T.Lf - 0.018 - t; }, lo: [-0.72 * s, 0.72 * s, -0.11], hi: [0.72 * s, 1.12 * s, 0.09], h: 0.0026, tris: 1300, uv: 'plain', paint: (x, y, z) => { const [, t] = b.armUV(x, y, z); const k = ss(0.62 * s, 0.70 * s, t) * 0.10; return { t: [1, 1 - k, 1 - k] }; } });
  const ft = all, ftTrim: F = (x, y) => y - 0.118 * s;
  add({ name: 'feet', layer: 0, slot: SLOT.skin, sdf: ft, trim: ftTrim, lo: [-0.2, -0.01, -0.12], hi: [0.2, 0.15, 0.2], h: 0.0034, tris: 900, uv: 'plain', paint: (x, y, z) => { const k = ss(0.11, 0.16, z) * 0.1; return { t: [1, 1 - k, 1 - k] }; } });
  const lift = (z: number) => 0.036 * ss(0.075, -0.015, z);
  const heelWarp = (f: F, extra = 0): F => (x, y, z) => { const g = lift(z) + extra; const k = 0.115 / (0.115 - g); return y > 0.115 ? f(x, y, z) : f(x, (y - g) * k, z) / Math.max(1, k * 0.9); };
  if (!M) add({ name: 'feet_heel', layer: 0, slot: SLOT.skin, sdf: heelWarp(ft, 0.004), trim: ftTrim, lo: [-0.2, -0.01, -0.12], hi: [0.2, 0.15, 0.2], h: 0.0034, tris: 700, uv: 'plain' });

  // ═════════════════════════════════════════ hair
  const Hu: F = (x, y, z) => b.head(x * hs + hc[0], y * hs + hc[1], z * hs + hc[2]) / hs;
  const H = b.head, hcz = hc;
  const headN: F = (x, y, z) => H(x * hs + hcz[0], y * hs + hcz[1], z * hs + hcz[2]) / hs; // head in unit space
  /** hairline height as a function of the angle from the front */
  const lineT = new Table([[0, M ? 0.066 : 0.070], [0.45, M ? 0.064 : 0.066], [0.8, M ? 0.050 : 0.054], [1.0, 0.032], [1.08, M ? -0.012 : 0.002], [1.24, M ? -0.016 : -0.002], [1.34, 0.006], [1.45, 0.028], [1.64, 0.036], [1.85, 0.022], [2.15, -0.030], [2.6, -0.058], [Math.PI, -0.066]]);
  const hairline = (x: number, z: number, up = 0) => lineT.at(Math.atan2(Math.abs(x), z + 0.012), 0) + up;
  const hairPaint: PartDef['paint'] = (x, y, z, nx, ny) => { const n = noise(Math.atan2(x, z) * 9, y * 10, z * 14); const k = 1 + 0.16 * n + 0.10 * ny; return { t: [k, k, k] }; };
  const addHair = (name: string, f: F, lo: number[], hi: number[], tris: number, h = 0.0036, extra: Partial<PartDef> = {}) =>
    add({ name: 'hair_' + name, layer: 0.5, slot: SLOT.hair, sdf: HL(f), ...hbox(lo, hi), h, tris, uv: 'plain', isHair: true, paint: hairPaint, ...(M ? { trim: HL((x: number, y: number, z: number) => -headN(x, y, z) - 0.005) } : {}), ...extra });
  const HB = [[-0.13, -0.12, -0.16], [0.13, 0.17, 0.14]];
  const cap = (th: (x: number, y: number, z: number) => number, up = 0, edge = 0.02): F => (x, y, z) => {
    const d = headN(x, y, z); if (d > 0.09) return d - 0.04;
    const m = y - hairline(x, z, up) + 0.0022 * noise(x * 45, y * 20, z * 45), t = th(x, y, z) * mix(0.42, 1, ss(-0.003, edge + 0.028 * ss(0.03, 0.08, z), m)); // moulded hair: a clean step at the edge
    return smax(d - t - 0.0014, -m, 0.0022);
  };
  const back = (x: number, y: number, z: number, n = 26, amp = 0.0022) => { const p = Math.atan2(x, y - 0.0 + 0.05); return amp * Math.sin(p * n + 3 * noise(z * 22, p * 2, 1) + noise(x * 40, y * 40, z * 12) * 1.5); };
  const down = (x: number, y: number, z: number, n = 22, amp = 0.0022) => { const p = Math.atan2(x, z + 0.01); return amp * Math.sin(p * n + 2.5 * noise(y * 16, p * 2, 1) + noise(x * 30, y * 12, z * 30) * 1.6); };
  if (M) {
    addHair('buzz', cap((x, y, z) => 0.0028), HB[0], HB[1], 620);
    addHair('short', cap((x, y, z) => 0.008 + 0.009 * ss(0.03, 0.10, y) + back(x, y, z, 24, 0.0024)), HB[0], HB[1], 820);
    addHair('side', cap((x, y, z) => { const part = Math.exp(-(((x - 0.032) / 0.006) ** 2)) * ss(0.05, 0.08, y) * ss(-0.05, 0.02, z); const p = Math.atan2(z, x - 0.03); return 0.0075 + 0.011 * ss(0.035, 0.10, y) * (x < 0.03 ? 1 : 0.7) + 0.006 * ss(0.03, 0.09, z) * ss(0.05, 0.08, y) - 0.010 * part + 0.0026 * Math.sin((x * 0.3 + z) * 190 + 3 * noise(x * 20, y * 20, 3) + p); }), HB[0], HB[1], 900);
    addHair('messy', cap((x, y, z) => 0.011 + 0.013 * ss(0.0, 0.10, y) + 0.007 * Tailor.ridge(x * 26 + z * 9, y * 22, z * 24), -0.006), HB[0], HB[1], 950);
    addHair('curly', cap((x, y, z) => 0.020 + 0.012 * ss(0, 0.1, y) + 0.008 * (Math.sin(x * 170 + 2 * noise(y * 30, z * 30, 1)) * Math.sin(y * 170) * Math.sin(z * 170))), HB[0], HB[1], 1000);
    addHair('balding', (() => { const c = cap((x, y, z) => 0.0045 + back(x, y, z, 24, 0.0012)); return (x: number, y: number, z: number) => smax(c(x, y, z), y - 0.042 - 0.10 * Math.max(0, -z) - 0.0025 * noise(x * 40, 3, z * 40), 0.0018); })(), HB[0], HB[1], 620);
    addHair('swept', cap((x, y, z) => 0.012 + 0.016 * ss(0.02, 0.09, y) + 0.006 * ss(0.02, -0.08, z) + back(x, y, z, 20, 0.003), 0.004), HB[0], HB[1], 750);
    addHair('undercut', cap((x, y, z) => { const t = ss(0.052, 0.070, y + Math.abs(x) * 0.1); return 0.0032 + t * (0.022 + 0.010 * ss(0.0, 0.08, z)) + t * back(x, y, z, 22, 0.003); }), HB[0], HB[1], 750);
    // beards and moustache
    const beard = (len: number, full: boolean): F => (x, y, z) => {
      const d = headN(x, y, z), a = Math.abs(x);
      const line = mix(-0.044, -0.010, ss(0.038, 0.072, a)); // cheek line up to the sideburn
      let m = Math.min(line - y + 0.004, z + 0.012 + (y + 0.05) * -0.1);
      m = Math.min(m, y + 0.128);
      const mouth = 1 - Math.exp(-((x / 0.025) ** 4) - (((y + 0.0655) / 0.0100) ** 4));
      const t = (len * (0.45 + 0.9 * ss(-0.06, -0.10, y)) + 0.0012 * Math.sin(x * 300 + y * 60)) * ss(0, 0.012, m) * mouth * (full ? 1 : ss(0.032, 0.022, a));
      return smax(d - t + 0.0006, -m, 0.003);
    };
    addHair('beard', beard(0.0085, true), [-0.09, -0.15, -0.05], [0.09, 0.01, 0.13], 420, 0.0028, { isHair: false, slot: SLOT.brow });
    addHair('goatee', beard(0.0065, false), [-0.05, -0.14, 0.0], [0.05, -0.02, 0.13], 260, 0.0026, { isHair: false, slot: SLOT.brow });
    const mo1 = cone(0.002, -0.0475, 0.0955, 0.020, -0.0505, 0.0885, 0.0058, 0.0050), mo2 = cone(0.020, -0.0505, 0.0885, 0.031, -0.062, 0.076, 0.0050, 0.0022);
    addHair('moustache', (x, y, z) => { const a = Math.abs(x); return smin(mo1(a, y, z), mo2(a, y, z), 0.003) + 0.0008 * Math.sin(a * 900 + y * 200); }, [-0.045, -0.08, 0.05], [0.045, -0.03, 0.12], 160, 0.0018, { isHair: false, slot: SLOT.brow });
  } else {
    const face = (x: number, y: number, z: number) => { // opening for the face, >0 inside opening
      const w = mix(0.056, 0.070, ss(0.05, -0.05, y));
      return Math.min(z - 0.018, w - Math.abs(x));
    };
    const partL = (x: number, y: number, z: number, px = 0.018) => 0.007 * Math.exp(-(((x - px) / 0.005) ** 2)) * ss(0.05, 0.09, y) * ss(-0.07, -0.01, z);
    const mass = (len: number, vol: number, amp = 0.003): F => { // hair falling to y=len
      const top = cap((x, y, z) => 0.016 + 0.006 * ss(0.05, 0.1, y) + down(x, y, z, 24, 0.0022) - partL(x, y, z), 0, 0.006);
      const col = column(new Table([[len, 0, -0.045, 0.080 + vol * 0.7, 0.062, 0.050 + vol], [len + 0.045, 0, -0.040, 0.092 + vol, 0.076, 0.060 + vol], [-0.03, 0, -0.026, 0.092 + vol, 0.080, 0.072 + vol * 0.6], [0.045, 0, -0.018, 0.088 + vol * 0.4, 0.085, 0.086]].map((r) => r)), 2.2);
      return (x, y, z) => {
        const a = top(x, y, z);
        let c = col(x, y, z) - down(x, y, z, 24, amp) * 1.3;
        c = smax(c, len + 0.010 * noise(x * 40, 0, z * 40) - y, 0.012);
        c = smax(c, face(x, y, z), 0.008);
        if (y < -0.10) c = smax(c, z + 0.002, 0.01);
        return smin(a, c, 0.012);
      };
    };
    addHair('bob', mass(-0.105, 0.010), [-0.14, -0.14, -0.17], [0.14, 0.17, 0.14], 1100);
    addHair('shoulder', mass(-0.17, 0.014, 0.0036), [-0.15, -0.21, -0.18], [0.15, 0.17, 0.14], 1300, 0.004);
    addHair('long', (() => { const m = mass(-0.17, 0.012, 0.0036); const tail = column(new Table([[-0.42, 0, -0.098, 0.050, 0.020, 0.020], [-0.33, 0, -0.100, 0.084, 0.026, 0.026], [-0.22, 0, -0.092, 0.096, 0.034, 0.032], [-0.10, 0, -0.060, 0.096, 0.05, 0.05]]), 2.4); return (x: number, y: number, z: number) => smin(m(x, y, z), tail(x, y, z) - down(x, y, z, 26, 0.0035), 0.03); })(), [-0.15, -0.46, -0.19], [0.15, 0.17, 0.14], 1500, 0.0045);
    const pulled = cap((x, y, z) => 0.0085 + 0.004 * ss(0.05, 0.1, y) + back(x, y, z, 30, 0.0018));
    addHair('bun', (() => { const bun = ellip(0, 0.052, -0.118, 0.040, 0.038, 0.032); return (x: number, y: number, z: number) => smin(pulled(x, y, z), bun(x, y, z) - 0.003 * Math.sin(Math.atan2(y - 0.052, x) * 3 + Math.hypot(x, y - 0.052) * 260), 0.010); })(), [-0.13, -0.12, -0.18], [0.13, 0.17, 0.14], 950);
    addHair('lowbun', (() => { const bun = ellip(0, -0.036, -0.112, 0.036, 0.030, 0.027); return (x: number, y: number, z: number) => smin(pulled(x, y, z), bun(x, y, z) - 0.002 * Math.sin(Math.hypot(x, y + 0.036) * 300), 0.012); })(), [-0.13, -0.12, -0.17], [0.13, 0.17, 0.14], 900);
    addHair('ponytail', (() => { const a = cone(0, 0.040, -0.108, 0, 0.022, -0.142, 0.013, 0.021), c = cone(0, 0.022, -0.142, 0, -0.10, -0.140, 0.023, 0.026), d = cone(0, -0.10, -0.140, 0, -0.20, -0.118, 0.026, 0.006); return (x: number, y: number, z: number) => { const q = smin(smin(a(x, y, z), c(x, y, z), 0.015), d(x, y, z), 0.015) - 0.0022 * Math.sin(Math.atan2(x, z + 0.14) * 7 + y * 30); return smin(pulled(x, y, z), q, 0.006); }; })(), [-0.13, -0.24, -0.19], [0.13, 0.17, 0.14], 1000);
    addHair('braid', (() => { return (x: number, y: number, z: number) => { let q = 1; if (y < 0.0 && y > -0.36) { const t = -y / 0.034, w = mix(0.021, 0.012, ss(-0.05, -0.34, y)); q = Math.hypot(x - 0.007 * Math.sin(t * Math.PI), (z + 0.100 + 0.012 * ss(-0.05, -0.15, y)) * 1.2) - w * (0.82 + 0.25 * Math.abs(Math.sin(t * Math.PI))); q *= 0.7; } else q = Math.hypot(x, z + 0.10, y > 0 ? y : y + 0.36) - 0.01; return smin(pulled(x, y, z), q, 0.008); }; })(), [-0.13, -0.39, -0.17], [0.13, 0.17, 0.14], 1100);
    addHair('pigtails', (() => { const a = cone(0.075, 0.018, -0.055, 0.104, 0.004, -0.06, 0.010, 0.018), c = cone(0.104, 0.004, -0.06, 0.112, -0.10, -0.045, 0.022, 0.008); return (x: number, y: number, z: number) => { const X = Math.abs(x); return smin(pulled(x, y, z), smin(a(X, y, z), c(X, y, z), 0.01) - 0.002 * Math.sin(Math.atan2(X - 0.105, z) * 6), 0.006); }; })(), [-0.15, -0.14, -0.16], [0.15, 0.17, 0.14], 1100);
    // the short permed "chemistry" of market ladies and grandmothers
    addHair('perm', cap((x, y, z) => 0.024 + 0.010 * ss(0, 0.1, y) + 0.007 * (Math.sin(x * 150 + 2 * noise(y * 25, z * 25, 1)) * Math.sin(y * 150 + 1) * Math.sin(z * 150)), 0.0, 0.026), [-0.14, -0.12, -0.17], [0.14, 0.18, 0.14], 1100);
    addHair('pixie', cap((x, y, z) => 0.012 + 0.012 * ss(0.03, 0.10, y) + 0.006 * ss(0.03, 0.09, z) + 0.003 * Math.sin((x * 0.5 + z) * 170 + 3 * noise(x * 20, y * 20, 3)), -0.004), HB[0], HB[1], 800);
  }

  // ═════════════════════════════════════════ headgear  (hides = volume whose hair disappears)
  const addHat = (name: string, f: F, lo: number[], hi: number[], tris: number, hides: F, extra: Partial<PartDef> = {}) =>
    add({ name, layer: 7, slot: SLOT.hat, sdf: HL(f), ...hbox(lo, hi), h: 0.0038, tris, uv: 'head', weight: { bone: 'head' }, hides: HL(hides), ...extra });
  const HX = 0.0755, crownE = (gy: number, k = 0): F => ellip(0, gy, -0.012, 0.082 + k, 0.080 + k, 0.101 + k);
  /** tilted brim plane: y lower at the back */
  const plane = (y0: number, tilt: number) => (x: number, y: number, z: number) => y0 + tilt * z - y; // >0 below
  const aboveHides = (y0: number, tilt: number): F => (x, y, z) => plane(y0, tilt)(x, y, z);
  // кепка: flat crown sagging over a short stiff peak
  {
    const c = ellip(0, 0.070, 0.004, 0.101, 0.038, 0.117, 0.10), band = ellip(0, 0.058, -0.012, 0.0835, 0.055, 0.1025), p = plane(0.040, 0.13);
    const peak: F = (x, y, z) => { const r = Math.hypot(x / 0.066, (z - 0.074) / 0.060), yy = 0.046 - 0.35 * Math.max(0, z - 0.08) - x * x * 3.0; return Math.max((r - 1) * 0.055, Math.abs(y - yy) - 0.0035, 0.07 - z) * 0.9; };
    addHat('flatcap', (x, y, z) => { let d = smin(c(x, y, z) - 0.003 * Tailor.ridge(x * 14, y * 14, z * 14), smax(band(x, y, z), p(x, y, z), 0.004), 0.018); d = smax(d, p(x, y, z) - 0.002, 0.004); return smin(d, peak(x, y, z), 0.005); }, [-0.13, 0, -0.15], [0.13, 0.13, 0.16], 620, aboveHides(0.036, 0.13));
  }
  // baseball cap
  {
    const c = crownE(0.040), p = plane(0.040, 0.10);
    const peak: F = (x, y, z) => { const r = Math.hypot(x / 0.076, (z - 0.066) / 0.100), yy = 0.050 - 0.22 * Math.max(0, z - 0.08) - x * x * 5.5; return Math.max((r - 1) * 0.07, Math.abs(y - yy) - 0.0034, 0.062 - z) * 0.85; };
    const but = sphere(0, 0.121, -0.012, 0.0065);
    addHat('cap', (x, y, z) => Math.min(smin(smax(c(x, y, z) + 0.0010 * Math.exp(-((Math.sin(Math.atan2(x, z + 0.012) * 3) / 0.10) ** 2)), p(x, y, z), 0.004), peak(x, y, z), 0.004), but(x, y, z)), [-0.11, 0, -0.14], [0.11, 0.14, 0.2], 680, aboveHides(0.036, 0.10), { h: 0.0027 });
  }
  const brimmed = (o: { crownY: number; crownR: number[]; flat: number; y0: number; tilt: number; brim: number; droop: number; wave: number; th?: number; taper?: number }): F => {
    const p = plane(o.y0, o.tilt);
    return (x, y, z) => {
      const zz = z + 0.012, yy = y - o.y0 - o.tilt * z, r = Math.hypot(x / o.crownR[0], zz / o.crownR[1]), R = (o.crownR[0] + o.crownR[1]) / 2;
      const tap = 1 - (o.taper ?? 0) * clamp(yy / o.crownY);
      const top = o.crownY * (1 - o.flat * 0.12 * clamp(r) ** 2 - (1 - o.flat) * 0.9 * clamp(r) ** 2.4);
      const cr = smin(smax((r / tap - 1) * R, yy - top, 0.018), Math.max(Hu(x, y, z) - 0.0065, yy - 0.05), 0.012); // never tighter than the head in it
      const rr = (r - 1) * R; // distance outside the crown
      const by = -o.droop * Math.max(rr, 0) + o.wave * Math.sin(Math.atan2(x, zz) * 3 + 0.8) * clamp(rr / o.brim);
      const br = Math.max(rr - o.brim, Math.abs(yy - by) - (o.th ?? 0.0025), -rr - 0.012) * 0.8;
      return smin(smax(cr, p(x, y, z), 0.003), br, 0.006);
    };
  };
  /** a ribbon sewn round the crown */
  const ribboned = (o: Parameters<typeof brimmed>[0]): Partial<PartDef> => { const f = HL(brimmed(o)), up = (x: number, y: number, z: number) => (y - hc[1]) / hs - o.y0 - o.tilt * ((z - hc[2]) / hs);
    return { extras: () => [clothMesh((x, y, z) => f(x, y, z) - 0.0016, (x, y, z) => { const u = up(x, y, z), X = (x - hc[0]) / hs / o.crownR[0], Z = ((z - hc[2]) / hs + 0.012) / o.crownR[1]; return Math.max(0.0065 - u, u - 0.027, (Math.hypot(X, Z) - 1.22) * 0.05) * hs; }, hbox([-0.13, 0, -0.15], [0.13, 0.1, 0.15]).lo, hbox([-0.13, 0, -0.15], [0.13, 0.1, 0.15]).hi, 0.0036, 260, 0.0016, 0.002, 0.2)], paint: (x, y, z) => (f(x, y, z) > 0.001 ? { slot: SLOT.trim } : undefined) }; };
  addHat('panama', brimmed({ crownY: 0.088, crownR: [0.081, 0.100], flat: 0.75, y0: 0.030, tilt: 0.08, brim: 0.048, droop: 0.42, wave: 0.004, taper: 0.14 }), [-0.16, -0.02, -0.18], [0.16, 0.15, 0.18], 620, aboveHides(0.018, 0.08), ribboned({ crownY: 0.088, crownR: [0.081, 0.100], flat: 0.75, y0: 0.030, tilt: 0.08, brim: 0.048, droop: 0.42, wave: 0.004, taper: 0.14 }));
  addHat('strawhat', brimmed({ crownY: 0.092, crownR: [0.082, 0.101], flat: 0.8, y0: 0.036, tilt: 0.08, brim: 0.062, droop: 0.12, wave: 0.006, taper: 0.10 }), [-0.17, -0.02, -0.19], [0.17, 0.16, 0.19], 680, aboveHides(0.023, 0.08), ribboned({ crownY: 0.092, crownR: [0.082, 0.101], flat: 0.8, y0: 0.036, tilt: 0.08, brim: 0.062, droop: 0.12, wave: 0.006, taper: 0.10 }));
  if (!M) addHat('sunhat', brimmed({ crownY: 0.080, crownR: [0.083, 0.102], flat: 0.45, y0: 0.036, tilt: 0.10, brim: 0.125, droop: 0.22, wave: 0.016, th: 0.003 }), [-0.24, -0.05, -0.25], [0.24, 0.15, 0.25], 850, aboveHides(0.023, 0.10), ribboned({ crownY: 0.080, crownR: [0.083, 0.102], flat: 0.45, y0: 0.036, tilt: 0.10, brim: 0.125, droop: 0.22, wave: 0.016, th: 0.003 }));
  // beret
  { const c = ellip(0.010, 0.082, -0.022, 0.112, 0.036, 0.120, 0.12, 0, -0.14), p = plane(0.050, 0.12), bd = ellip(0, 0.05, -0.012, 0.082, 0.05, 0.1015); addHat('beret', (x, y, z) => smax(smin(c(x, y, z) - 0.002 * Tailor.ridge(x * 12, y * 12, z * 12), bd(x, y, z), 0.016), p(x, y, z), 0.004), [-0.14, 0.01, -0.16], [0.14, 0.14, 0.13], 480, aboveHides(0.046, 0.12)); }
  // sailor's cap (бескозырка): flat-topped with a band and two ribbons
  {
    const p = plane(0.044, 0.12);
    const bes = (x: number, y: number, z: number) => { const zz = z + 0.012, yy = y - 0.044 - 0.12 * z, r = Math.hypot(x / 0.081, zz / 0.100); const band = Math.max((r - 1) * 0.09, yy - 0.030, -yy) * 0.95; const R = Math.hypot(x / 0.112, zz / 0.128); const disk = smax((R - 1) * 0.115, Math.abs(yy - 0.043) - 0.0135, 0.012); return smin(band, disk, 0.010); };
    const rb = (x: number, y: number, z: number) => { const a = Math.abs(x) - 0.016 - 0.10 * (0.04 - y); const zz = z + 0.112 + 0.028 * ss(0.03, -0.12, y); return Math.max(Math.abs(a) - 0.0125, Math.abs(zz) - 0.0022, y - 0.045, -0.16 - y) * 0.8; };
    addHat('sailorcap', (x, y, z) => Math.min(bes(x, y, z), rb(x, y, z)), [-0.13, -0.18, -0.17], [0.13, 0.13, 0.14], 700, aboveHides(0.040, 0.12),
      { paint: (x, y, z) => { const Y = (y - hc[1]) / hs, Z = (z - hc[2]) / hs, yy = Y - 0.044 - 0.12 * Z; return yy < 0.029 ? { slot: SLOT.trim } : undefined; } });
    // peaked cap (navy officer / tram driver / police dress)
    const pk = (x: number, y: number, z: number) => { const r = Math.hypot(x / 0.075, (z - 0.066) / 0.062), yy = 0.052 - 0.55 * Math.max(0, z - 0.075) - x * x * 4; return Math.max((r - 1) * 0.06, Math.abs(y - yy) - 0.0028, 0.062 - z) * 0.8; };
    const crown = (x: number, y: number, z: number) => { const zz = z + 0.012, yy = y - 0.044 - 0.12 * z, r = Math.hypot(x / 0.081, zz / 0.100); const band = Math.max((r - 1) * 0.09, yy - 0.036, -yy) * 0.95; const R = Math.hypot(x / 0.125, zz / 0.135); const lift2 = 0.055 + 0.18 * z; const disk = smax((R - 1) * 0.125, Math.abs(yy - lift2) - 0.012, 0.010); const cn = Math.max(Math.hypot(x / mix(0.081, 0.115, clamp((yy - 0.03) / 0.03)), zz / mix(0.1, 0.125, clamp((yy - 0.03) / 0.03))) - 1, 0) * 0.09; return smin(band, smin(disk, Math.max(cn, yy - lift2, 0.028 - yy), 0.006), 0.004); };
    addHat('peakedcap', (x, y, z) => Math.min(crown(x, y, z), pk(x, y, z)), [-0.14, 0, -0.17], [0.14, 0.15, 0.16], 760, aboveHides(0.040, 0.12),
      { paint: (x, y, z) => { const Y = (y - hc[1]) / hs, Z = (z - hc[2]) / hs, X = Math.abs(x) / hs, yy = Y - 0.044 - 0.12 * Z; if (Z > 0.07 && yy < 0.012 && Math.hypot(X / 0.081, (Z + 0.012) / 0.1) > 1.02) return { slot: SLOT.eye }; if (Z > 0.08 && X < 0.012 && yy > 0.008 && yy < 0.034) return { slot: SLOT.metal }; return yy < 0.034 ? { slot: SLOT.trim } : undefined; } });
  }
  void HX;
  // headscarf (косынка) tied at the back or under the chin
  if (!M) {
    const wrap = (th: number): F => (x, y, z) => { const d = headN(x, y, z); const sm = ellip(0, 0.022, -0.016, 0.086, 0.094, 0.106)(x, y, z); return smin(d - th, sm, 0.02) - 0.0024 * Tailor.ridge(x * 9 + z * 12, y * 14 - z * 8, z * 10); };
    const w = wrap(0.006), kn = ellip(0, -0.040, -0.106, 0.020, 0.013, 0.012), t1 = cone(0.006, -0.045, -0.108, 0.030, -0.105, -0.112, 0.010, 0.013), t2 = cone(-0.004, -0.045, -0.110, -0.022, -0.115, -0.108, 0.010, 0.014);
    const line = (x: number, z: number) => new Table([[0, 0.052], [0.6, 0.048], [1.0, 0.024], [1.4, -0.006], [1.8, -0.028], [2.4, -0.046], [Math.PI, -0.052]]).at(Math.atan2(Math.abs(x), z + 0.012), 0);
    const lt = new Table([[0, 0.052], [0.6, 0.048], [1.0, 0.024], [1.4, -0.006], [1.8, -0.028], [2.4, -0.046], [Math.PI, -0.052]]); void line;
    addHat('headscarf', (x, y, z) => { const l = lt.at(Math.atan2(Math.abs(x), z + 0.012), 0); let d = smax(w(x, y, z), l - y, 0.004); d = smin(d, Math.min(kn(x, y, z), smax(t1(x, y, z), Math.abs(z + 0.110) - 0.005, 0.004), smax(t2(x, y, z), Math.abs(z + 0.109) - 0.005, 0.004)), 0.006); return d; }, [-0.12, -0.14, -0.16], [0.12, 0.15, 0.13], 700, (x, y, z) => lt.at(Math.atan2(Math.abs(x), z + 0.012), 0) - y - 0.002);
    // under-the-chin babushka scarf
    const w2 = wrap(0.008), hood = ellip(0, -0.02, -0.022, 0.088, 0.125, 0.098), chinK = ellip(0, -0.128, 0.052, 0.020, 0.013, 0.014), e1 = cone(0.004, -0.13, 0.055, 0.030, -0.185, 0.066, 0.009, 0.013), e2 = cone(-0.004, -0.13, 0.055, -0.024, -0.190, 0.068, 0.009, 0.013), cape = ellip(0, -0.115, -0.065, 0.075, 0.075, 0.055);
    const faceO = ellip(0, -0.022, 0.085, 0.0615, 0.083, 0.088);
    addHat('babushkascarf', (x, y, z) => { let d = smin(w2(x, y, z), hood(x, y, z) - 0.0025 * Tailor.ridge(x * 8, y * 13 + z * 13, z * 9), 0.02); d = smin(d, cape(x, y, z), 0.03); d = smax(d, -faceO(x, y, z), 0.005); d = smax(d, -0.17 - y, 0.004); return Math.min(d, smin(chinK(x, y, z), Math.min(smax(e1(x, y, z), Math.abs(z - 0.061) - 0.006, 0.004), smax(e2(x, y, z), Math.abs(z - 0.062) - 0.006, 0.004)), 0.005)); }, [-0.12, -0.21, -0.14], [0.12, 0.14, 0.14], 950, (x, y, z) => -faceO(x, y, z) - 0.004, { h: 0.0042 });
    // bridal veil
    addHat('veil', (() => { const c = column(new Table([[-0.62, 0, -0.20, 0.22, 0.02, 0.022], [-0.35, 0, -0.17, 0.17, 0.022, 0.022], [-0.10, 0, -0.125, 0.12, 0.03, 0.02], [0.05, 0, -0.095, 0.085, 0.04, 0.02], [0.105, 0, -0.045, 0.04, 0.03, 0.02]]), 2.2); return (x: number, y: number, z: number) => smax(c(x, y, z) - 0.010 * ss(0.05, -0.4, y) * Math.sin(x * 70 + noise(x * 5, y * 4, 1) * 2), -headN(x, y, z) + 0.004, 0.004) * 0.8; })(), [-0.27, -0.66, -0.27], [0.27, 0.13, 0.02], 700, () => 1, { h: 0.0065, weight: undefined });
  }
  // chef's toque
  addHat('chefhat', (() => { const p = plane(0.044, 0.10), bnd = ellip(0, 0.05, -0.012, 0.0835, 0.09, 0.1025); const puff = ellip(0, 0.155, -0.018, 0.105, 0.050, 0.112); return (x: number, y: number, z: number) => { const th = Math.atan2(x, z + 0.012); const b1 = Math.max(Math.hypot(x / 0.0825, (z + 0.012) / 0.1015) - 1, 0) * 0.09 + (Math.hypot(x / 0.0825, (z + 0.012) / 0.1015) < 1 ? (Math.hypot(x / 0.0825, (z + 0.012) / 0.1015) - 1) * 0.09 : 0); void bnd; return smax(smin(Math.max(b1, y - 0.125), puff(x, y, z) - 0.006 * Math.cos(th * 11), 0.018), p(x, y, z), 0.004) * 0.9; }; })(), [-0.13, 0, -0.16], [0.13, 0.24, 0.13], 600, aboveHides(0.040, 0.10));

  // ═════════════════════════════════════════ tops
  type TO = Parameters<Tailor['top']>[0];
  const addTop = (name: string, o: TO, layer: number, tris: number, extra: Partial<PartDef> = {}, x = 0.72) => {
    const g = T.top(o); add({ name, layer, slot: SLOT.top, ...g, ...TOP(s, o.sleeve === null ? 0.32 : o.sleeve < 0.3 ? 0.46 : x), h: 0.0054, tris, uv: 'top', ...extra });
  };
  const over = (e: number) => (y: number) => e + 0.018 * ss(1.12, 1.03, y); // untucked: clears the waistband
  const shortS = (w: number) => (t: number) => 0.010 + w * t;
  addTop('tshirt', { hem: 0.865, sleeve: M ? 0.205 : 0.15, sleeveEase: shortS(M ? 0.06 : 0.035), neck: M ? 'crew' : 'scoop', easeF: over(M ? 0.013 : 0.009), cling: M ? 0.1 : 0.35 }, 4, 1500);
  addTop('polo', { hem: 0.87, sleeve: M ? 0.20 : 0.15, sleeveEase: shortS(0.045), neck: 'shirt', collar: 'polo', easeF: over(0.012), cling: 0.2 }, 4, 1800, { feature: FEAT.placket });
  addTop('shirt', { hem: 0.835, hemCurve: 0.03, sleeve: M ? 0.225 : 0.18, sleeveEase: shortS(0.075), neck: 'shirt', collar: 'shirt', easeF: over(0.017), cling: 0.05, pockets: M, fold: 0.007 }, 4, 1900, { feature: FEAT.placket });
  addTop('shirt_tucked', { hem: 0.90, sleeve: 0.535, sleeveEase: (t) => 0.010 + 0.004 * Math.sin(t * 9) + 0.006 * ss(0.42, 0.5, t), neck: 'shirt', collar: 'shirt', easeF: (y) => 0.010 + 0.008 * Math.exp(-(((y - 1.08) / 0.05) ** 2)) - 0.004 * ss(1.03, 0.99, y), cling: 0.45, fold: 0.006 }, 2, 2000, { feature: FEAT.placket });
  addTop('shirt_rolled', { hem: 0.90, sleeve: 0.33, sleeveEase: (t) => 0.012 + 0.010 * ss(0.27, 0.30, t), neck: 'shirt', collar: 'shirt', easeF: (y) => 0.010 + 0.009 * Math.exp(-(((y - 1.08) / 0.05) ** 2)) - 0.004 * ss(1.03, 0.99, y), cling: 0.4, fold: 0.007 }, 2, 1900, { feature: FEAT.placket });
  addTop('shirt_short_tucked', { hem: 0.90, sleeve: 0.205, sleeveEase: shortS(0.05), neck: 'shirt', collar: 'shirt', easeF: (y) => 0.009 + 0.006 * Math.exp(-(((y - 1.08) / 0.05) ** 2)) - 0.004 * ss(1.03, 0.99, y), cling: 0.5, pockets: true }, 2, 1800, { feature: FEAT.placket });
  addTop('sailor_long', { hem: 0.865, sleeve: 0.53, sleeveEase: () => 0.007, neck: 'crew', easeF: over(0.010), cling: 0.2, fold: 0.005 }, 4, 1900);
  addTop('longsleeve', { hem: 0.90, sleeve: 0.53, sleeveEase: () => 0.006, neck: 'crew', easeF: () => 0.007, cling: 0.4, fold: 0.004 }, 2, 1700);
  addTop('tracktop', { hem: 0.905, sleeve: 0.535, sleeveEase: (t) => 0.018 - 0.010 * ss(0.49, 0.525, t), neck: 'high', collar: 'stand', easeF: over(0.022), cling: 0.02, fold: 0.008, hemRib: true }, 5, 2200, { slot: SLOT.outer, uv: 'lateral', feature: FEAT.trackzip });
  addTop('hoodie', { hem: 0.88, sleeve: 0.535, sleeveEase: (t) => 0.022 - 0.012 * ss(0.49, 0.525, t), neck: 'crew', collar: 'hood', easeF: over(0.022), cling: 0.02, fold: 0.008, hemRib: true }, 5, 2300, { slot: SLOT.outer });
  const jacket = (hem: number, e: number, waist = 0): TO => ({ hem, sleeve: 0.515, sleeveEase: (t) => 0.017 + 0.004 * ss(0.3, 0.5, t), neck: 'v', collar: 'lapel', easeF: (y) => e + 0.010 * ss(1.08, 0.98, y) - waist * Math.exp(-(((y - 1.09) / 0.07) ** 2)), cling: M ? 0.18 : 0.45, fold: 0.0035, open: M ? 0.075 : 0.07 });
  addTop('suitjacket', jacket(0.80, 0.024, 0.004), 5, 2300, { slot: SLOT.outer });
  if (!M) addTop('blazer', jacket(0.86, 0.020, 0.006), 5, 2200, { slot: SLOT.outer });
  addTop('leatherjacket', { ...jacket(0.90, 0.026), collar: 'shirt', open: 0.05, fold: 0.008, hemRib: false, sleeveEase: (t) => 0.020 - 0.006 * ss(0.48, 0.52, t) }, 5, 2400, { slot: SLOT.outer });
  addTop('vest_hivis', { hem: 0.86, sleeve: null, armhole: -0.005, neck: 'v', easeF: (y) => 0.030 + 0.012 * ss(1.1, 1.0, y), cling: 0.02, open: 0.03, fold: 0.006 }, 6, 1300, { slot: SLOT.outer, feature: FEAT.hivis });
  addTop('waistcoat', { hem: 0.93, sleeve: null, armhole: 0.0, neck: 'v', easeF: () => 0.017, cling: 0.45, fold: 0.003 }, 4.5, 1100, { slot: SLOT.outer, feature: FEAT.placket });
  addTop('chefjacket', { hem: 0.82, sleeve: 0.50, sleeveEase: () => 0.016, neck: 'high', collar: 'stand', easeF: over(0.018), cling: 0.08, fold: 0.006 }, 4, 1900, { feature: FEAT.doubleBreast });
  // cadet / sailor форменка with the big square collar
  {
    const g = T.top({ hem: 0.87, sleeve: M ? 0.53 : 0.53, sleeveEase: () => 0.013, neck: 'v', easeF: over(0.017), cling: 0.06, fold: 0.006 });
    const reg: F = (x, y, z) => { const a = Math.abs(x) / s, u = y / s, e = z < -0.03 * s ? Math.max(a - 0.150, 1.305 - u) : Math.max(a - 0.150 + (1.46 - u) * 0.45, 1.33 - u, 0.045 * (u - 1.365) / 0.1 - a + 0.004); return Math.max(e * s, u < 1.2 ? 0.1 : -1, -T.neckhole('v')(x, y, z) - 0.004); };
    const band: F = (x, y, z) => { const e = reg(x, y, z) / s; return Math.max(-e - 0.0165, e + 0.0095) * s; };
    add({ name: 'sailorblouse', layer: 4, slot: SLOT.top, raw: g.raw, edge: g.edge, sdf: g.sdf, ...TOP(s), h: 0.005, tris: 1900, uv: 'top',
      extras: () => [clothMesh((x, y, z) => g.raw(x, y, z) - 0.0072, band, [-0.2 * s, 1.27 * s, -0.2], [0.2 * s, 1.54 * s, 0.22], 0.0042, 420, 0.0018, 0.003, 0.1), clothMesh((x, y, z) => g.raw(x, y, z) - 0.006, reg, [-0.2 * s, 1.27 * s, -0.2], [0.2 * s, 1.54 * s, 0.22], 0.0048, 520, 0.004, 0.008, 0.2)],
paint: (x, y, z) => { const d = g.raw(x, y, z); return d > 0.0066 ? { slot: SLOT.trim, t: [4, 4, 4] } : d > 0.0026 && y > 1.29 * s ? { slot: SLOT.trim } : undefined; } });
  }
  addTop('tank', { hem: M ? 0.875 : 0.88, sleeve: null, armhole: M ? -0.045 : -0.045, neck: M ? 'tank' : 'straps', easeF: over(0.006), cling: M ? 0.35 : 0.5, fold: 0.004 }, 4, 1200);
  if (!M) {
    addTop('blouse', { hem: 0.88, sleeve: 0.29, sleeveEase: (t) => 0.013 + 0.02 * ss(0.05, 0.2, t) - 0.018 * ss(0.25, 0.28, t), neck: 'v', easeF: over(0.013), cling: 0.2, fold: 0.007 }, 4, 1800);
    addTop('blouse_tucked', { hem: 0.90, sleeve: 0.18, sleeveEase: shortS(0.05), neck: 'shirt', collar: 'shirt', easeF: (y) => 0.009 + 0.008 * Math.exp(-(((y - 1.08) / 0.05) ** 2)) - 0.004 * ss(1.03, 0.99, y), cling: 0.45 }, 2, 1700, { feature: FEAT.placket });
    addTop('croptop', { hem: 1.08, sleeve: null, armhole: -0.03, neck: 'straps', easeF: () => 0.005, cling: 0.6, fold: 0.003 }, 4, 900);
  }

  // ═════════════════════════════════════════ bottoms
  type BO = Parameters<Tailor['bottom']>[0];
  const BB = (hem: number) => ({ lo: [-0.3 * s, Math.max(-0.01, (hem - 0.03) * s), -0.23], hi: [0.3 * s, 1.07 * s, 0.22] });
  const addBottom = (name: string, o: BO, tris: number, extra: Partial<PartDef> = {}) => { const g = T.bottom(o); add({ name, layer: 3, slot: SLOT.bottom, ...g, ...BB(o.hem), h: 0.0054, tris, uv: 'bottom', ...extra }); };
  const straight = (e0: number, e1: number) => (y: number) => mix(e1, e0, ss(0.1, 0.8, y));
  const ankle = 0.045;
  addBottom('trousers', { hem: ankle, ease: (y) => 0.017 + 0.016 * ss(0.42, 0.12, y) + 0.004 * ss(0.5, 0.75, y), fold: 0.0055, crease: 0.004 }, 1500);
  addBottom('jeans', { hem: ankle, ease: (y) => 0.010 + 0.014 * ss(0.40, 0.12, y) + 0.004 * ss(0.5, 0.75, y), fold: 0.006, seat: 0.009, cuff: 0.03 }, 1500, { feature: FEAT.jeans });
  if (!M) addBottom('jeans_slim', { hem: 0.085, ease: (y) => 0.006 + 0.005 * ss(0.25, 0.1, y), fold: 0.004, seat: 0.007 }, 1400, { feature: FEAT.jeans });
  addBottom('linen', { hem: 0.05, ease: (y) => 0.026 + 0.024 * ss(0.5, 0.12, y), fold: 0.009, seat: 0.015 }, 1500);
  addBottom('trackpants', { hem: 0.05, ease: (y) => 0.022 + 0.014 * ss(0.5, 0.2, y) - 0.014 * ss(0.12, 0.06, y), fold: 0.008, seat: 0.014 }, 1500, { uv: 'lateral' });
  addBottom('shorts', { hem: M ? 0.52 : 0.64, ease: (y) => 0.020 + 0.05 * ss(0.8, 0.5, y), fold: 0.006, seat: 0.012 }, 1000);
  addBottom('swimshorts', { hem: M ? 0.64 : 0.7, ease: (y) => 0.020 + 0.08 * ss(0.85, 0.6, y), fold: 0.007, seat: 0.012 }, 900);
  if (!M) addBottom('shorts_mini', { hem: 0.755, ease: (y) => 0.010 + 0.05 * ss(0.86, 0.75, y), fold: 0.004, seat: 0.008 }, 800, { feature: FEAT.jeans });
  { // briefs: the seat minus the leg openings
    const g = T.bottom({ hem: 0.7, ease: () => 0.004, seat: 0.0045, fold: 0.0008, rise: M ? 0.965 : 0.95, band: false });
    const cut = (x: number, y: number, z: number) => { const a = Math.abs(x) / s, u = y / s; return (0.835 + 0.55 * Math.max(0, a - 0.035) + (z > 0 ? 0.06 * ss(0.03, 0.14, a) : -0.035 * ss(0.02, 0.12, a)) - u) * s * 0.8; };
    add({ name: 'briefs', layer: 1, slot: SLOT.under, sdf: (x, y, z) => Math.max(g.raw(x, y, z), cut(x, y, z), y - (M ? 0.965 : 0.95) * s), raw: g.raw, edge: (x, y, z) => Math.max(cut(x, y, z), y - (M ? 0.965 : 0.95) * s), lo: [-0.25 * s, 0.75 * s, -0.2], hi: [0.25 * s, 1.0 * s, 0.17], h: 0.0045, tris: 600, uv: 'bottom' });
  }
  // belt
  { const c = T.bottom({ hem: 0.5, ease: () => 0.01, fold: 0 }).raw; add({ name: 'belt', layer: 3.5, slot: SLOT.trim, sdf: (x, y, z) => Math.max(Math.abs(c(x, y, z) - 0.002) - 0.0035, Math.abs(y / s - 1.0) * s - 0.017 * s), lo: [-0.25 * s, 0.96 * s, -0.2], hi: [0.25 * s, 1.04 * s, 0.2], h: 0.0036, tris: 420, uv: 'plain', paint: (x, y, z) => (Math.abs(x) < 0.021 && z > 0 ? { slot: SLOT.metal } : undefined) }); }

  // ═════════════════════════════════════════ skirts & dresses
  if (!M) {
    const SK = (hem: number, w = 0.42) => ({ lo: [-w, Math.max(-0.01, (hem - 0.04) * s), -w * 0.9], hi: [w, 1.08 * s, w * 0.9] });
    const fl = (x: number, y: number) => ss(0.9 * s, 0.35 * s, y);
    /** hips and thighs with a little ease: cloth can never sink into them */
    const flesh: F = (x, y, z) => (y < 0.62 * s || y > 1.12 * s ? 1 : Math.min(b.torsoBare(x, y, z), b.leg(x, y, z) + 0.06 * ss(0.74 * s, 0.62 * s, y)) - 0.0075 * s);
    const addSkirt = (name: string, o: Parameters<Tailor['skirt']>[0], tris: number, layer = 3, extra: Partial<PartDef> = {}) => { const g = T.skirt(o), r0 = g.raw; g.raw = (x, y, z) => smin(r0(x, y, z), flesh(x, y, z), 0.012); const w = Math.max(...o.rows.map((r) => r[1])) + 0.05; add({ name, layer, slot: SLOT.bottom, ...g, ...SK(o.hem, w), h: 0.0062, tris, uv: 'skirt', weight: { skirt: true }, flutter: fl, ...extra }); };
    const W = 1.03, w0 = [W, 0.156, 0.110, 0.102], w1 = [0.92, 0.197, 0.118, 0.158];
    addSkirt('skirt_knee', { waist: W, hem: 0.50, rows: [w0, w1, [0.75, 0.222, 0.150, 0.168], [0.45, 0.262, 0.195, 0.195]], pleats: 9, amp: 0.010 }, 1100);
    addSkirt('skirt_pencil', { waist: W, hem: 0.52, rows: [w0, w1, [0.75, 0.205, 0.124, 0.140], [0.47, 0.178, 0.112, 0.112]], pleats: 0, amp: 0, soft: 0.003 }, 900);
    addSkirt('skirt_mini', { waist: 1.0, hem: 0.69, rows: [[1.0, 0.170, 0.114, 0.118], w1, [0.65, 0.235, 0.165, 0.185]], pleats: 14, amp: 0.007 }, 1000);
    addSkirt('skirt_long', { waist: W, hem: 0.13, rows: [w0, w1, [0.7, 0.225, 0.155, 0.168], [0.1, 0.300, 0.235, 0.225]], pleats: 11, amp: 0.013 }, 1300);
    addSkirt('pareo', { waist: 0.98, hem: 0.30, rows: [[0.98, 0.178, 0.112, 0.118], w1, [0.7, 0.215, 0.140, 0.155], [0.28, 0.225, 0.165, 0.160]], pleats: 7, amp: 0.011 }, 1100, 3, {
      paint: undefined });
    const addDress = (name: string, top: TO, sk: Parameters<Tailor['skirt']>[0], tris: number, extra: Partial<PartDef> = {}, k = 0.03) => {
      const g = T.top({ ...top, hem: sk.waist - 0.03 }), q = T.skirt(sk), wi = Math.max(...sk.rows.map((r) => r[1])) + 0.05;
      const armX = top.sleeve === null ? 0.3 : top.sleeve < 0.3 ? 0.46 : 0.72;
      const raw0: F = (x, y, z) => { const u = y / s; if (u > sk.waist + 0.14) return g.raw(x, y, z); if (u < sk.waist - 0.16) return q.raw(x, y, z); return smin(g.raw(x, y, z) + 0.12 * ss(sk.waist + 0.0, sk.waist - 0.16, u), q.raw(x, y, z) + 0.12 * ss(sk.waist + 0.01, sk.waist + 0.14, u), k); };
      const raw: F = (x, y, z) => smin(raw0(x, y, z), flesh(x, y, z), 0.012);
      const edge: F = (x, y, z) => Math.max(y > sk.waist * s ? g.edge(x, y, z) : Math.abs(x) > 0.31 * s && y > 0.8 * s ? 0.05 : -1, sk.hem * s - y + 0.004 * noise(x * 6, 3, z * 6));
      add({ name, layer: 4, slot: SLOT.top, sdf: (x, y, z) => Math.max(raw(x, y, z), edge(x, y, z)), raw, edge, lo: [-Math.max(wi, armX), Math.max(-0.01, (sk.hem - 0.04) * s), -Math.max(0.24, wi * 0.9)], hi: [Math.max(wi, armX), 1.62 * s, Math.max(0.26, wi * 0.9)], h: 0.0064, tris, uv: 'skirt', weight: { skirt: true }, flutter: fl, ...extra });
    };
    const D0 = [1.08, 0.142, 0.106, 0.086], D1 = [0.92, 0.200, 0.128, 0.164];
    addDress('sundress', { hem: 0, sleeve: null, armhole: -0.03, neck: 'straps', easeF: () => 0.006, cling: 0.7, fold: 0.003 }, { waist: 1.09, hem: 0.50, rows: [D0, D1, [0.72, 0.240, 0.175, 0.190], [0.45, 0.295, 0.230, 0.230]], pleats: 9, amp: 0.012 }, 2000);
    addDress('sundress_long', { hem: 0, sleeve: null, armhole: -0.03, neck: 'straps', easeF: () => 0.006, cling: 0.7, fold: 0.003 }, { waist: 1.10, hem: 0.10, rows: [D0, D1, [0.7, 0.235, 0.170, 0.180], [0.06, 0.330, 0.265, 0.250]], pleats: 10, amp: 0.014 }, 2200);
    addDress('dress', { hem: 0, sleeve: 0.17, sleeveEase: shortS(0.07), neck: 'v', easeF: () => 0.009, cling: 0.5, fold: 0.005 }, { waist: 1.09, hem: 0.44, rows: [D0, D1, [0.72, 0.228, 0.162, 0.178], [0.40, 0.272, 0.210, 0.205]], pleats: 8, amp: 0.011 }, 2200, { feature: FEAT.none });
    addDress('dress_sheath', { hem: 0, sleeve: 0.05, sleeveEase: () => 0.008, neck: 'boat', easeF: () => 0.007, cling: 0.75, fold: 0.003 }, { waist: 1.09, hem: 0.52, rows: [[1.08, 0.140, 0.104, 0.084], [0.92, 0.196, 0.114, 0.150], [0.75, 0.204, 0.122, 0.138], [0.47, 0.182, 0.114, 0.112]], pleats: 0, amp: 0, soft: 0.004 }, 1900);
    addDress('robe', { hem: 0, sleeve: 0.20, sleeveEase: shortS(0.09), neck: 'v', easeF: () => 0.018, cling: 0.1, fold: 0.006 }, { waist: 1.09, hem: 0.40, rows: [[1.08, 0.170, 0.128, 0.108], [0.92, 0.214, 0.148, 0.168], [0.72, 0.226, 0.166, 0.172], [0.36, 0.246, 0.192, 0.180]], pleats: 5, amp: 0.009, soft: 0.006 }, 2200, { feature: FEAT.robe });
    addDress('wedding', { hem: 0, sleeve: null, armhole: -0.02, neck: 'straps', easeF: () => 0.006, cling: 0.8, fold: 0.002 }, { waist: 1.08, hem: 0.0, rows: [D0, [0.95, 0.225, 0.165, 0.185], [0.7, 0.36, 0.31, 0.33], [0.3, 0.50, 0.45, 0.48], [0.0, 0.56, 0.51, 0.56]], pleats: 13, amp: 0.022 }, 2600, { h: 0.0085 });
    { // swimsuit & bikini
      const g = T.top({ hem: 0.7, sleeve: null, armhole: -0.035, neck: 'straps', easeF: () => 0.0035, cling: 1, fold: 0.0005 });
      const under: F = (x, y, z) => all(x, y, z) - 0.0045;
      const legCut = (x: number, y: number, z: number) => { const a = Math.abs(x) / s, u = y / s; return (0.83 + 0.75 * Math.max(0, a - 0.03) + (z > 0 ? 0.05 : -0.03) * ss(0.02, 0.12, a) - u) * s * 0.75; };
      add({ name: 'swimsuit', layer: 1, slot: SLOT.under, sdf: (x, y, z) => { return Math.max(under(x, y, z), y > 1.0 * s ? g.edge(x, y, z) : legCut(x, y, z)); }, raw: under, edge: (x, y, z) => (y > 1.0 * s ? g.edge(x, y, z) : legCut(x, y, z)), lo: [-0.25 * s, 0.75 * s, -0.2], hi: [0.25 * s, 1.5 * s, 0.2], h: 0.0048, tris: 1100, uv: 'top' });
      const cup = ellip(0.070 * s, 1.262 * s, 0.075 * s, 0.056 * s, 0.054 * s, 0.075 * s);
      const bk: F = (x, y, z) => { const a = Math.abs(x), u = y / s; const band = Math.abs(u - 1.225) - 0.008, st = Math.abs(a / s - 0.078 + (z < 0 ? (1.45 - u) * 0.12 : 0)) - 0.006; return Math.min(cup(a, y, z), band * s, Math.max(st, 1.23 - u, u - 1.6) * s); };
      add({ name: 'bikinitop', layer: 1, slot: SLOT.under, sdf: (x, y, z) => Math.max(under(x, y, z), bk(x, y, z)), raw: under, edge: bk, lo: [-0.2 * s, 1.15 * s, -0.16], hi: [0.2 * s, 1.52 * s, 0.18], h: 0.0036, tris: 700, uv: 'top' });
    }
    { // hair bow / flower crown for bride & schoolgirls
      const b1 = ellip(0.030, 0.095, -0.088, 0.030, 0.022, 0.012, 0, 0, 0.35), kn = sphere(0, 0.09, -0.092, 0.010);
      add({ name: 'bow', layer: 7, slot: SLOT.accA, sdf: HL((x, y, z) => smin(b1(Math.abs(x), y, z) - 0.003 * Math.sin(y * 300), kn(x, y, z), 0.006)), ...hbox([-0.08, 0.05, -0.12], [0.08, 0.14, -0.06]), h: 0.003, tris: 200, uv: 'plain', weight: { bone: 'head' } });
    }
  }
  // ═════════════════════════════════════════ aprons, cuffs, ties
  {
    const T2 = T.drape(0.36 * s, 1.40 * s, (y) => 0.030 + 0.030 * ss(1.0, 0.5, y), 0.02), C = column(T2, 2.3);
    const bust = M ? null : ellip(0, 1.27 * s, 0.06 * s, 0.13 * s, 0.08 * s, 0.098 * s);
    const shell: F = (x, y, z) => { let d = C(x, y, z); if (bust) d = smin(d, bust(x, y, z), 0.06); return d - 0.006 * Tailor.ridge(x * 10, y * 5, z * 10) * ss(1.0, 0.6, y / s); };
    const apEdge = (half: boolean): F => (x, y, z) => { const a = Math.abs(x) / s, u = y / s;
      const bib = Math.max(a - (half ? 0.17 : mix(0.165, 0.092, ss(1.04, 1.18, u))), u - (half ? 1.045 : 1.345), 0.42 - u + Math.max(0, a - 0.09) ** 2 * 7, -(z / s) + 0.0), wb = Math.abs(u - 1.035) - 0.0125; return Math.min(bib, wb) * s; };
    const patch = (): Raw => clothMesh((x, y, z) => shell(x, y, z) - 0.0034, (x, y, z) => Math.max(Math.abs(x) - 0.105 * s, 0.73 * s - y, y - 0.89 * s, -z), [-0.14 * s, 0.70 * s, 0], [0.14 * s, 0.92 * s, 0.32], 0.006, 160, 0.003, 0.004), straps = (): Raw[] => [ribbon([[0.082, 1.335, 0.14], [0.080, 1.40, 0.10], [0.074, 1.485, 0.03], [0.066, 1.512, -0.04], [0.035, 1.505, -0.092], [0, 1.50, -0.10], [-0.035, 1.505, -0.092], [-0.066, 1.512, -0.04], [-0.074, 1.485, 0.03], [-0.080, 1.40, 0.10], [-0.082, 1.335, 0.14]].map((p) => p.map((v) => v * s)), b.all, 0.024 * s, 0.017, 0.0025, 40)];
    const apron = (name: string, half: boolean, tris: number) => { const e = apEdge(half); add({ name, layer: 6, slot: SLOT.accA, sdf: (x, y, z) => Math.max(shell(x, y, z), e(x, y, z)), raw: shell, edge: e, extras: () => [patch(), ...(half ? [] : straps())], lo: [-0.30 * s, 0.36 * s, -0.27], hi: [0.30 * s, (half ? 1.10 : 1.42) * s, 0.32], h: 0.0056, tris, uv: 'skirt', weight: { skirt: true }, flutter: (x, y) => ss(0.9 * s, 0.45 * s, y) }); };
    apron('apron', false, 950); apron('apron_half', true, 600);
    // нарукавники
    const sl = T.sleeve((t) => 0.024 - 0.012 * (Math.exp(-(((t - 0.30) / 0.014) ** 2)) + Math.exp(-(((t - 0.52) / 0.014) ** 2))), 0.53 * s, 0.006);
    add({ name: 'sleevecovers', layer: 6, slot: SLOT.accB, sdf: (x, y, z) => { const [, t] = b.armUV(x, y, z); return smax(sl(x, y, z), Math.abs(t / s - 0.41) * s - 0.125 * s, 0.004); }, raw: sl, edge: (x, y, z) => { const u = b.armUV(x, y, z); return Math.max(Math.abs(u[1] / s - 0.41) * s - 0.125 * s, -u[0] - 0.12); }, lo: [-0.62 * s, 0.95 * s, -0.12], hi: [0.62 * s, 1.32 * s, 0.10], h: 0.0052, tris: 700, uv: 'top' });
    // tie, lies on the shirt
    const sh = T.top({ hem: 0.9, sleeve: null, neck: 'shirt', easeF: (y) => 0.010 + 0.008 * Math.exp(-(((y - 1.08) / 0.05) ** 2)), cling: 0.45, fold: 0 }).raw;
    add({ name: 'tie', layer: 4.6, slot: SLOT.accB, sdf: (x, y, z) => { const u = y / s, a = Math.abs(x) / s; const w = u > 1.435 ? 0.014 : mix(0.036, 0.014, ss(1.08, 1.42, u)); const tip = u < 1.08 ? 0.036 - (1.08 - u) * 0.9 : w; return Math.max(Math.abs(sh(x, y, z) - (u > 1.43 ? 0.010 : 0.004)) - (u > 1.43 ? 0.007 : 0.0035), (a - Math.min(w, tip)) * s, (1.035 - u) * s, (u - 1.468) * s, 0.02 - z) * 0.85; }, lo: [-0.05, 1.02 * s, 0.03], hi: [0.05, 1.5 * s, 0.2], h: 0.0034, tris: 200, uv: 'plain', weight: undefined });
    // gold chain / pearl string
    const ch: F = (x, y, z) => { const th = Math.atan2(x, z + 0.022 * s), yy = (1.478 - 0.062 * (0.5 + 0.5 * Math.cos(th)) ** 1.6) * s; const d = b.all(x, y, z); return Math.hypot(d - 0.001, y - yy) - 0.0032; };
    add({ name: 'chain', layer: 3.9, slot: SLOT.metal, sdf: ch, lo: [-0.11 * s, 1.39 * s, -0.12], hi: [0.11 * s, 1.51 * s, 0.11], h: 0.0024, tris: 260, uv: 'plain' });
  }

  // ═════════════════════════════════════════ footwear (foot frame, both sides at once)
  const fk = s * (M ? 1 : 0.95), fx = b.J.footL[0], fz = b.J.footL[2];
  const FL = (f: F): F => (x, y, z) => f((Math.abs(x) - fx) / fk, y / fk, (z - fz) / fk) * fk;
  const footN: F = (x, y, z) => b.foot(x * fk + fx, y * fk, z * fk + fz) / fk;
  /** sole outline distance in plan */
  const outline = (g: number, toe = 0, point = 0) => (x: number, z: number) => {
    const h1 = Math.hypot(x, z + 0.036) - (0.032 + g), b1 = Math.hypot(x - 0.001, z - 0.112) - (0.046 + g) * (1 - point * 0.12), t1 = Math.hypot((x + 0.006) / (1 - point * 0.55), z - 0.150 - toe * 0.6) - (0.033 + g), w = Math.abs(x - 0.004 * Math.sin(z * 14)) - mix(0.031 + g, 0.040 + g, ss(-0.03, 0.1, z));
    let d = smin(h1, Math.max(w, -0.036 - z, z - 0.112), 0.02); d = smin(d, smin(b1, t1, 0.03 + point * 0.03), 0.02);
    if (point) d = smin(d, Math.hypot(x + 0.004, Math.max(0, z - 0.17 - toe * 0.8, 0.12 - z)) - 0.011, 0.045);
    return d;
  };
  const addShoe = (name: string, f: F, tris: number, layer: number, extra: Partial<PartDef> = {}, hi = 0.16, h = 0.0036) => add({ name, layer, slot: SLOT.shoes, sdf: FL(f), lo: [-0.22, -0.008, -0.13], hi: [0.22, hi, 0.26], h, tris, uv: 'plain', ...extra });
  const solePaint = (y0: number, slot: number = SLOT.trim): PartDef['paint'] => (x, y) => (y / fk < y0 ? { slot } : undefined);
  { const o = outline(0.006); // trainers
    const up: F = (x, y, z) => { const f = footN(x, y - 0.010, z) - 0.0085, toe = ellip(-0.002, 0.030, 0.125, 0.047, 0.036, 0.062)(x, y, z), col2 = ellip(0, 0.092, -0.016, 0.044, 0.030, 0.050)(x, y, z), mouth = ellip(0, 0.118, -0.010, 0.036, 0.030, 0.042)(x, y, z), tongue = cone(0, 0.075, 0.045, 0, 0.115, 0.022, 0.018, 0.014)(x, y, z); let d = smin(smax(f, y - 0.100, 0.01), toe, 0.03); d = smin(d, col2, 0.02); d = smin(d, tongue, 0.012); return smax(d, -mouth, 0.008); };
    addShoe('trainers', (x, y, z) => { const sole = Math.max(o(x, z), Math.abs(y - 0.013) - 0.013 - 0.004 * ss(0.05, -0.04, z)); return smin(smax(up(x, y, z), 0.012 - y, 0.004), smax(sole, 0, 0.0001) > 0 ? sole : sole, 0.003); }, 1000, 2.5, { paint: (x, y, z) => { const X = (Math.abs(x) - fx) / fk, Y = y / fk, Z = (z - fz) / fk; if (Y < 0.0255) return { slot: SLOT.trim }; if (Math.abs(X) < 0.013 && Z > 0.035 && Z < 0.10 && Math.sin(Z * 420) > -0.1) return { slot: SLOT.trim }; return undefined; } }, 0.15); }
  { const o = outline(0.002, 0.045, 1), o2 = outline(0.004, 0.045, 1); // pointed leather shoes
    const mouth = ellip(0, 0.108, -0.012, 0.033, 0.034, 0.040);
    addShoe('shoes', (x, y, z) => { const hgt = new Table([[-0.08, 0.066], [-0.03, 0.074], [0.02, 0.080], [0.06, 0.060], [0.11, 0.042], [0.16, 0.030], [0.22, 0.016]]).at(z, 0); void hgt; const H2 = mix(0.078, 0.022, ss(0.02, 0.20, z)) - x * x * 9; let d = smax(o(x, z), y - H2, 0.022); d = smax(d, -mouth(x, y, z), 0.005); d = smax(d, 0.010 - y, 0.002); const sole = Math.max(o2(x, z), Math.abs(y - 0.006) - 0.0055), heel = Math.max(o2(x, z), y - 0.018, z + 0.004); return Math.min(d, sole, heel); }, 800, 2.5, { paint: solePaint(0.0115) }, 0.12); }
  { const o = outline(0.006); // boots
    const f1: F = (x, y, z) => { const sh = column(new Table([[0.05, 0, -0.004, 0.040, 0.046, 0.044], [0.12, 0, -0.004, 0.040, 0.043, 0.045], [0.22, 0, -0.006, 0.048, 0.046, 0.052]]), 2)(x, y, z); const f = footN(x, y - 0.012, z) - 0.010; return smin(smax(sh, y - 0.205, 0.004), smin(f, ellip(-0.002, 0.034, 0.122, 0.047, 0.036, 0.062)(x, y, z), 0.02), 0.02) - 0.002 * Tailor.ridge(x * 20, y * 26, z * 20) * ss(0.05, 0.1, y); };
    addShoe('boots', (x, y, z) => smin(smax(f1(x, y, z), 0.012 - y, 0.003), Math.max(o(x, z), Math.abs(y - 0.013) - 0.013), 0.003), 900, 2.5, { paint: solePaint(0.0255) }, 0.24); }
  { const o = outline(0.004); // sandals, slides, flip-flops: straps lie on the foot
    const strap = (x: number, y: number, z: number, z0: number, w: number, lean = 0) => Math.max(footN(x, y - 0.012, z) - 0.0065, Math.abs(z - z0 - lean * x) - w, 0.004 - y);
    const shell = (d: number, x: number, y: number, z: number) => Math.max(d, -(footN(x, y - 0.012, z) + 0.004));
    addShoe('slides', (x, y, z) => { const sole = smax(o(x, z), Math.abs(y - 0.009) - 0.0095 - 0.006 * ss(0.06, -0.05, z), 0.005); return Math.min(sole, shell(strap(x, y, z, 0.085, 0.034), x, y, z)); }, 620, 2.5, { paint: (x, y, z) => { const Y = y / fk, Z = (z - fz) / fk; return Y < 0.020 ? { slot: SLOT.trim } : Math.abs(((Z - 0.085) / 0.012 + 100) % 2 - 1) < 0.42 && Math.abs(Z - 0.085) < 0.022 ? { slot: SLOT.accB } : undefined; } }, 0.1);
    addShoe('flipflops', (x, y, z) => { const sole = smax(o(x, z), Math.abs(y - 0.007) - 0.0075, 0.004); const a = Math.max(footN(x, y - 0.008, z) - 0.006, Math.abs(Math.abs(x + 0.016 - (0.140 - z) * 0.02) - (0.146 - z) * 0.62) - 0.0055, 0.03 - z, z - 0.150, 0.006 - y); return Math.min(sole, shell(a, x, y, z)); }, 520, 2.5, { paint: solePaint(0.014) }, 0.1);
    addShoe('sandals', (x, y, z) => { const sole = smax(o(x, z), Math.abs(y - 0.008) - 0.0085 - 0.010 * ss(0.05, -0.05, z), 0.004); const a = Math.min(strap(x, y, z, 0.118, 0.010, 0.25), strap(x, y, z, 0.076, 0.010, -0.2)), bk = Math.max(footN(x, y - 0.010, z) - 0.006, Math.abs(y - 0.066 - (z + 0.03) * 0.25) - 0.0065, z - 0.035); return Math.min(sole, shell(Math.min(a, bk), x, y, z)); }, 700, 2.5, { paint: solePaint(0.0165) }, 0.11);
  }
  if (!M) { // court shoes on a small heel, worn over feet_heel
    const o = outline(0.003, 0.012, 0.6), fh = heelWarp((x, y, z) => b.foot(x, y, z), 0.004), fN: F = (x, y, z) => fh(x * fk + fx, y * fk, z * fk + fz) / fk;
    const G = (z: number) => lift(z * fk + fz) / fk;
    addShoe('heels', (x, y, z) => { const g = G(z), sole = Math.max(o(x, z), Math.abs(y - g - 0.004) - 0.0042), top = mix(0.050, 0.026, ss(-0.02, 0.08, z)) + 0.5 * Math.abs(x) * (z > 0.05 ? 0.4 : 0); const vamp = Math.max(Math.min(fN(x, y, z) - 0.0055, 1), y - g - top - (z > 0.105 ? 0.05 : 0), (z > -0.02 && z < 0.105 && Math.abs(x) < 0.024) ? y - g - 0.012 : -1); const heel = cone(0, 0, -0.050, 0, 0.034, -0.044, 0.0085, 0.020)(x, y, z); return Math.min(Math.max(sole, 0.0 - y), Math.max(vamp, -(fN(x, y, z) + 0.004)), Math.max(heel, -y, y - g - 0.004)); }, 800, 2.5, {}, 0.12, 0.0032);
  }
  { // socks
    const skRaw = (topY: number): F => (x, y, z) => Math.min(footN(x, y, z), (b.leg(x * fk + fx, y * fk, z * fk + fz)) / fk) - 0.0048 - 0.0015 * ss(topY - 0.022, topY - 0.018, y);
    const sk = (topY: number): F => { const q = skRaw(topY); return (x, y, z) => Math.max(q(x, y, z), y - topY); };
    const sx = (topY: number): Partial<PartDef> => ({ raw: FL(skRaw(topY)), edge: (_x, y) => y - topY * fk });
    addShoe('socks', sk(0.17), 520, 1, { slot: SLOT.accB, ...sx(0.17) }, 0.2, 0.0044);
    addShoe('socks_knee', sk(0.40), 700, 1, { slot: SLOT.accB, ...sx(0.40) }, 0.44, 0.005);
  }
  return out;
}
void box;
