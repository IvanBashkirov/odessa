// GPU texture generator. Raw WebGL2 inside three's context: programs compile in parallel (KHR_parallel_shader_compile),
// then each set costs one frame-slice of two fullscreen passes. All GL state touched is saved and restored exactly,
// so three's own state cache stays valid (renderer.resetState() would break reversed depth).
import * as THREE from 'three';
import type { TexSet } from '@/core/api';
import { hashStr } from '@/shared/rng';
import { PASS_A, PASS_B, VERT } from './glsl';
import type { MatDef } from './materials/types';

/** Shared GL texture whose handle can be swapped; clones (offset/repeat variants) keep following it. */
interface Holder { gl: WebGLTexture | null }
class LiveTexture extends THREE.ExternalTexture {
  constructor(readonly holder: Holder, size: number, colorSpace: string) {
    super(null);
    Object.defineProperty(this, 'sourceTexture', { get: () => holder.gl, set: () => {}, configurable: true });
    this.wrapS = this.wrapT = THREE.RepeatWrapping;
    this.minFilter = THREE.LinearMipmapLinearFilter; this.magFilter = THREE.LinearFilter;
    this.colorSpace = colorSpace; this.flipY = false;
    this.image = { width: size, height: size } as any;
  }
  override clone(): this { return new LiveTexture(this.holder, (this.image as any).width, this.colorSpace).copy(this as any) as this; }
}
export function liveTexture(holder: Holder, size: number, colorSpace: string): THREE.Texture { return new LiveTexture(holder, size, colorSpace); }

interface Job {
  def: MatDef; size: number; set: TexSet; holders: Holder[]; prog: WebGLProgram; vs: WebGLShader; fs: WebGLShader;
  done: Promise<void>; resolve: () => void;
}

export class GlState {
  private saved: any[] = [];
  constructor(private gl: WebGL2RenderingContext, private three: any) {}
  save() {
    const gl = this.gl, g = (p: number) => gl.getParameter(p);
    const active = g(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0); const t0 = g(gl.TEXTURE_BINDING_2D);
    gl.activeTexture(gl.TEXTURE1); const t1 = g(gl.TEXTURE_BINDING_2D);
    this.saved = [g(gl.CURRENT_PROGRAM), g(gl.VERTEX_ARRAY_BINDING), g(gl.DRAW_FRAMEBUFFER_BINDING), g(gl.READ_FRAMEBUFFER_BINDING), g(gl.VIEWPORT), active, t0, t1,
      [gl.BLEND, gl.CULL_FACE, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE].map((c) => [c, gl.isEnabled(c)]), g(gl.PIXEL_UNPACK_BUFFER_BINDING)];
    for (const [c, on] of this.saved[8]) if (on) gl.disable(c);
    // Colour mask and pixel store go through three's cached setters: reading them back is a synchronous GPU round trip (up to 40 ms).
    this.three.buffers.color.setMask(true);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    for (const [k, v] of [[gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_PIXELS, 0], [gl.UNPACK_SKIP_ROWS, 0]]) this.three.pixelStorei(k, v);
  }
  restore() {
    const gl = this.gl, s = this.saved;
    gl.useProgram(s[0]); gl.bindVertexArray(s[1]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s[2]); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s[3]);
    gl.viewport(s[4][0], s[4][1], s[4][2], s[4][3]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s[6]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s[7]); gl.activeTexture(s[5]);
    for (const [c, on] of s[8]) if (on) gl.enable(c);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, s[9]);
  }
}

export class Generator {
  private gl: WebGL2RenderingContext;
  private par: any; private aniso: any; private maxAniso = 1;
  private jobs: Job[] = [];
  private brush: WebGLProgram | null = null; private brushU: Record<string, WebGLUniformLocation | null> = {};
  private vao: WebGLVertexArrayObject; private fbA: WebGLFramebuffer; private fbB: WebGLFramebuffer; private fbR: WebGLFramebuffer;
  private scratch = new Map<number, WebGLTexture[]>();
  private placeholders = new Map<string, WebGLTexture>();
  readonly state: GlState;
  readonly stats = { sets: 0, maxMs: 0, totalMs: 0, requestMaxMs: 0, requestTotalMs: 0 };
  readonly means: Record<string, [number, number, number]> = {};

  constructor(private renderer: THREE.WebGLRenderer, private debug = false, private scale = 1) {
    const gl = (this.gl = renderer.getContext() as WebGL2RenderingContext);
    this.state = new GlState(gl, renderer.state);
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (this.aniso) this.maxAniso = Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
    this.vao = gl.createVertexArray()!; this.fbA = gl.createFramebuffer()!; this.fbB = gl.createFramebuffer()!; this.fbR = gl.createFramebuffer()!;
    this.brush = this.link(PASS_B).prog;
  }

  private link(frag: string) {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER)!; gl.shaderSource(vs, VERT); gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!; gl.shaderSource(fs, frag); gl.compileShader(fs);
    const prog = gl.createProgram()!; gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    return { prog, vs, fs };
  }
  private isReady(p: WebGLProgram) { return !this.par || this.gl.getProgramParameter(p, this.par.COMPLETION_STATUS_KHR) === true; }

  storage(internal: number, size: number, mips: boolean, h = size): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(size, h))) + 1 : 1, internal, size, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
    return t;
  }
  private placeholder(key: string, rgba: number[], srgb: boolean): WebGLTexture {
    let t = this.placeholders.get(key);
    if (!t) {
      const gl = this.gl;
      t = this.storage(srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, 1, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      this.placeholders.set(key, t);
    }
    return t;
  }

  request(def: MatDef, meanSrgb: [number, number, number]): { set: TexSet; done: Promise<void> } {
    const t = performance.now(), gl = this.gl, size = (def.size ?? 512) * this.scale;
    this.state.save();
    const m = meanSrgb;
    const holders: Holder[] = [
      { gl: this.placeholder('c' + m.join(), [m[0], m[1], m[2], 255], true) },
      { gl: this.placeholder('n', [128, 128, 255, 255], false) },
      { gl: this.placeholder('r', [255, 217, 0, 255], false) },
    ];
    this.state.restore();
    const names = ['map', 'normal', 'rough'];
    const tex = holders.map((h, i) => { const x = liveTexture(h, size, i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace); x.name = `${def.name}.${names[i]}`; return x; });
    const set: TexSet = { map: tex[0], normalMap: tex[1], roughnessMap: tex[2], repeatMeters: def.repeat };
    const p = this.link(PASS_A(hashStr(def.name) % 9973, def.repeat, def.body));
    let resolve!: () => void; const done = new Promise<void>((r) => (resolve = r));
    this.jobs.push({ def, size, set, holders, ...p, done, resolve });
    const ms = performance.now() - t; this.stats.requestMaxMs = Math.max(this.stats.requestMaxMs, ms); this.stats.requestTotalMs += ms;
    return { set, done };
  }

  get pending() { return this.jobs.length; }

  /** Call once per frame. Renders at most `max` finished programs. */
  step(max = 1) {
    if (!this.jobs.length || !this.brush || !this.isReady(this.brush)) return;
    let n = 0;
    for (let i = 0; i < this.jobs.length && n < max; i++) {
      const j = this.jobs[i];
      if (!this.isReady(j.prog)) continue;
      this.jobs.splice(i--, 1); n++;
      const t = performance.now();
      try { this.render(j); } catch (e) { console.error(`[textures] "${j.def.name}" failed`, e); }
      const ms = performance.now() - t; this.stats.sets++; this.stats.totalMs += ms; this.stats.maxMs = Math.max(this.stats.maxMs, ms);
      j.resolve();
    }
  }

  private render(j: Job) {
    const gl = this.gl, { size, def } = j;
    // LINK_STATUS is a synchronous round trip to a busy GPU process (tens of ms): only when debugging
    if (this.debug && !gl.getProgramParameter(j.prog, gl.LINK_STATUS)) { console.error(`[textures] ${def.name}: ${gl.getShaderInfoLog(j.fs) || gl.getProgramInfoLog(j.prog)}`); return; }
    if (this.debug && !gl.getProgramParameter(this.brush!, gl.LINK_STATUS)) { console.error(`[textures] brush: ${gl.getProgramInfoLog(this.brush!)}`); this.brush = null; return; }
    this.state.save();
    try {
      gl.activeTexture(gl.TEXTURE0);
      let sc = this.scratch.get(size);
      if (!sc) this.scratch.set(size, (sc = [this.storage(gl.RGBA16F, size, false), this.storage(gl.RGBA16F, size, false), this.storage(gl.RGBA8, size, false)]));
      const out = [this.storage(gl.SRGB8_ALPHA8, size, true), this.storage(gl.RGBA8, size, true)], orm = this.storage(gl.RGBA8, size / 2, true); // roughness is low frequency: half size saves a quarter of the memory
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindVertexArray(this.vao); gl.viewport(0, 0, size, size);
      const attach = (fb: WebGLFramebuffer, ts: WebGLTexture[]) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
        gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      };
      attach(this.fbA, sc.slice(0, 2)); gl.useProgram(j.prog); gl.drawArrays(gl.TRIANGLES, 0, 3);
      attach(this.fbB, [...out, sc[2]]); gl.useProgram(this.brush);
      const u = (n: string) => (n in this.brushU ? this.brushU[n] : (this.brushU[n] = gl.getUniformLocation(this.brush!, n)));
      gl.uniform1i(u('tA'), 0); gl.uniform1i(u('tS'), 1);
      gl.uniform1i(u('uSeed'), hashStr(def.name) % 997); gl.uniform1f(u('uRepeat'), def.repeat);
      gl.uniform1f(u('uRadius'), def.radius ?? 3); gl.uniform1f(u('uCav'), def.cav ?? 0.004); gl.uniform1f(u('uDab'), def.dab ?? 1);
      gl.uniform1f(u('uNormal'), def.normal ?? 1); gl.uniform1f(u('uKeep'), def.keep ?? 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sc[1]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sc[0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbB); gl.readBuffer(gl.COLOR_ATTACHMENT2);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbR); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, orm, 0);
      gl.blitFramebuffer(0, 0, size, size, 0, 0, size / 2, size / 2, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      out.push(orm);
      for (const t of out) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
      out.forEach((t, i) => { j.holders[i].gl = t; });
    } finally { this.state.restore(); }
    gl.deleteProgram(j.prog); gl.deleteShader(j.vs); gl.deleteShader(j.fs);
  }

  /** Debug only (stalls): average linear colour from the 1×1 mip. */
  readMean(tex: THREE.Texture, size: number): number[] {
    const gl = this.gl; this.state.save();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbR);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, (tex as any).sourceTexture, Math.log2(size));
    const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); this.state.restore(); return [...px];
  }
}
