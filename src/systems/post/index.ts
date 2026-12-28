// Frame pipeline: MSAA half-float scene → half-res normals/depth → GTAO + deferred lamps → bloom, shafts → grade → FXAA.
import * as THREE from 'three';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type { GameContext, System } from '@/core/api';
import type { PostApi, SkyApi } from '../atmosphere/api';
import { uAtmo } from '../atmosphere/chunks';
import { gbufUniforms, type Lamps } from '../atmosphere/lamps';
import { skyUniforms } from '../atmosphere/sky';
import * as S from './shaders';

const HF = THREE.HalfFloatType;
/** horizon searches per pixel (half resolution, then a 4×4 blur) */
const AO_TAPS: Record<string, { SLICES: number; STEPS: number }> = { low: { SLICES: 1, STEPS: 4 }, medium: { SLICES: 1, STEPS: 4 }, high: { SLICES: 1, STEPS: 6 }, ultra: { SLICES: 3, STEPS: 6 } };

export default function create(): System {
  let ctx: GameContext, r: THREE.WebGLRenderer;
  let w = 0, h = 0, samples = -1, reversed = false;
  let shaftRT0: THREE.WebGLRenderTarget;
  let sceneRT: THREE.WebGLRenderTarget | null = null, gRT: THREE.WebGLRenderTarget, aoRT: THREE.WebGLRenderTarget, aoRT2: THREE.WebGLRenderTarget, lampRT: THREE.WebGLRenderTarget, shaftRT: THREE.WebGLRenderTarget, ldrRT: THREE.WebGLRenderTarget, dofRT: THREE.WebGLRenderTarget | null = null;
  let down: THREE.WebGLRenderTarget[] = [], up: THREE.WebGLRenderTarget[] = [];
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; quadScene.add(quad);
  const uP2 = { value: new THREE.Vector2() }, uDepth = { value: null as THREE.Texture | null }, uSrc = { value: null as THREE.Texture | null };
  const mk = (fragmentShader: string, uniforms: any, defines: any = {}) => new THREE.ShaderMaterial({ vertexShader: S.VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  let mG: THREE.ShaderMaterial, mAo: THREE.ShaderMaterial, mBlur: THREE.ShaderMaterial, mSh: THREE.ShaderMaterial, mDown: THREE.ShaderMaterial, mUp: THREE.ShaderMaterial, mDof: THREE.ShaderMaterial, mComp: THREE.ShaderMaterial, mFx: THREE.ShaderMaterial;
  const sunN = new THREE.Vector3(), black = new THREE.Color(0, 0, 0), prevClear = new THREE.Color();
  const api: PostApi = { dof: { enabled: false, focus: 10, aperture: 0.5 }, exposureBias: 0, vignette: 0.26, saturation: 1, warmth: 0, bloom: 0.55, grain: 0.006, warm: (o) => warm(o) };

  /** measurement switches: ?trace=1 → ctx.debug.postSkip.add('ao' | 'lamps' | 'shafts' | 'bloom' | 'fxaa'); postSamples overrides MSAA */
  const skip = new Set<string>(); let forceSamples = -1; const vSize = new THREE.Vector2();
  const draw = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) => { quad.material = m; r.setRenderTarget(t); r.render(quadScene, quadCam); };
  const rt = (W: number, H: number, o: THREE.RenderTargetOptions = {}) => {
    const t = new THREE.WebGLRenderTarget(Math.max(1, W | 0), Math.max(1, H | 0), { depthBuffer: false, type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    t.texture.generateMipmaps = false; return t;
  };
  function freeAll() {
    if (!sceneRT) return;
    sceneRT.depthTexture?.dispose();
    for (const t of [sceneRT, gRT, aoRT, aoRT2, lampRT, shaftRT, shaftRT0, ldrRT, dofRT, ...down, ...up]) t?.dispose();
    sceneRT = null; dofRT = null; down = []; up = [];
  }
  function allocate() {
    freeAll();
    const q = ctx.settings.quality;
    samples = forceSamples >= 0 ? forceSamples : q === 'low' ? 0 : q === 'medium' ? 2 : 4;
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    sceneRT = rt(w, h, { depthBuffer: true, samples, depthTexture: depth });
    uDepth.value = depth;
    const W = Math.ceil(w / 2), H = Math.ceil(h / 2), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
    gRT = rt(W, H, { type: THREE.FloatType, ...near });
    aoRT = rt(W, H, { type: THREE.UnsignedByteType, format: THREE.RedFormat, ...near }); aoRT2 = rt(W, H, { type: THREE.UnsignedByteType, format: THREE.RedFormat, ...near });
    lampRT = rt(W, H, near); shaftRT = rt(W / 2, H / 2, { format: THREE.RedFormat }); shaftRT0 = rt(W / 2, H / 2, { format: THREE.RedFormat });
    ldrRT = rt(w, h, { type: THREE.UnsignedByteType });
    let bw = W, bh = H; for (let i = 0; i < (q === 'ultra' ? 6 : q === 'high' ? 5 : 4) && bh > 8; i++) { down.push(rt(bw, bh)); if (i) up.push(rt(down[i - 1].width, down[i - 1].height)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
    gbufUniforms.uGBuf.value = gRT.texture;
    (mAo.uniforms.uRes.value as THREE.Vector2).set(W, H); (mAo.uniforms.uFull.value as THREE.Vector2).set(w, h);
    mFx.uniforms.resolution.value.set(1 / w, 1 / h);
  }

  // First use of a shader blocks for 50–200 ms. compile() queues it on the driver's threads instead, so call it before the
  // object is shown. Programs depend on the target, the lights and the fog, hence sceneRT and ctx.scene.
  const depthMats = new Map<string, THREE.Material>();
  const depthFor = (m: any) => {   // the variant WebGLShadowMap would build
    const side = m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide), cut = m.alphaTest > 0 && !!(m.map || m.alphaMap);
    const key = side + (cut ? m.uuid : ''); let d = depthMats.get(key) as any;
    if (!d) { d = new THREE.MeshDepthMaterial(); d.side = side; if (cut) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; } depthMats.set(key, d); }
    return d as THREE.Material;
  };
  async function warm(o: THREE.Object3D) {
    if (!sceneRT) return;
    const prev = r.getRenderTarget(), swap: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    const done: Promise<unknown>[] = [];
    try {
      r.setRenderTarget(sceneRT); done.push(r.compileAsync(o, ctx.camera, ctx.scene));
      o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.castShadow && m.material) swap.push([m, m.material]); });
      for (const [m, mat] of swap) m.material = m.customDepthMaterial ?? depthFor(Array.isArray(mat) ? mat[0] : mat);
      if (swap.length) done.push(r.compileAsync(o, ctx.camera, ctx.scene));
    } catch (e) { console.warn('[post] warm', e); } finally { for (const [m, mat] of swap) m.material = mat; r.setRenderTarget(prev); }
    await Promise.all(done).catch(() => {});
  }
  let warmed = false;
  /** once, when the world has first settled: the title screen is still up */
  function warmUp() {
    warmed = true;
    const t = performance.now(), n = r.info.programs?.length ?? 0;
    void warm(ctx.scene);
    if (ctx.debug.params.has('trace')) (ctx.debug as any).warm = { blockedMs: performance.now() - t, before: n, after: r.info.programs?.length };
  }

  function render() {
    r.info.reset();
    const size = r.getDrawingBufferSize(vSize);
    const cam = ctx.camera, on = ctx.settings.post;
    if (size.x !== w || size.y !== h || !sceneRT) { w = size.x; h = size.y; allocate(); }
    r.getClearColor(prevClear); const pa = r.getClearAlpha(); r.setClearColor(black, 1);
    if (!warmed && ctx.busy.count === 0 && ctx.frame > 30) warmUp();
    r.setRenderTarget(sceneRT);
    r.render(ctx.scene, cam);

    const P = cam.projectionMatrix.elements;
    gbufUniforms.uProj.value.set(P[0], P[5], P[8], P[9]); gbufUniforms.uCamWorld.value.copy(cam.matrixWorld); uP2.value.set(P[10], P[14]);
    const lamps = ctx.use<Lamps>('lights'), sky = ctx.use<SkyApi>('sky');
    const lampsOn = !!lamps?.active;
    sunN.copy(sky ? sky.sun : ctx.time.sunDir);
    const facing = -(sunN.x * cam.matrixWorld.elements[8] + sunN.y * cam.matrixWorld.elements[9] + sunN.z * cam.matrixWorld.elements[10]);
    const shaftK = on && facing > 0.05 && sunN.y > -0.03 ? 1 : 0;
    let sx = 0.5, sy = 0.5, shaftFade = 0;
    if (shaftK) {
      sunN.multiplyScalar(1000).add(cam.position).project(cam); sx = sunN.x * 0.5 + 0.5; sy = sunN.y * 0.5 + 0.5;
      const off = Math.max(Math.abs(sunN.x), Math.abs(sunN.y));
      shaftFade = Math.max(0, 1 - Math.max(0, off - 1) / 0.8);
    }
    const auto = r.autoClear; r.autoClear = false;
    if (on || lampsOn) draw(mG, gRT);
    // the sea is y = 0 plus waves; quay decks start at 2.2 m
    mAo.uniforms.uWaterTop.value = 0.8 + 1.1 * (ctx.use<{ state: number }>('sea')?.state ?? 0.3);
    if (on && !skip.has('ao')) { draw(mAo, aoRT); mBlur.uniforms.uAo.value = aoRT.texture; draw(mBlur, aoRT2); }
    if (lampsOn && !skip.has('lamps')) { r.setRenderTarget(lampRT); r.setClearColor(black, 0); r.clear(true, false, false); r.render(lamps!.volumes, cam); }
    if (shaftFade > 0 && !skip.has('shafts')) { mSh.uniforms.uSunUv.value.set(sx, sy); mSh.uniforms.uAspect.value = w / h; mSh.uniforms.uSrc.value = gRT.texture; mSh.uniforms.uPass.value = 0; draw(mSh, shaftRT0); mSh.uniforms.uSrc.value = shaftRT0.texture; mSh.uniforms.uPass.value = 1; draw(mSh, shaftRT); }

    let src = sceneRT!.texture;
    if (api.dof.enabled) {
      dofRT ??= rt(w, h);
      mDof.uniforms.uSrc.value = src; mDof.uniforms.uRes.value.set(w, h); mDof.uniforms.uDof.value.set(Math.max(0.3, api.dof.focus), api.dof.aperture, h * 0.022 * (0.4 + api.dof.aperture));
      draw(mDof, dofRT); src = dofRT.texture;
    }
    if (on && !skip.has('bloom')) {
      for (let i = 0; i < down.length; i++) {
        const s = i ? down[i - 1] : null;
        mDown.uniforms.uSrc.value = s ? s.texture : src; mDown.uniforms.uTexel.value.set(1 / (s ? s.width : w), 1 / (s ? s.height : h)); mDown.uniforms.uFirst.value = i ? 0 : 1;
        draw(mDown, down[i]);
      }
      let cur = down[down.length - 1];
      for (let i = down.length - 2; i >= 0; i--) {
        mUp.uniforms.uSrc.value = cur.texture; mUp.uniforms.uAdd.value = down[i].texture; mUp.uniforms.uTexel.value.set(1 / cur.width, 1 / cur.height); mUp.uniforms.uSpread.value = 0.85;
        draw(mUp, up[i]); cur = up[i];
      }
      mComp.uniforms.uBloom.value = cur.texture;
    }
    const u = mComp.uniforms;
    u.uSrc.value = src; u.uAo.value = aoRT2.texture; u.uLamp.value = lampRT.texture; u.uShafts.value = shaftRT.texture;
    u.uOn.value.set(on && !skip.has('ao') ? 1 : 0, lampsOn ? 1 : 0, on ? 1 : 0, shaftFade > 0 ? 1 : 0);
    u.uLook.value.set(Math.pow(2, api.exposureBias), api.vignette, api.warmth + 0.28 * uAtmo.value[65], api.saturation);
    u.uLook2.value.set(api.bloom / 6, api.grain, 0, 0); u.uFrame.value = ctx.debug.shot ? 0 : ctx.frame % 64;
    const lc = ctx.gfx.uniforms.uSunColor.value, haze = Math.min(2, uAtmo.value[4] / 1.55e-4);
    u.uShaftCol.value.set(lc.r, lc.g * 0.92, lc.b * 0.8).multiplyScalar(ctx.time.night < 0.9 && sky && sky.elevation > -2 ? 0.10 * shaftFade * haze * (1 - Math.min(0.8, Math.max(0, sky.elevation - 12) / 45)) : 0);
    // four samples per pixel already smooth the edges; FXAA on top only blurred signs
    if (samples >= 4 || skip.has('fxaa')) { draw(mComp, null); r.autoClear = auto; r.setClearColor(prevClear, pa); return; }
    draw(mComp, ldrRT);
    mFx.uniforms.tDiffuse.value = ldrRT.texture; draw(mFx, null);
    r.autoClear = auto; r.setClearColor(prevClear, pa);
  }

  return {
    name: 'post', order: 5,
    init(c) {
      ctx = c; r = ctx.renderer;
      if (!ctx.has('gfx')) { console.warn('[post] needs the atmosphere system; idle'); return; }
      reversed = r.capabilities.reversedDepthBuffer;
      const D = reversed ? { REVERSED: 1 } : {}, q = ctx.settings.quality, g = gbufUniforms;
      mG = mk(S.GBUF, { uDepth, uProj: g.uProj, uP2 }, D);
      mAo = mk(S.AO, { ...g, uRes: { value: new THREE.Vector2() }, uFull: { value: new THREE.Vector2() }, uRadius: { value: 1.7 }, uWaterTop: { value: 0.9 } }, AO_TAPS[q]);
      mBlur = mk(S.AO_BLUR, { uAo: { value: null }, ...g });
      mSh = mk(S.SHAFTS, { uSrc: { value: null }, uPass: { value: 0 }, uSunUv: { value: new THREE.Vector2() }, uAspect: { value: 1 } });
      mDown = mk(S.BLOOM_DOWN, { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
      mUp = mk(S.BLOOM_UP, { uSrc: { value: null }, uAdd: { value: null }, uTexel: { value: new THREE.Vector2() }, uSpread: { value: 1 } });
      mDof = mk(S.DOF, { uSrc: { value: null }, uDepth, uP2, uRes: { value: new THREE.Vector2() }, uDof: { value: new THREE.Vector3() } }, D);
      mComp = mk(S.COMPOSITE, { uAtmo, ...g, uSrc, uDepth, uP2, uAo: { value: null }, uLamp: { value: null }, uBloom: { value: null }, uShafts: { value: null }, uOn: { value: new THREE.Vector4() }, uLook: { value: new THREE.Vector4() }, uLook2: { value: new THREE.Vector4() }, uShaftCol: { value: new THREE.Vector3() }, uFrame: { value: 0 } }, D);
      mFx = new THREE.ShaderMaterial({ ...FXAAShader, uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
      ctx.bus.on('settings:changed', (e) => { if (e.key === 'quality') { w = 0; mAo.defines = { ...AO_TAPS[ctx.settings.quality] }; mAo.needsUpdate = true; } });
      ctx.gfx.render = render;
      ctx.provide('post', api);
      if (ctx.debug.params.has('trace')) Object.assign(ctx.debug, { postSkip: skip, postSamples: (n: number) => { forceSamples = n; w = 0; },
        /** draws the lamp pass n times and waits for the GPU: ms per pass, with what is in it */
        lampCost: (n = 40) => {
          const L = ctx.use<Lamps>('lights'); if (!L || !lampRT) return null;
          const px = new Uint16Array(4), auto = r.autoClear, sync = () => r.readRenderTargetPixels(lampRT, 0, 0, 1, 1, px); r.autoClear = false;
          const run = (k: number) => { sync(); const t = performance.now(); for (let i = 0; i < k; i++) { r.setRenderTarget(lampRT); r.render(L.volumes, ctx.camera); } sync(); return performance.now() - t; };
          run(4); const ms = (run(n + 1) - run(1)) / n; r.setRenderTarget(null); r.autoClear = auto; return { ms: +ms.toFixed(3), ...L.inPass(ctx.camera as THREE.PerspectiveCamera) };
        } });
      void skyUniforms;
    },
  };
}
