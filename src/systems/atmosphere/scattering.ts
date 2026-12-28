// CPU atmosphere model (after Hillaire 2020): Rayleigh + Mie + ozone single scattering with an isotropic
// multiple-scattering term. Produces a small sky-view table for the dome, and from the same numbers the horizon
// colours for fog, the ambient cube for materials and the colour of sunlight — so everything always agrees.
// Lengths in km. Radiance is per unit of solar irradiance.

const RG = 6360, RT = 6460;
const BR = [5.802e-3, 13.558e-3, 33.1e-3];
const HR = 8, HM = 1.2;
const BO = [0.65e-3, 1.881e-3, 0.085e-3];
export const mie = { sca: 0.0085, abs: 0.0011, g: 0.78 };

type V3 = [number, number, number];
const TW = 96, TH = 32;
const trans = new Float32Array(TW * TH * 3);
const MW = 24, MH = 8;
const ms = new Float32Array(MW * MH * 3);

function density(h: number) {
  return [Math.exp(-h / HR), Math.exp(-h / HM), Math.max(0, 1 - Math.abs(h - 25) / 15)] as V3;
}
function raySphere(r: number, mu: number, R: number): number {
  const d = r * r * (mu * mu - 1) + R * R;
  return d < 0 ? -1 : -r * mu + Math.sqrt(d);
}
function hitsGround(r: number, mu: number) { return mu < 0 && r * r * (mu * mu - 1) + RG * RG >= 0; }

// mu parametrised so that the horizon region gets most texels
const muOf = (u: number) => { const s = u * 2 - 1; return Math.sign(s) * s * s * 1.0; };
const uOf = (mu: number) => 0.5 + 0.5 * Math.sign(mu) * Math.sqrt(Math.min(1, Math.abs(mu)));

const tmpT: V3 = [0, 0, 0], tmpM: V3 = [0, 0, 0];
function sampleT(h: number, mu: number, out: V3): V3 {
  return bil(trans, TW, TH, uOf(mu), Math.sqrt(Math.max(0, h) / (RT - RG)), out);
}
function sampleM(h: number, mu: number, out: V3): V3 {
  return bil(ms, MW, MH, uOf(mu), Math.sqrt(Math.max(0, h) / (RT - RG)), out);
}
function bil(a: Float32Array, W: number, H: number, u: number, v: number, out: V3): V3 {
  const x = Math.min(W - 1.001, Math.max(0, u * (W - 1))), y = Math.min(H - 1.001, Math.max(0, v * (H - 1)));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
  const i = (y0 * W + x0) * 3, j = i + W * 3;
  const a0 = (1 - fx) * (1 - fy), a1 = fx * (1 - fy), a2 = (1 - fx) * fy, a3 = fx * fy;
  for (let k = 0; k < 3; k++) out[k] = a[i + k] * a0 + a[i + 3 + k] * a1 + a[j + k] * a2 + a[j + 3 + k] * a3;
  return out;
}

export function buildTables() {
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const h = (y / (TH - 1)) ** 2 * (RT - RG), r = RG + h + 0.001, mu = muOf(x / (TW - 1));
    const o = (y * TW + x) * 3;
    // soften the ground cut-off: the sun has a disc and refraction, and a hard edge would band
    const muH = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2));
    const vis = Math.min(1, Math.max(0, (mu - muH + 0.012) / 0.018));
    if (vis <= 0) { trans[o] = trans[o + 1] = trans[o + 2] = 0; continue; }
    const m = Math.max(mu, muH + 1e-4);
    const L = raySphere(r, m, RT), N = 48;
    let a = 0, b = 0, c = 0, prev = 0;
    for (let i = 0; i < N; i++) {
      const t1 = L * ((i + 1) / N) ** 2, t = (prev + t1) / 2, dt = t1 - prev; prev = t1;
      const d = density(Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * m) - RG));
      a += d[0] * dt; b += d[1] * dt; c += d[2] * dt;
    }
    for (let k = 0; k < 3; k++) trans[o + k] = vis * Math.exp(-(a * BR[k] + b * (mie.sca + mie.abs) + c * BO[k]));
  }
  // multiple scattering
  const DIRS = 32;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const h = (y / (MH - 1)) ** 2 * (RT - RG) * 0.98 + 0.01, r = RG + h, muS = muOf(x / (MW - 1));
    const L2 = [0, 0, 0], F = [0, 0, 0];
    for (let d = 0; d < DIRS; d++) {
      const cz = 1 - (2 * (d + 0.5)) / DIRS, ph = d * 2.399963, sz = Math.sqrt(1 - cz * cz);
      const cosSunV = cz * muS + sz * Math.cos(ph) * Math.sqrt(Math.max(0, 1 - muS * muS));
      const ground = hitsGround(r, cz);
      const Lm = ground ? -r * cz - Math.sqrt(Math.max(0, r * r * (cz * cz - 1) + RG * RG)) : raySphere(r, cz, RT);
      const N = 16; const T = [1, 1, 1]; let prev = 0;
      for (let i = 0; i < N; i++) {
        const t1 = Lm * ((i + 1) / N) ** 1.6, t = (prev + t1) / 2, dt = t1 - prev; prev = t1;
        const rr = Math.sqrt(r * r + t * t + 2 * r * t * cz), hh = Math.max(0, rr - RG);
        const de = density(hh);
        sampleT(hh, (r * muS + t * cosSunV) / rr, tmpT);
        for (let k = 0; k < 3; k++) {
          const sc = de[0] * BR[k] + de[1] * mie.sca, ex = sc + de[1] * mie.abs + de[2] * BO[k] + 1e-9;
          const st = Math.exp(-ex * dt), q = (1 - st) / ex;
          L2[k] += T[k] * sc * tmpT[k] * q * (1 / (4 * Math.PI)); F[k] += T[k] * sc * q;
          T[k] *= st;
        }
      }
      if (ground) {
        const rr = RG; const muG = (r * muS + Lm * cosSunV) / rr;
        sampleT(0, muG, tmpT);
        for (let k = 0; k < 3; k++) L2[k] += T[k] * tmpT[k] * Math.max(0, muG) * 0.25 / Math.PI;
      }
    }
    const o = (y * MW + x) * 3;
    for (let k = 0; k < 3; k++) ms[o + k] = (L2[k] / DIRS) / (1 - Math.min(0.95, F[k] / DIRS));
  }
}

const CAM_H = 0.12;
/** Sky radiance in the direction (elevation el, azimuth phi away from the sun). */
export function skyRadiance(el: number, phi: number, sunY: number, out: V3): V3 {
  const r = RG + CAM_H, mu = Math.sin(el);
  const cosVS = mu * sunY + Math.cos(el) * Math.cos(phi) * Math.sqrt(Math.max(0, 1 - sunY * sunY));
  const L = Math.min(raySphere(r, mu, RT), 900);
  const pr = (3 / (16 * Math.PI)) * (1 + cosVS * cosVS);
  const g = mie.g, g2 = g * g;
  const pm = (3 / (8 * Math.PI)) * ((1 - g2) * (1 + cosVS * cosVS)) / ((2 + g2) * Math.pow(Math.max(1e-4, 1 + g2 - 2 * g * cosVS), 1.5));
  let t0 = 1, t1_ = 1, t2 = 1; out[0] = out[1] = out[2] = 0;
  const N = 22; let prev = 0;
  for (let i = 0; i < N; i++) {
    const t1 = L * ((i + 1) / N) ** 2.4, t = prev + (t1 - prev) * 0.45, dt = t1 - prev; prev = t1;
    const rr = Math.sqrt(r * r + t * t + 2 * r * t * mu), h = Math.max(0, rr - RG);
    const dR = Math.exp(-h / HR), dM = Math.exp(-h / HM), dO = Math.max(0, 1 - Math.abs(h - 25) / 15);
    const muS = (r * sunY + t * cosVS) / rr;
    sampleT(h, muS, tmpT); sampleM(h, muS, tmpM);
    for (let k = 0; k < 3; k++) {
      const sr = dR * BR[k], sm = dM * mie.sca, ex = sr + sm + dM * mie.abs + dO * BO[k] + 1e-9;
      const S = tmpT[k] * (sr * pr + sm * pm) + tmpM[k] * (sr + sm);
      const T = k === 0 ? t0 : k === 1 ? t1_ : t2, st = Math.exp(-ex * dt);
      out[k] += T * S * (1 - st) / ex;
      if (k === 0) t0 *= st; else if (k === 1) t1_ *= st; else t2 *= st;
    }
  }
  return out;
}
export function sunTransmittance(sunY: number, out: V3): V3 { return sampleT(CAM_H, sunY, out); }

export const LUT_W = 64, LUT_H = 48;
/** texel → angles: azimuth away from the sun, elevation */
export const lutPhi = (x: number) => Math.PI * (x / (LUT_W - 1)) ** 2;
export const lutEl = (y: number) => (Math.PI / 2) * (y / (LUT_H - 1)) ** 2;

/** Incrementally computed sky-view table (raw radiance per unit solar irradiance). */
export class SkyView {
  data = new Float32Array(LUT_W * LUT_H * 3);
  private work = new Float32Array(LUT_W * LUT_H * 3);
  private row = LUT_H;
  private sunY = 0;
  start(sunY: number) { this.sunY = sunY; this.row = 0; }
  get busy() { return this.row < LUT_H; }
  /** returns true when a new table has just been completed */
  step(rows: number): boolean {
    if (this.row >= LUT_H) return false;
    const c: V3 = [0, 0, 0];
    for (let n = 0; n < rows && this.row < LUT_H; n++, this.row++) {
      const el = lutEl(this.row);
      for (let x = 0; x < LUT_W; x++) {
        skyRadiance(el, lutPhi(x), this.sunY, c);
        const o = (this.row * LUT_W + x) * 3;
        this.work[o] = c[0]; this.work[o + 1] = c[1]; this.work[o + 2] = c[2];
      }
    }
    if (this.row < LUT_H) return false;
    const t = this.data; this.data = this.work; this.work = t;
    return true;
  }
}
