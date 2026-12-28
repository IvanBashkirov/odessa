// Shared atlas pages for signs and decals. Cells are reserved synchronously, painted on one small software canvas
// under a per-frame time budget, and uploaded as sub-rectangles.
import * as THREE from 'three';
import { liveTexture, type Generator } from './generator';

export type PageKind = 'sign' | 'lit' | 'decal';
const SIZE = 2048, PAD = 4;
export interface Page { kind: PageKind; index: number; texture: THREE.Texture; gl: WebGLTexture; x: number; y: number; rowH: number; used: number }
export interface Cell { page: Page; x: number; y: number; w: number; h: number }
export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
interface Job { cell: Cell; draw: Draw; bleed: [number, number, number] | null; label: string }

export class Atlas {
  readonly pages: Page[] = [];
  private queue: Job[] = [];
  private canvas = document.createElement('canvas');
  readonly c2d: CanvasRenderingContext2D;
  readonly stats = { cells: 0, maxMs: 0, totalMs: 0 };
  hold = true;
  constructor(private gen: Generator, private renderer: THREE.WebGLRenderer) {
    this.canvas.width = 1024 + PAD * 2; this.canvas.height = 1024 + PAD * 2;
    this.c2d = this.canvas.getContext('2d', { willReadFrequently: true })!;
  }
  get pending() { return this.queue.length; }

  alloc(kind: PageKind, w: number, h: number): Cell {
    w = Math.min(1024, Math.max(8, Math.ceil(w))); h = Math.min(1024, Math.max(8, Math.ceil(h)));
    const fw = w + PAD * 2, fh = h + PAD * 2;
    let p = this.pages.find((q) => {
      if (q.kind !== kind) return false;
      if (q.x + fw <= SIZE && fh <= q.rowH && fh > q.rowH * 0.6) return true;            // fits the open shelf
      if (q.x + fw <= SIZE && fh > q.rowH && q.y + fh <= SIZE && q.x < SIZE * 0.25) return true; // grow a young shelf
      return q.y + q.rowH + fh <= SIZE;
    });
    if (!p) this.pages.push((p = this.newPage(kind)));
    const open = p.x + fw <= SIZE && ((fh <= p.rowH && fh > p.rowH * 0.6) || (fh > p.rowH && p.y + fh <= SIZE && p.x < SIZE * 0.25));
    if (!open) { p.y += p.rowH; p.x = 0; p.rowH = 0; }
    p.rowH = Math.max(p.rowH, fh);
    const cell = { page: p, x: p.x + PAD, y: p.y + PAD, w, h };
    p.x += fw; p.used += fw * fh; this.stats.cells++;
    return cell;
  }
  private newPage(kind: PageKind): Page {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    this.gen.state.save();
    const t = this.gen.storage(gl.SRGB8_ALPHA8, SIZE, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5); // neighbours would bleed beyond this
    this.gen.state.restore();
    const index = this.pages.filter((p) => p.kind === kind).length;
    const texture = liveTexture({ gl: t }, SIZE, THREE.SRGBColorSpace); texture.name = `atlas.${kind}.${index}`;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    return { kind, index, texture, gl: t, x: 0, y: 0, rowH: 0, used: 0 };
  }
  /** bleed: colour written under fully transparent texels so mipmaps have no dark fringe. null = opaque cell, edges are extruded. */
  paint(cell: Cell, draw: Draw, bleed: Job['bleed'], label: string) { this.queue.push({ cell, draw, bleed, label }); }

  step(budgetMs: number) {
    if (this.hold || !this.queue.length) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext, t0 = performance.now();
    const dirty = new Set<Page>();
    this.gen.state.save(); gl.activeTexture(gl.TEXTURE0);
    try {
      do {
        const j = this.queue.shift()!, { w, h, page } = j.cell, c = this.c2d, W = w + PAD * 2, H = h + PAD * 2;
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
        c.beginPath(); c.rect(PAD, PAD, w, h); c.clip(); c.translate(PAD, PAD);
        c.textBaseline = 'middle'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineCap = 'round';
        try { j.draw(c, w, h); } catch (e) { console.error(`[textures] sign "${j.label}"`, e); }
        c.restore();
        const img = c.getImageData(0, 0, W, H), src = new Uint32Array(img.data.buffer), out = new Uint32Array(W * H), d = img.data;
        if (j.bleed) { const [r, g, b] = j.bleed, v = (r | (g << 8) | (b << 16)) >>> 0; for (let i = 0, k = 3; i < src.length; i++, k += 4) if (d[k] < 6) src[i] = v; }
        for (let y = 0; y < H; y++) {
          const sy = j.bleed ? y : Math.min(Math.max(y, PAD), PAD + h - 1), o = (H - 1 - y) * W;
          if (j.bleed) out.set(src.subarray(sy * W, sy * W + W), o);
          else { out.set(src.subarray(sy * W, sy * W + W), o); out.fill(src[sy * W + PAD], o, o + PAD); out.fill(src[sy * W + PAD + w - 1], o + PAD + w, o + W); }
        }
        gl.bindTexture(gl.TEXTURE_2D, page.gl);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, j.cell.x - PAD, j.cell.y - PAD, W, H, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(out.buffer));
        dirty.add(page);
      } while (this.queue.length && performance.now() - t0 < budgetMs);
      for (const p of dirty) { gl.bindTexture(gl.TEXTURE_2D, p.gl); gl.generateMipmap(gl.TEXTURE_2D); }
    } finally { this.gen.state.restore(); }
    const ms = performance.now() - t0; this.stats.maxMs = Math.max(this.stats.maxMs, ms); this.stats.totalMs += ms;
  }
  uv(c: Cell) { return { texture: c.page.texture, u0: c.x / SIZE, v0: c.y / SIZE, u1: (c.x + c.w) / SIZE, v1: (c.y + c.h) / SIZE, aspect: c.w / c.h }; }
}
