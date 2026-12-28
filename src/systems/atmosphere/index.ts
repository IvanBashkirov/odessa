// Atmosphere: time of day, sky, sun, ambient, haze, environment map, lamps. See docs/contracts/atmosphere.md.
import * as THREE from 'three';
import type { GameContext, GfxApi, System, TimeApi } from '@/core/api';
import { texLookup } from '@/core/context';
import type { SkyApi, WeatherName, WeatherState } from './api';
import { ATMO_GLSL, atmoData, patchShaderChunks, setAtmo, uAtmo } from './chunks';
import { Clouds } from './clouds';
import { installCost } from './cost';
import type { installTrace } from './trace';
import { Lamps } from './lamps';
import { buildTables, LUT_H, LUT_W, lutEl, lutPhi, SkyView, sunTransmittance } from './scattering';
import { SunCascades } from './shadows';
import { lutTex, makeDome, skyUniforms, uploadLut } from './sky';
import { SKY_FN } from './sky-glsl';
import { equatorialToWorld, moonDirection, smooth, sunDirection } from './solar';
import { makeStars } from './stars';
import { Tunnels } from './tunnels';

patchShaderChunks();

const WEATHER: Record<WeatherName, WeatherState> = {
  clear: { haze: 1, cloud: 0.30, gloom: 0, rain: 0, wind: 1 },
  hazy: { haze: 2.6, cloud: 0.18, gloom: 0, rain: 0, wind: 0.5 },
  overcast: { haze: 1.8, cloud: 0.95, gloom: 0.55, rain: 0, wind: 1.6 },
  storm: { haze: 3.0, cloud: 1.0, gloom: 1, rain: 1, wind: 3 },
};
const SUN_E = 4.7;                       // pre-exposed irradiance of an unattenuated noon sun
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export default function create(): System {
  let ctx: GameContext;
  let cascades: SunCascades, clouds: Clouds, lamps: Lamps, tunnels: Tunnels;
  const view = new SkyView();
  const sun = new THREE.Vector3(), moon = new THREE.Vector3(), lightDir = new THREE.Vector3();
  const axis = new THREE.Vector2(0, 1);
  const sunCol = new THREE.Color();
  const weather: WeatherState = { ...WEATHER.clear };
  let wFrom = { ...weather }, wTo = { ...weather }, wT = 1, wDur = 1;
  let lutSun = 99, exposure = 1, lutExposure = 1;
  let envRT: THREE.WebGLRenderTarget | null = null, pmrem: THREE.PMREMGenerator, envScene: THREE.Scene;
  let envKey = '', envAt = -99, envSun = 99;
  let elevation = 0, lastHours = -1;
  let forceAll = true;
  const T: [number, number, number] = [0, 0, 0];
  let trace: ReturnType<typeof installTrace> | null = null;

  const time: TimeApi = {
    hours: 18 + 40 / 60, speed: 1, night: 0, sunDir: lightDir,
    set(h) { time.hours = ((h % 24) + 24) % 24; forceAll = true; solar(); ctx.bus.emit('time:set', { hours: time.hours }); },
  };
  const gfx = {} as GfxApi;

  /** everything that depends only on the clock */
  function solar() {
    const h = time.hours;
    sunDirection(h, sun); moonDirection(h, moon);
    elevation = Math.asin(sun.y) * 57.29578;
    time.night = 1 - smooth(-7, 0.5, elevation);
    lightDir.copy(elevation > -2.5 ? sun : moon);
    if (elevation <= -2.5 && moon.y < 0.05) lightDir.y = Math.max(lightDir.y, 0.05), lightDir.normalize();
    // haze axis: the sun by day, the city's own glow (it lies to the west-south-west of the sea) at night
    const n = smooth(-4, -13, elevation) || 0, nn = 1 - smooth(-13, -4, elevation);
    void n;
    const am = h < 12 ? 1 : -1; // city glow direction (or its opposite) as an azimuth close to the sun's
    const gx = 0.966 * am, gz = -0.259 * am;
    const l = Math.hypot(sun.x, sun.z) || 1;
    axis.set(mix(sun.x / l, gx, nn), mix(sun.z / l, gz, nn)).normalize();
    equatorialToWorld(h, skyUniforms.uEq.value);
  }

  /** exposure that keeps the picture readable: the eye adapts most of the way, but not all */
  function adapt() {
    sunTransmittance(sun.y, T);
    const direct = lum(T[0], T[1], T[2]) * (0.3 + 0.7 * Math.max(0, sun.y));
    const tw = Math.pow(10, -Math.max(0, -elevation) * 0.42 - 1.55) * (elevation < 6 ? 1 : 0);
    const E = Math.max(direct, 0) + (elevation >= 0 ? 0.030 + 0.10 * Math.max(0, sun.y) : tw);
    exposure = Math.min(260, Math.pow(0.80 / Math.max(E, 1e-6), 0.86));
  }

  function lights() {
    // colour of direct light
    const cloudDim = 1 - 0.93 * smooth(0.55, 0.95, weather.cloud);
    const hazeDim = Math.exp(-0.10 * (weather.haze - 1) / Math.max(0.12, sun.y + 0.1));
    const day = smooth(-0.9, 1.6, elevation) * cloudDim * hazeDim;
    sunCol.setRGB(T[0], T[1] * mix(1, 1.04, sun.y), T[2] * mix(0.98, 1.12, sun.y)).multiplyScalar(SUN_E * exposure * day);
    const gk = smooth(-1, 4, elevation) * (1 - smooth(13, 30, elevation));
    sunCol.g *= 1 - 0.10 * gk; sunCol.b *= 1 - 0.30 * gk; // amber key
    const pk = Math.max(sunCol.r, sunCol.g, sunCol.b); if (pk > 6.4) sunCol.multiplyScalar(6.4 / pk);
    if (elevation <= -2.5) {
      const m = smooth(-4, -9, -Math.abs(elevation)) || 0; void m;
      const k = (1 - smooth(-10, -4, elevation)) * smooth(0.02, 0.22, moon.y) * cloudDim;
      sunCol.setRGB(0.52, 0.66, 0.95).multiplyScalar(0.42 * k);
    }
    cascades.setLight(lightDir, sunCol);
    gfx.uniforms.uSunColor.value.copy(sunCol);
    setAtmo(15, sunCol.r, sunCol.g, sunCol.b, exposure);
    setAtmo(0, sun.x, sun.y, sun.z, time.night);
  }

  /** table finished → dome texture, horizon colours for fog, ambient cube */
  function consumeLut() {
    const src = view.data, out = scratch;
    const e = SUN_E * lutExposure, w = weather;
    const cz = 1 - (1 - 0.35 * w.gloom) * 1, cover = smooth(0.55, 1, w.cloud);
    void cz;
    const blue = 1 - smooth(-1, 4, elevation), night = 1 - smooth(-13, -3.5, elevation);
    const gold = smooth(-3, 3, elevation) * (1 - smooth(14, 32, elevation));
    const up = [0, 0, 0], to = [0, 0, 0], aw = [0, 0, 0]; let wu = 0, ws = 0;
    for (let y = 0; y < LUT_H; y++) {
      const el = lutEl(y), low = Math.exp(-el * 5.5), mid = Math.exp(-el * 2);
      const dEl = Math.PI * (y / (LUT_H - 1)) * (1 / (LUT_H - 1));
      for (let x = 0; x < LUT_W; x++) {
        const o = (y * LUT_W + x) * 3, phi = lutPhi(x);
        // the painted sky is brighter than a photometer says, most of all overhead
        const gain = 2.5 - 0.75 * low - 0.55 * gold * (1 - low);
        let r = src[o] * e * gain, g = src[o + 1] * e * gain, b = src[o + 2] * e * gain;
        // painter's corrections: a late-summer sky is a little creamier low down and cleaner blue above than the model
        const c = 0.5 + 0.5 * Math.cos(phi);
        r *= 1 + 0.10 * gold * mid + (0.16 + 0.22 * (1 - c)) * gold * low; g *= 1 + (0.06 - 0.03 * low) * gold; b *= 1 - (0.16 + 0.14 * (1 - c)) * gold * low; b *= 1 + 0.10 * gold * (1 - low) + 0.05 * gold * low * (1 - c);
        // twilight: ozone blue overhead, rose above the opposite horizon
        const z = blue * (1 - 0.96 * Math.exp(-el * 3.2) * Math.sqrt(c));
        const yl = lum(r, g, b);
        r = mix(r, yl * 0.44, 0.85 * z); g = mix(g, yl * 1.04, 0.85 * z); b = mix(b, yl * 2.2, 0.85 * z);
        const rose = blue * smooth(-9, -2, elevation) * low * (1 - c) * 0.30; r *= 1 + 0.9 * rose; g *= 1 + 0.12 * rose;
        // shoulder on the brightest part so the glow keeps its colour
        const m = Math.max(r, g, b), cap = 1.75; if (m > cap * 0.6) { const k = (cap * 0.6 + (cap * 0.7) * (1 - Math.exp(-(m - cap * 0.6) / (cap * 0.7)))) / m; r *= k; g *= k; b *= k; }
        if (night > 0) {
          // φ = 0 is the city side in the evening, the sea side in the morning
          const city = lastHours < 12 ? 1 - c : c;
          const gl = night * Math.exp(-el * 6) * (0.25 + 0.75 * city * city);
          const v = night * (0.55 + 0.9 * mid);
          r += v * 0.0085 + gl * 0.060; g += v * 0.0135 + gl * 0.040; b += v * 0.0310 + gl * 0.028;
        }
        if (cover > 0) { const l = lum(r, g, b) * mix(1.15, 0.6, w.gloom), k = cover * 0.92; r = mix(r, l * 0.95, k); g = mix(g, l, k); b = mix(b, l * 1.1, k); }
        out[o] = r; out[o + 1] = g; out[o + 2] = b;
        const dPhi = 2 * Math.PI * (Math.max(x, 0.25) / (LUT_W - 1)) * (1 / (LUT_W - 1)), dw = Math.cos(el) * dEl * dPhi * 2;
        const cu = Math.sin(el) * dw, cs = Math.cos(el) * Math.cos(phi) * dw;
        up[0] += r * cu; up[1] += g * cu; up[2] += b * cu; wu += cu;
        const tgt = cs > 0 ? to : aw, a = Math.abs(cs);
        tgt[0] += r * a; tgt[1] += g * a; tgt[2] += b * a; if (cs > 0) ws += a;
      }
    }
    uploadLut(out);
    for (let j = 0; j < 8; j++) {
      const x = (j / 7) * (LUT_W - 1), x0 = Math.min(LUT_W - 2, Math.floor(x)), f = x - x0, o = (LUT_W * 1 + x0) * 3; // row 1: a hair above the horizon
      setAtmo(2 + j, mix(out[o], out[o + 3], f), mix(out[o + 1], out[o + 4], f), mix(out[o + 2], out[o + 5], f), 0);
    }
    const kU = Math.PI / Math.max(wu, 1e-6), kS = (Math.PI / 2) / Math.max(ws, 1e-6);
    // clouds add white light to the fill; the eye adapts to shade → lift
    const lift = 0.92 + 0.14 * gold + 1.35 * cover, floor = night;
    const U = up.map((v, i) => v * kU * lift + floor * [0.185, 0.235, 0.370][i]);
    // shade in the south is turquoise, not violet; and courtyards, trees and walls dilute the pure sky colour
    const ul = lum(U[0], U[1], U[2]);
    const dn = 0.72 + 0.12 * gold; // golden hour: shade is nearly neutral, only a breath cool against the amber key
    U[0] = mix(U[0], ul * mix(0.93, 1.02, gold), dn); U[1] = mix(U[1], ul * 1.01, dn); U[2] = mix(U[2], ul * mix(1.12, 1.03, gold), dn);
    const sunFlat = Math.max(0, sun.y) * (elevation > -1 ? 1 : 0);
    const G = [0.30, 0.265, 0.21].map((a, i) => a * ([sunCol.r, sunCol.g, sunCol.b][i] * sunFlat * 0.62 + U[i] * 0.7));
    // facades facing the sun's side of the sky also receive light bounced from lit walls and paving across the street
    const wb = [0.36, 0.30, 0.22].map((a, i) => a * [sunCol.r, sunCol.g, sunCol.b][i] * Math.sqrt(Math.max(0, 1 - sun.y * sun.y)) * 0.20 * (elevation > -1 ? 1 : 0));
    const To = to.map((v, i) => v * kS * lift * 0.50 + G[i] * 0.5 + floor * [0.150, 0.180, 0.270][i]);
    const Aw = aw.map((v, i) => v * kS * lift * 0.66 + G[i] * 0.5 + wb[i] * 0.75 + floor * [0.150, 0.180, 0.270][i]);
    for (const S of [To, Aw]) { const l = lum(S[0], S[1], S[2]); S[0] = mix(S[0], l * mix(0.95, 0.99, gold), 0.6); S[1] = mix(S[1], l * 1.01, 0.6); S[2] = mix(S[2], l * mix(1.10, 1.06, gold), 0.6); }
    setAtmo(10, U[0], U[1], U[2], 0); setAtmo(11, G[0] + wb[0], G[1] + wb[1], G[2] + wb[2], 0);
    setAtmo(12, To[0], To[1], To[2], 0); setAtmo(13, Aw[0], Aw[1], Aw[2], 0);
    setAtmo(16, lum(U[0], U[1], U[2]), gold, atmoData[16 * 4 + 2], 0);
    gfx.uniforms.uAmbientColor.value.setRGB(U[0], U[1], U[2]);
    skyUniforms.uGround.value.setRGB(G[0], G[1], G[2]).multiplyScalar(0.55);
    // clouds are lit by a sun that sets a little later for them
    const hi: [number, number, number] = [0, 0, 0];
    sunTransmittance(Math.min(1, sun.y + 0.030), hi);
    const cs = SUN_E * lutExposure * 0.20 * mix(1, 0.4, w.gloom), nk = night * 0.016 * smooth(0, 0.2, moon.y);
    skyUniforms.uCloudSun.value.setRGB(Math.min(1.35, hi[0] * cs) + nk, Math.min(1.15, hi[1] * cs * (1.04 - 0.12 * gold)) + nk * 1.2, Math.min(1.1, hi[2] * cs * (1.15 - 0.35 * gold)) + nk * 1.6);
    skyUniforms.uCloudAmb.value.setRGB(U[0] * 0.40 + night * 0.004, U[1] * 0.37, U[2] * (0.34 + 0.12 * night)).multiplyScalar(mix(1, 0.5, w.gloom) * (1 + 0.9 * cover));
  }
  const scratch = new Float32Array(LUT_W * LUT_H * 3);

  function frameUniforms() {
    // ~1.7e-4 /m at sea level: a kilometre is barely veiled, five kilometres glow, the horizon is light
    const morning = smooth(5, 6.5, time.hours) * (1 - smooth(7.5, 10, time.hours));
    const haze = 1.55e-4 * weather.haze * (1 + 0.6 * morning) * mix(1, 0.7, time.night);
    setAtmo(1, haze, 1 / 520, 1.6, 1);
    setAtmo(14, axis.x, axis.y, 1, 1);
    const u = gfx.uniforms;
    u.uSunDir.value.copy(lightDir); u.uNight.value = time.night;
    const gust = 1 + 0.35 * Math.sin(ctx.elapsed * 0.31) + 0.2 * Math.sin(ctx.elapsed * 0.83 + 1);
    u.uWind.value.set(-0.62, 0.36).multiplyScalar(weather.wind * gust);
    skyUniforms.uTime.value = ctx.elapsed;
    skyUniforms.uMoonDir.value.copy(moon);
    const d = Math.min(26, 60 * exposure * 0.5) * smooth(-1.1, -0.2, elevation) * (1 - 0.95 * smooth(0.6, 0.95, weather.cloud));
    skyUniforms.uSunDisc.value.setRGB(T[0] + 0.12, T[1] + 0.03, T[2]).multiplyScalar(d);
    const mk = (1 - smooth(-6, 2, elevation)) * 2.2 + 0.18 * (1 - smooth(2, 9, elevation));
    skyUniforms.uMoonCol.value.setRGB(1, 0.97, 0.9).multiplyScalar(mk * smooth(-0.02, 0.02, moon.y));
  }

  function captureEnv() {
    const r = ctx.renderer, auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    try {
      const next = pmrem.fromScene(envScene, 0, 0.1, 10);
      ctx.scene.environment = next.texture;
      envRT?.dispose(); envRT = next;
    } finally { r.shadowMap.autoUpdate = auto; }
    envAt = ctx.elapsed; envSun = elevation;
  }

  function tick(dt: number) {
    if (wT < 1) {
      wT = Math.min(1, wT + dt / wDur);
      for (const k of Object.keys(weather) as (keyof WeatherState)[]) weather[k] = mix(wFrom[k], wTo[k], wT);
      if (!view.busy) lutSun = 99;
    }
    if (time.speed && !ctx.debug.shot) time.hours = (time.hours + (dt * time.speed) / 60) % 24;
    if (Math.abs(time.hours - lastHours) > 6 / 3600 || forceAll) { lastHours = time.hours; solar(); adapt(); }
    if (forceAll) { view.start(sun.y); view.step(LUT_H); lutSun = sun.y; lutExposure = exposure; lights(); consumeLut(); clouds.renderNow(lightDir, weather.cloud, weather.gloom); }
    else {
      if (!view.busy && Math.abs(sun.y - lutSun) > 0.0012) { view.start(sun.y); lutSun = sun.y; }
      lights();
      if (view.step(4)) { lutExposure = exposure; consumeLut(); }
    }
    clouds.update(dt, lightDir, weather.cloud, weather.gloom, gfx.uniforms.uWind.value, ctx.debug.shot);
    Object.assign(skyUniforms.uCloudA, clouds.uniforms.uCloudA); Object.assign(skyUniforms.uCloudB, clouds.uniforms.uCloudB); skyUniforms.uCloudMix.value = clouds.uniforms.uCloudMix.value;
    frameUniforms();
    const key = weather.gloom.toFixed(1);
    if (forceAll || key !== envKey || (Math.abs(elevation - envSun) > (elevation < 8 ? 0.6 : 2) && ctx.elapsed - envAt > 3)) { envKey = key; captureEnv(); }
    forceAll = false;
  }

  return {
    name: 'atmosphere', order: 0,
    init(c) {
      ctx = c;
      const p = ctx.debug.params;
      if (p.has('t') && Number.isFinite(Number(p.get('t')))) time.hours = ((Number(p.get('t')) % 24) + 24) % 24;
      if (ctx.debug.shot) time.speed = 0;
      const old = ctx.gfx.uniforms;
      const prepped = new WeakSet<THREE.Material>();
      gfx.uniforms = old;
      gfx.tex = (n) => texLookup(ctx, n);
      gfx.prepMaterial = (m) => {
        if (prepped.has(m)) return m; prepped.add(m);
        const a = m as any;
        if (a.isShaderMaterial) {
          const u = a.uniforms;
          if (a.fog) for (const [k, v] of Object.entries(THREE.UniformsLib.fog)) if (!u[k]) u[k] = k === 'uAtmo' ? uAtmo : THREE.UniformsUtils.clone({ v }).v;
          if (!u.uAtmo) u.uAtmo = uAtmo;
          for (const [k, v] of Object.entries(gfx.uniforms)) if (!u[k] && (a.vertexShader + a.fragmentShader).includes(k)) u[k] = v;
        }
        return m;
      };
      gfx.render = null;

      const r = ctx.renderer;
      r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
      r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1;
      r.info.autoReset = false;
      gfx.render = () => { r.info.reset(); r.render(ctx.scene, ctx.camera); };
      ctx.scene.background = null;
      ctx.scene.fog = new THREE.FogExp2(0xffffff, 1e-4); // only switches USE_FOG on; the numbers are unused

      buildTables();
      ctx.provide('time', time); ctx.provide('gfx', gfx);
      cascades = new SunCascades(ctx); tunnels = new Tunnels(ctx);
      installCost(ctx, cascades);
      if (p.has('trace')) import('./trace').then((m) => { trace = m.installTrace(ctx, cascades); }).catch((e) => console.error('[atmosphere] trace', e));
      clouds = new Clouds(r, ctx.settings.quality);
      lamps = new Lamps(ctx); ctx.provide('lights', lamps);
      ctx.scene.add(makeDome());
      const stars = makeStars(skyUniforms as any); ctx.scene.add(stars);
      const px = () => { (stars.material as THREE.ShaderMaterial).uniforms.uPx.value = Math.max(1, r.domElement.height / 1000); };
      px(); ctx.bus.on('resize', px);
      envScene = new THREE.Scene(); envScene.add(makeDome(true));
      pmrem = new THREE.PMREMGenerator(r);

      const sky: SkyApi = {
        weather, sun, moon, get elevation() { return elevation; },
        setWeather(name, seconds = 20) { wFrom = { ...weather }; wTo = { ...WEATHER[name] }; wT = 0; wDur = Math.max(0.01, seconds); if (seconds <= 0) { Object.assign(weather, wTo); wT = 1; forceAll = true; } },
        glsl: `${ATMO_GLSL}\n${SKY_FN}`, uniforms: skyUniforms as any,
      };
      ctx.provide('sky', sky);
      const w = p.get('weather') as WeatherName | null; if (w && WEATHER[w]) sky.setWeather(w, 0);
      ctx.bus.on('settings:changed', (e) => { if (e.key === 'quality' || e.key === 'shadows') { cascades.rebuild(); lamps.rebuildReal(); forceAll = true; } });
      solar(); adapt(); tick(0);
      if (p.has('atmodebug')) import('./testscene').then((m) => m.buildTestScene(ctx)).catch((e) => console.error('[atmosphere] test scene', e));
      void lutTex; void atmoData;
    },
    update(dt) { trace?.begin(); tick(dt); },
    // after everything has moved, including the camera
    lateUpdate() { tunnels.update(); cascades.update(); lamps.update(); },
  };
}
