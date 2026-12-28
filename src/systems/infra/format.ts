// Shared by the pipeline (node) and the runtime (browser): element ids and the binary tile format.
// Tile = public/data/infra/tiles/<cx>_<cz>.bin, 512 m square. Little endian.
//   header  u32 magic 'INF1' | u32 nInst | u32 nWire | u32 nFace | u32 textBytes
//   inst    16 B: u8 type, u8 variant, u16 x, u16 z, u16 heading, u16 p(cm; free-standing lamps: height of the lantern if it is not the usual one), u16 y(cm above ground), u16 e, u16 seed
//   wire    16 B: i16 ax,az,ah, bx,bz,bh (2 cm units; x/z relative to tile centre, h above local ground), u16 sag(cm), u8 kind, u8 colour
//   face    16 B: u16 x, u16 z, u16 y(cm), u16 heading, u16 art, u16 text, u8 w(5 cm), u8 h(5 cm), u8 flags, u8 pad
//   base    trailer after the text, optional: u32 'BASE' | u32 n | n × 12 B: u16 list (0 inst, 1 wire, 2 face), u16 index, f32 ya, f32 yb (NaN = ground).
//           Absolute surface heights for whatever is on, or passes under, a bridge deck. Readers that stop after the text stay valid.
//   text    JSON: [uk, translit][]
export const TILE = 512;
export const MAGIC = 0x31464e49;
export const REC = 16;
export const BASE = 0x45534142;

/** Element ids. Local model space: Y up, base at the origin, "front"/arm direction = -Z at heading 0. */
export const T = {
  LAMP_CONC: 1, LAMP_STEEL: 2, LAMP_STEEL2: 3,
  OHL_STEEL: 4, OHL_STEEL_LAMP: 5, OHL_CONC: 6, OHL_CONC_LAMP: 7, OHL_LATTICE: 8,
  ORNATE3: 9, ORNATE5: 10, ORNATE1: 11, LAMP_PARK: 12,
  WOOD_LAMP: 13, WOOD: 14, UTIL_CONC: 15, UTIL_CONC_LAMP: 16,
  LAMP_WALL: 17, LAMP_ENTRANCE: 18,
  BRACKET: 19, BRACKET2: 20, INSULATOR: 21, HOOK: 22, FROG: 23,
  RAIL_MAST: 24, RAIL_BEAM: 25, RAIL_CANT: 26,
  SIG_POST: 27, SIG_ARM: 28, SIG_HEAD: 29, SIG_PED: 30,
  SIGN_POST: 31, BIGBOARD: 32, CITYLIGHT: 33, TUMBA: 34, CAMERA: 35,
  MAST_LATTICE: 36, MAST_MONO: 37, CHIMNEY: 38, WATER_TOWER: 39, WATCHTOWER: 40,
  HV110_1: 41, HV110_2: 42, HV330: 43,
  POLE_TRAFO: 44, SIGN_ARM: 45, NAME_POST: 46, /** street lantern on a bracket, clamped to a pole or wall at y */ LAMP_ARM: 47,
} as const;

export const W = {
  CONTACT: 0, SPAN: 1, MESSENGER: 2, DROPPER: 3, LV: 4, SERVICE: 5, CABLE: 6, BUNDLE: 7, HV: 8, STAY: 9,
} as const;
/** radius (m) per wire kind */
export const W_RADIUS = [0.0055, 0.004, 0.0055, 0.003, 0.0065, 0.006, 0.009, 0.02, 0.013, 0.007];

export interface Inst { type: number; v: number; x: number; z: number; hdg: number; p: number; y: number; e: number; seed: number; /** absolute height of the surface it stands on (bridges, and ground below bridges); undefined = seat it on the ground */ b?: number }
export interface Wire { ax: number; az: number; ah: number; bx: number; bz: number; bh: number; sag: number; kind: number; col: number; /** as Inst.b, per end */ ya?: number; yb?: number }
export interface Face { x: number; z: number; y: number; hdg: number; art: number; text: number; w: number; h: number; flags: number; /** as Inst.b */ b?: number }
export interface TileData { inst: Inst[]; wires: Wire[]; faces: Face[]; texts: [string, string][] }

/** lamps: head offset along the arm (m), head height (m), light kind. Used by both LOD models and the lights service. */
export const LAMP_INFO: Record<number, { arm: number; h: number; kind: 'cobra' | 'globe' | 'small'; r: number; two?: boolean }> = {
  [T.LAMP_CONC]: { arm: 1.7, h: 8.35, kind: 'cobra', r: 13 },
  [T.LAMP_STEEL]: { arm: 2.2, h: 10.4, kind: 'cobra', r: 16 },
  [T.LAMP_STEEL2]: { arm: 2.2, h: 10.4, kind: 'cobra', r: 16, two: true },
  [T.OHL_STEEL_LAMP]: { arm: 2.0, h: 9.9, kind: 'cobra', r: 15 },
  [T.OHL_CONC_LAMP]: { arm: 1.8, h: 9.5, kind: 'cobra', r: 15 },
  [T.ORNATE3]: { arm: 0, h: 4.25, kind: 'globe', r: 9 },
  [T.ORNATE5]: { arm: 0, h: 5.1, kind: 'globe', r: 11 },
  [T.ORNATE1]: { arm: 0, h: 3.75, kind: 'globe', r: 7.5 },
  [T.LAMP_PARK]: { arm: 0, h: 3.7, kind: 'globe', r: 7.5 },
  [T.WOOD_LAMP]: { arm: 1.15, h: 6.7, kind: 'cobra', r: 9.5 },
  [T.UTIL_CONC_LAMP]: { arm: 1.35, h: 7.35, kind: 'cobra', r: 10.5 },
  [T.LAMP_ARM]: { arm: 1.85, h: 0, kind: 'cobra', r: 11 },
  [T.LAMP_WALL]: { arm: 0.75, h: 0, kind: 'small', r: 7 },
  [T.LAMP_ENTRANCE]: { arm: 0.22, h: 0, kind: 'small', r: 5 },
};

/** what a lamp is for; passed to the `lights` service as `role` on every lamp of this layer */
export type LampRole = 'heritage' | 'park' | 'arterial' | 'street' | 'lane' | 'yard' | 'entrance';
export const LAMP_ROLE: Record<number, LampRole> = {
  [T.ORNATE1]: 'heritage', [T.ORNATE3]: 'heritage', [T.ORNATE5]: 'heritage', [T.LAMP_PARK]: 'park',
  [T.LAMP_STEEL]: 'arterial', [T.LAMP_STEEL2]: 'arterial', [T.OHL_STEEL_LAMP]: 'arterial', [T.OHL_CONC_LAMP]: 'arterial',
  [T.LAMP_CONC]: 'street', [T.WOOD_LAMP]: 'lane', [T.UTIL_CONC_LAMP]: 'lane', [T.LAMP_ARM]: 'street', [T.LAMP_WALL]: 'yard', [T.LAMP_ENTRANCE]: 'entrance',
};

const u16 = (v: number) => (v < 0 ? 0 : v > 65535 ? 65535 : Math.round(v));
const i16 = (v: number) => (v < -32768 ? -32768 : v > 32767 ? 32767 : Math.round(v));

export function encodeTile(cx: number, cz: number, t: TileData): Uint8Array {
  const x0 = cx * TILE, z0 = cz * TILE, mx = x0 + TILE / 2, mz = z0 + TILE / 2, k = 65535 / TILE;
  const text = new TextEncoder().encode(JSON.stringify(t.texts));
  const base: [number, number, number, number][] = []; const N = (v?: number) => v ?? NaN;
  t.inst.forEach((i, k) => { if (i.b !== undefined) base.push([0, k, i.b, NaN]); }); t.wires.forEach((w, k) => { if (w.ya !== undefined || w.yb !== undefined) base.push([1, k, N(w.ya), N(w.yb)]); }); t.faces.forEach((f, k) => { if (f.b !== undefined) base.push([2, k, f.b, NaN]); });
  const size = 20 + (t.inst.length + t.wires.length + t.faces.length) * REC + text.length + (base.length ? 8 + base.length * 12 : 0);
  const buf = new ArrayBuffer(size), d = new DataView(buf);
  d.setUint32(0, MAGIC, true); d.setUint32(4, t.inst.length, true); d.setUint32(8, t.wires.length, true);
  d.setUint32(12, t.faces.length, true); d.setUint32(16, text.length, true);
  let o = 20;
  const H = (h: number) => u16((((h % 360) + 360) % 360) / 360 * 65535);
  for (const i of t.inst) {
    d.setUint8(o, i.type); d.setUint8(o + 1, i.v);
    d.setUint16(o + 2, u16((i.x - x0) * k), true); d.setUint16(o + 4, u16((i.z - z0) * k), true);
    d.setUint16(o + 6, H(i.hdg), true); d.setUint16(o + 8, u16(i.p * 100), true); d.setUint16(o + 10, u16(i.y * 100), true);
    d.setUint16(o + 12, i.e, true); d.setUint16(o + 14, i.seed & 0xffff, true); o += REC;
  }
  for (const w of t.wires) {
    [w.ax - mx, w.az - mz, w.ah, w.bx - mx, w.bz - mz, w.bh].forEach((v, n) => d.setInt16(o + n * 2, i16(v * 50), true));
    d.setUint16(o + 12, u16(w.sag * 100), true); d.setUint8(o + 14, w.kind); d.setUint8(o + 15, w.col); o += REC;
  }
  for (const f of t.faces) {
    d.setUint16(o, u16((f.x - x0) * k), true); d.setUint16(o + 2, u16((f.z - z0) * k), true);
    d.setUint16(o + 4, u16(f.y * 100), true); d.setUint16(o + 6, H(f.hdg), true);
    d.setUint16(o + 8, f.art, true); d.setUint16(o + 10, f.text, true);
    d.setUint8(o + 12, Math.round(f.w * 20)); d.setUint8(o + 13, Math.round(f.h * 20)); d.setUint8(o + 14, f.flags); o += REC;
  }
  new Uint8Array(buf).set(text, o); o += text.length;
  if (base.length) { d.setUint32(o, BASE, true); d.setUint32(o + 4, base.length, true); o += 8; for (const [l, k, a, b] of base) { d.setUint16(o, l, true); d.setUint16(o + 2, k, true); d.setFloat32(o + 4, a, true); d.setFloat32(o + 8, b, true); o += 12; } }
  return new Uint8Array(buf);
}

export function decodeTile(cx: number, cz: number, buf: ArrayBuffer): TileData | null {
  const d = new DataView(buf);
  if (buf.byteLength < 20 || d.getUint32(0, true) !== MAGIC) return null;
  const x0 = cx * TILE, z0 = cz * TILE, mx = x0 + TILE / 2, mz = z0 + TILE / 2, k = TILE / 65535;
  const nI = d.getUint32(4, true), nW = d.getUint32(8, true), nF = d.getUint32(12, true), nT = d.getUint32(16, true);
  const t: TileData = { inst: new Array(nI), wires: new Array(nW), faces: new Array(nF), texts: [] };
  let o = 20;
  for (let i = 0; i < nI; i++, o += REC) t.inst[i] = {
    type: d.getUint8(o), v: d.getUint8(o + 1), x: x0 + d.getUint16(o + 2, true) * k, z: z0 + d.getUint16(o + 4, true) * k,
    hdg: d.getUint16(o + 6, true) / 65535 * 360, p: d.getUint16(o + 8, true) / 100, y: d.getUint16(o + 10, true) / 100,
    e: d.getUint16(o + 12, true), seed: d.getUint16(o + 14, true),
  };
  const g = (n: number) => d.getInt16(o + n * 2, true) / 50;
  for (let i = 0; i < nW; i++, o += REC) t.wires[i] = {
    ax: mx + g(0), az: mz + g(1), ah: g(2), bx: mx + g(3), bz: mz + g(4), bh: g(5),
    sag: d.getUint16(o + 12, true) / 100, kind: d.getUint8(o + 14), col: d.getUint8(o + 15),
  };
  for (let i = 0; i < nF; i++, o += REC) t.faces[i] = {
    x: x0 + d.getUint16(o, true) * k, z: z0 + d.getUint16(o + 2, true) * k, y: d.getUint16(o + 4, true) / 100,
    hdg: d.getUint16(o + 6, true) / 65535 * 360, art: d.getUint16(o + 8, true), text: d.getUint16(o + 10, true),
    w: d.getUint8(o + 12) / 20, h: d.getUint8(o + 13) / 20, flags: d.getUint8(o + 14),
  };
  if (nT) t.texts = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o, nT))); o += nT;
  if (buf.byteLength >= o + 8 && d.getUint32(o, true) === BASE) { const n = d.getUint32(o + 4, true); o += 8; const U = (v: number) => (Number.isNaN(v) ? undefined : v); for (let i = 0; i < n; i++, o += 12) { const l = d.getUint16(o, true), k = d.getUint16(o + 2, true), a = U(d.getFloat32(o + 4, true)), b = U(d.getFloat32(o + 8, true)); if (l === 0) t.inst[k].b = a; else if (l === 1) { t.wires[k].ya = a; t.wires[k].yb = b; } else t.faces[k].b = a; } }
  return t;
}
