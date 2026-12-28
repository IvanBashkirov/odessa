// Coats. Four vec4 (linear rgb + parameter) per coat: base·stripes, stripe colour·white amount, belly·patch amount, patch colour·dark points.
const l = (h: number, a: number): [number, number, number, number] => [...[16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2)), a] as any;
type C = [string, number, number, number, number, number, number, number, number];
const CATS: C[] = [ // name, base, stripes, stripe, white, belly, patch amount, patch, points
  ['ginger', 0xc08c5c, 0.75, 0x94552f, 0.18, 0xecc394, 0, 0, 0], ['tabby', 0x9a866c, 0.95, 0x2f2822, 0, 0xc2ab88, 0, 0, 0], ['black', 0x2b2725, 0, 0, 0, 0, 0, 0, 0], ['tuxedo', 0x2a2728, 0, 0, 0.55, 0, 0, 0, 0],
  ['calico', 0xe9e2d4, 0, 0, 0.35, 0, 0.5, 0xb27a4a, 0], ['white', 0xeeeae0, 0, 0, 1, 0, 0, 0, 0], ['grey', 0x6f7680, 0.12, 0x545b66, 0, 0x858c96, 0, 0, 0], ['tabbywhite', 0x958470, 0.95, 0x2d2723, 0.62, 0xc2ab88, 0, 0, 0],
  ['gingerwhite', 0xc49264, 0.65, 0x9a5c36, 0.7, 0xecc394, 0, 0, 0], ['cream', 0xdcc09a, 0.35, 0xc49a6a, 0, 0xf0e2c8, 0, 0, 0], ['tortie', 0x2a211d, 0, 0, 0, 0, 0.46, 0xb06c34, 0], ['siamese', 0xd8c8ae, 0, 0, 0, 0, 0, 0, 0.9]];
const DOGS: C[] = [['sandy', 0xc29a63, 0.25, 0x8a6236, 0.2, 0xe2caa0, 0, 0, 0.6], ['blacktan', 0x9a6636, 1, 0x1c1918, 0.1, 0xb98952, 0, 0, 0.3], ['black', 0x211e1d, 0.2, 0x171515, 0.3, 0x2c2826, 0, 0, 0], ['wolf', 0xa09078, 0.8, 0x4c443b, 0, 0xcfc0a4, 0, 0, 0.7], ['patched', 0xe6dfd0, 0, 0, 0.5, 0xe6dfd0, 0.42, 0x6d4526, 0],
  ['redwhite', 0xb5703a, 0.2, 0x8e4f26, 0.75, 0xe6d2b4, 0, 0, 0], ['cream', 0xe0cda8, 0.1, 0xc9ae80, 0.1, 0xf0e4cb, 0, 0, 0.2]];
export const CAT_COATS = CATS.map((c) => c[0]), DOG_COATS = DOGS.map((c) => c[0]);
const enc = (c: C) => [l(c[1], c[2]), l(c[3], c[4]), l(c[5], c[6]), l(c[7], c[8])]; const blank: C = ['', 0, 0, 0, 0, 0, 0, 0, 0];
export const COAT_TABLE: [number, number, number, number][] = [...Array.from({ length: 20 }, (_, i) => CATS[i] ?? blank), ...DOGS].flatMap(enc);
/** plumage ids used by the shader */
export const PLUMAGE: Record<string, number[]> = { gull: [40, 40, 40, 41], pigeon: [42, 42, 42, 43, 43, 44], cormorant: [45], crow: [46], sparrow: [47], swift: [48], swan: [49], duck: [50, 51], butterfly: [53, 53, 54, 55, 56], moth: [57], lizard: [60], dolphin: [63] };
