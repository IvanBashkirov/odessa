// Live, parameter-driven sounds. Each kernel is a SELF-CONTAINED class (no imports, no outer names): its source text is
// pasted into an AudioWorklet module (worklets.ts) and the very same class is run offline by the tests.
// Contract: new K(sampleRate, cfg); process(outL, outR | null, inp | null, n, [p0, p1, p2, p3])

/** Petrol / diesel / electric engine. p = [rpm, load 0..1, running 0..1, roughness 0..1] */
export class EngineKernel {
  sr: number; c: any; ph = 0; rpm = 800; load = 0; run = 0; cyl = 0; e1 = 0; e2 = 0; kn = 0; tk = 0;
  line: Float32Array; lp = 0; w = 0; seed = 1; b: Float64Array; wh = 0; dc = 0; px = 0; amp: number[]; lpo = 0; idle = 0; it = 0; na = 0;
  constructor(sr: number, cfg: any) {
    this.sr = sr;
    this.c = Object.assign({ cyl: 4, f: [115, 260, 620], q: [2.2, 2, 1.6], g: [1, 0.7, 0.35], pipe: 2.6, refl: 0.5, noise: 0.3, knock: 0, tick: 0.08, whine: 0, whineK: 9, uneven: 0.12, bright: 2600, level: 1, electric: 0 }, cfg || {});
    this.line = new Float32Array(4096); this.b = new Float64Array(24); this.amp = [];
    for (let i = 0; i < 12; i++) this.amp.push(1 + this.c.uneven * (((i * 7919) % 13) / 6 - 1));
    this.seed = 12345 + this.c.cyl * 77;
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return this.seed / 2147483648; }
  co(f: number) { return 2 * Math.sin(Math.PI * Math.min(f, this.sr * 0.15) / this.sr); }
  bp(k: number, x: number, g: number, q: number) { // Chamberlin band-pass, state at b[k], b[k+1]; g = co(frequency), worked out once per block
    const b = this.b; b[k] += g * b[k + 1]; const h = x - b[k] - b[k + 1] / q; b[k + 1] += g * h; return b[k + 1] / q;
  }
  process(L: Float32Array, R: Float32Array | null, _in: Float32Array | null, n: number, p: ArrayLike<number>) {
    const c = this.c, sr = this.sr, k = 1 - Math.exp(-1 / (0.045 * sr)), kl = 1 - Math.exp(-1 / (0.06 * sr)), kr = 1 - Math.exp(-1 / (0.12 * sr));
    const plen = Math.max(8, Math.min(4000, Math.round(sr * 2 * c.pipe / 520))), blow = 1 - Math.exp(-6.283 * c.bright / sr);
    const up = 1 + 0.25 * Math.min(1, this.rpm / 6000), g0 = this.co(c.f[0] * up), g1 = this.co(c.f[1] * up), g2 = this.co(c.f[2] * up), gk = this.co(1750), gk2 = this.co(900), gt = this.co(3300), gi = this.co(420 + this.rpm * 0.12), ge = this.co(300 + 900 * Math.min(1, this.rpm / 3000));
    if (++this.it % 12 === 0) this.idle = this.idle * 0.7 + this.rnd() * 14; // hunting idle
    for (let i = 0; i < n; i++) {
      this.rpm += (p[0] + this.idle - this.rpm) * k; this.load += (p[1] - this.load) * kl; this.run += (p[2] - this.run) * kr;
      const rpm = Math.max(60, this.rpm), load = this.load, run = this.run; let x = 0;
      if (c.electric) {
        const f = rpm / 60; this.wh += f * c.whineK / sr; if (this.wh >= 1) this.wh -= 1; const w = this.wh * 6.28318, v = Math.min(1, rpm / 3000);
        x = (Math.sin(w) * 0.5 + Math.sin(w * 2) * 0.22 + Math.sin(w * 3 + Math.sin(w) * 0.6) * 0.16) * v * (0.25 + 0.75 * load) * 0.5 + this.bp(0, this.rnd(), ge, 0.8) * 0.25 * v;
      } else {
        this.ph += rpm / 120 * c.cyl / sr;
        if (this.ph >= 1) { // a cylinder fires
          this.ph -= 1; this.cyl = (this.cyl + 1) % c.cyl; const a = (0.3 + 0.7 * load) * this.amp[this.cyl] * (1 + 0.1 * this.rnd() * (1 + 2 * p[3]));
          this.e1 = a; this.e2 = a; this.kn = c.knock * (1.15 - 0.4 * load) * (0.8 + 0.3 * this.rnd()); this.tk = c.tick;
          this.na = Math.exp(-1 / (sr * Math.min(0.006, 14 / (rpm * c.cyl))));
        }
        this.e1 *= this.na || 0.99; this.e2 *= 0.992 - 0.004; // sharp pressure pulse with a shorter counter-pulse
        const puff = this.e1 - 0.75 * this.e2 + this.rnd() * this.e1 * c.noise;
        // exhaust pipe: open-end reflection inverts, muffler dulls
        const d = this.line[(this.w - plen + 4096) & 4095]; this.lp += (d - this.lp) * 0.35; const y = puff - c.refl * this.lp; this.line[this.w] = y; this.w = (this.w + 1) & 4095;
        x = this.bp(0, y, g0, c.q[0]) * c.g[0] + this.bp(2, y, g1, c.q[1]) * c.g[1] + this.bp(4, y, g2, c.q[2]) * c.g[2] + y * 0.08;
        this.kn *= 0.9965; this.tk *= 0.994; const r = this.rnd();
        if (c.knock) x += this.bp(6, r * this.kn, gk, 1.6) * 0.9 + this.bp(10, r * this.kn, gk2, 2) * 0.5;
        x += this.bp(8, r * this.tk, gt, 1.2) * 0.8 + this.bp(12, r, gi, 0.9) * load * 0.12 * Math.min(1, rpm / 3500); // valve gear, intake
        if (c.whine) { this.wh += rpm / 60 * c.whineK / sr; if (this.wh >= 1) this.wh -= 1; x += Math.sin(this.wh * 6.28318) * c.whine * Math.min(1, rpm / 4000); }
        x *= 0.55 + 0.75 * Math.min(1, rpm / 5500);
      }
      this.lpo += (x - this.lpo) * blow; const o = this.lpo - this.px + 0.996 * this.dc; this.px = this.lpo; this.dc = o;
      const z = Math.max(-3, Math.min(3, o * 1.6 * run)), s = z * (27 + z * z) / (27 + 9 * z * z) * 0.5 * c.level; L[i] = s; if (R) R[i] = s;
    }
  }
}

/** Tatra T3 / KTM tram, and with rail = 0 a trolleybus. p = [speed m/s, throttle −1..1, curvature 1/m, powered 0..1] */
export class TramKernel {
  sr: number; c: any; v = 0; th = 0; cv = 0; on = 0; x = 0; seed = 7; b: Float64Array; ax: number[]; hit: Float64Array; hw: Float64Array; m = 0; g = 0; g2 = 0; s = [0, 0, 0]; sq = 0; sqT = 0; it = 0; wob = 0; wt = 0; comp = 0; cp = 0;
  constructor(sr: number, cfg: any) {
    this.sr = sr; this.c = Object.assign({ rail: 1, joint: 12.5, axles: [0, 1.9, 6.4, 8.3], motor: 38, gen: 1, level: 1, squeal: 1 }, cfg || {});
    this.b = new Float64Array(24); this.ax = this.c.axles.map((a: number) => Math.floor(a / this.c.joint)); this.hit = new Float64Array(8); this.hw = new Float64Array(4);
    [[82, 0.09], [196, 0.06], [455, 0.035], [1180, 0.02]].forEach((q, i) => { this.hw[i] = q[0]; this.hit[4 + i] = q[1]; });
  }
  rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0; return this.seed / 2147483648; }
  /** fast sine, x in radians, any sign */
  sn(x: number) { x *= 0.15915494; x -= Math.floor(x); const y = 2 * x - 1, z = -4 * y * (1 - (y < 0 ? -y : y)); return 0.225 * (z * (z < 0 ? -z : z) - z) + z; }
  co(f: number) { return 2 * Math.sin(Math.PI * Math.min(f, this.sr * 0.15) / this.sr); }
  bp(k: number, x: number, g: number, q: number) { const b = this.b; b[k] += g * b[k + 1]; const h = x - b[k] - b[k + 1] / q; b[k + 1] += g * h; return b[k + 1] / q; }
  process(L: Float32Array, R: Float32Array | null, _in: Float32Array | null, n: number, p: ArrayLike<number>) {
    const c = this.c, sr = this.sr, k = 1 - Math.exp(-1 / (0.15 * sr)), T = 6.2831853, rb = Math.min(1.4, this.v / 12), roll = Math.pow(rb, 1.15), g0 = this.co(c.rail ? 62 + 40 * rb : 95), g1 = this.co(c.rail ? 210 + 160 * rb : 620 + 500 * rb), g2 = this.co(950 + 700 * rb), gh = this.co(1500), gs = this.co(3900), gf = this.co(780), gc = this.co(210), sd = [0, 1, 2, 3].map((j) => 1 - 1 / (this.hit[4 + j] * sr));
    if (++this.it % 10 === 0) { this.wt = this.rnd(); // squeal comes and goes as the flange bites
      const want = c.rail * c.squeal * Math.max(0, Math.min(1, (this.cv - 0.012) / 0.03)) * Math.min(1, this.v / 2.5) * (this.v < 9 ? 1 : 0.4); this.sqT = this.rnd() > -0.35 ? want * (0.6 + 0.4 * this.rnd()) : 0; }
    for (let i = 0; i < n; i++) {
      this.v += (Math.abs(p[0]) - this.v) * k; this.th += (p[1] - this.th) * k; this.cv += (Math.abs(p[2]) - this.cv) * k; this.on += (p[3] - this.on) * k;
      const v = this.v, r = this.rnd(), rv = Math.min(1.4, v / 12); let o = 0; this.x += v / sr; this.wob += (this.wt - this.wob) * 0.0004;
      if (c.rail) {
        o += this.bp(0, r, g0, 1.4) * 2.2 * roll + this.bp(2, r, g1, 1.1) * 1.15 * roll + this.bp(4, r, g2, 0.9) * 0.32 * roll;
        for (let a = 0; a < this.ax.length; a++) { const q = Math.floor((this.x + c.axles[a]) / c.joint); if (q !== this.ax[a]) { this.ax[a] = q; const h = Math.min(1, v / 9) * (0.75 + 0.25 * this.rnd()); this.hit[0] += h; this.hit[1] += h * 0.8; this.hit[2] += h * 0.5; this.hit[3] += h * 0.25; } }
        if (this.hit[0] > 1e-4) for (let j = 0; j < 4; j++) { this.hit[j] *= sd[j]; this.b[16 + j] += T * this.hw[j] / sr; if (this.b[16 + j] > T) this.b[16 + j] -= T; o += this.sn(this.b[16 + j]) * this.hit[j] * (j ? 0.75 : 0.5); }
        o += this.bp(6, r * this.hit[2], gh, 1) * 0.5;
        this.sq += (this.sqT - this.sq) * 0.00035;
        if (this.sq > 0.002) { const w = 1 + 0.012 * this.wob, st = 0.75 + 0.25 * this.sn((this.s[0] += T * 74 / sr)); this.s[1] += T * 1520 * w / sr; this.s[2] += T * 2410 * w / sr; if (this.s[1] > T) this.s[1] -= T; if (this.s[2] > T) this.s[2] -= T; o += (this.sn(this.s[1] + 0.8 * this.sn(this.s[1] * 2)) * 0.3 + this.sn(this.s[2]) * 0.22 + this.bp(8, r, gs, 7) * 0.8) * this.sq * st; }
      } else o += this.bp(0, r, g0, 1) * 1.1 * rv + this.bp(2, r, g1, 0.7) * 0.75 * rv;
      const eff = Math.min(1, Math.abs(this.th)); this.m += v * c.motor / sr; if (this.m >= 1) this.m -= 1; // traction motor + gears climb with speed
      const mw = this.m * T, mg = (0.16 + 0.84 * eff) * Math.min(1, v / 1.5) * this.on; o += (this.sn(mw) * 0.2 + this.sn(2 * mw + 0.4 * this.sn(mw)) * 0.13 + this.sn(5 * mw) * 0.06) * mg * 0.9;
      this.g += 146 / sr; if (this.g >= 1) this.g -= 1; this.g2 += 584.6 / sr; if (this.g2 >= 1) this.g2 -= 1; // dynamotor: the constant hum of a waiting tram
      o += (this.sn(this.g * T) * 0.05 + this.sn(this.g2 * T) * 0.018 + this.bp(10, r, gf, 0.9) * 0.09) * c.gen * this.on;
      if (!c.rail) { this.comp = (this.comp + 1 / sr) % 19; if (this.comp < 4.5) { this.cp = (this.cp + 13.5 / sr) % 1; o += this.bp(12, r * Math.exp(-this.cp * 9), gc, 1.5) * 0.7 * this.on; } } // air compressor
      const z = Math.max(-3, Math.min(3, o * 0.9)), s = z * (27 + z * z) / (27 + 9 * z * z) * 0.55 * c.level; L[i] = s; if (R) R[i] = s;
    }
  }
}

/** Live acoustic space, 8-line feedback delay network. p = [size, t60 s, damping Hz, unused] mono in → stereo out */
export class SpaceKernel {
  sr: number; len: number[]; cur: Float64Array; tgt: Float64Array; line: Float32Array[]; w = 0; f: Float64Array; v: Float64Array; ap: Float32Array; aw = 0; lastSize = -1;
  constructor(sr: number, _cfg: any) {
    this.sr = sr; this.len = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797]; this.line = this.len.map(() => new Float32Array(16384)); // up to 0.34 s at 48 kHz
    this.cur = new Float64Array(8); this.tgt = new Float64Array(8); this.f = new Float64Array(8); this.v = new Float64Array(8); this.ap = new Float32Array(1024);
    for (let i = 0; i < 8; i++) this.cur[i] = this.len[i] * sr;
  }
  process(L: Float32Array, R: Float32Array | null, inp: Float32Array | null, n: number, p: ArrayLike<number>) {
    const sr = this.sr, size = Math.max(0.12, Math.min(3.6, p[0])), t60 = Math.max(0.05, p[1]), a = 1 - Math.exp(-6.283 * Math.min(p[2], sr * 0.45) / sr), g = this.b(size, t60);
    for (let i = 0; i < n; i++) {
      let x = inp ? inp[i] : 0; const o = this.ap[(this.aw - 223 + 1024) & 1023], y0 = -0.6 * x + o; this.ap[this.aw] = x + 0.6 * y0; this.aw = (this.aw + 1) & 1023; x = y0; // one allpass to smear clicks
      let s = 0, l = 0, r = 0;
      for (let k = 0; k < 8; k++) { this.cur[k] += (this.tgt[k] - this.cur[k]) * 0.00004; const d = this.cur[k], di = d | 0, fr = d - di, B = this.line[k], q = B[(this.w - di + 16384) & 16383] * (1 - fr) + B[(this.w - di - 1 + 16384) & 16383] * fr; this.f[k] += (q - this.f[k]) * a; const z = this.f[k] * g[k]; this.v[k] = z; s += z; if (k & 1) l += k & 2 ? -z : z; else r += k & 2 ? -z : z; }
      s *= 0.25; for (let k = 0; k < 8; k++) this.line[k][this.w] = x + this.v[k] - s + 1e-20; this.w = (this.w + 1) & 16383; L[i] = l * 0.5; if (R) R[i] = r * 0.5;
    }
  }
  b(size: number, t60: number) { const g: number[] = []; for (let k = 0; k < 8; k++) { this.tgt[k] = Math.min(16000, this.len[k] * size * this.sr); g.push(Math.pow(0.001, this.len[k] * size / t60)); } return g; }
}

export const ENGINES: Record<string, any> = {
  // VAZ-2101…07: a thin, raspy, slightly uneven four with audible valve clatter and a singing gearbox
  zhiguli: { level: 1.36, cyl: 4, f: [128, 330, 840], q: [2, 2.4, 2], g: [0.9, 0.95, 0.95], pipe: 2.4, refl: 0.55, noise: 0.4, tick: 0.4, whine: 0.035, whineK: 11, uneven: 0.22, bright: 3400 },
  modern: { cyl: 4, f: [95, 210, 480], q: [1.8, 1.6, 1.4], g: [1, 0.5, 0.2], pipe: 3.2, refl: 0.35, noise: 0.18, tick: 0.05, uneven: 0.05, bright: 1500, level: 2.53 },
  electric: { electric: 1, whineK: 8, bright: 6000, level: 0.174 },
  // Bogdan / Etalon minibus: small rattling diesel
  marshrutka: { level: 0.79, cyl: 4, f: [88, 215, 560], q: [2.2, 2, 1.8], g: [1.1, 0.8, 0.45], pipe: 3.4, refl: 0.5, noise: 0.4, knock: 1.5, tick: 0.16, uneven: 0.18, bright: 2600, whine: 0.03, whineK: 14 },
  bus: { cyl: 6, f: [72, 170, 420], q: [2, 1.8, 1.6], g: [1.2, 0.8, 0.4], pipe: 4.2, refl: 0.5, noise: 0.35, knock: 1.1, tick: 0.1, uneven: 0.1, bright: 1900, level: 1.15 },
  truck: { cyl: 8, f: [64, 150, 390], q: [2.2, 2, 1.6], g: [1.3, 0.9, 0.5], pipe: 4, refl: 0.6, noise: 0.45, knock: 1.3, tick: 0.1, uneven: 0.2, bright: 2200, level: 0.784 },
  moto: { level: 2.2, cyl: 2, f: [140, 380, 900], q: [2.4, 2.2, 1.8], g: [1, 1, 0.6], pipe: 1.2, refl: 0.65, noise: 0.4, tick: 0.2, uneven: 0.3, bright: 4200 },
  scooter: { cyl: 1, f: [230, 620, 1500], q: [2.6, 2.4, 2], g: [1, 0.9, 0.6], pipe: 0.7, refl: 0.6, noise: 0.4, tick: 0.1, uneven: 0.1, bright: 4200, level: 1.97 },
  boat: { level: 2.4, cyl: 3, f: [82, 190, 460], q: [2.4, 2.2, 1.6], g: [1.2, 0.8, 0.35], pipe: 1.8, refl: 0.6, noise: 0.6, tick: 0.05, uneven: 0.12, bright: 1500 },
};
export const TRAMS: Record<string, any> = { tram: {}, trolley: { level: 0.7, rail: 0, motor: 52, gen: 0.7 } };
export const KERNELS = { engine: EngineKernel, tram: TramKernel, space: SpaceKernel } as const;
export type KernelName = keyof typeof KERNELS;
