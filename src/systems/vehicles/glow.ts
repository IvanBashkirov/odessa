// Headlight beams and brake glow on the road: one instanced decal quad per lamp set, one draw call for the whole street.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { LiveVehicle } from './vehicle';

const MAX = 192, W = 128, H = 256, BEAM = 17;
/** two soft lobes that start at the bumper, reach out and fade; the right one a little longer (dipped beam) */
function texture() {
  const d = new Uint8Array(W * H * 2); const S = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W * 2 - 1, v = (j + 0.5) / H; let a = 0; for (const [c, len] of [[-0.17, 0.82], [0.17, 1]]) { const x = u - c * (1 + v * 0.7), w = 0.09 + v * 0.36, r = v / len; a += Math.exp(-(x * x) / (w * w)) * S(0, 0.1, v) * (0.35 + 0.65 * Math.exp(-(((v - 0.27) / 0.2) ** 2))) * (1 - S(0.35, 1, r)); }
    const edge = (1 - S(0.8, 1, Math.abs(u))) * (1 - S(0.9, 1, v)); const o = (j * W + i) * 2; d[o] = Math.round(255 * Math.min(1, a * edge));
    const y = v * 2 - 0.12; d[o + 1] = Math.round(255 * Math.exp(-((u / 0.45) ** 2) - (y / 0.42) ** 2) * (1 - S(0.8, 1, Math.abs(u))) * S(0, 0.06, v)); // pool behind the car
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _v = new THREE.Vector3();
export class RoadGlow {
  private mesh: THREE.InstancedMesh; private kind: THREE.InstancedBufferAttribute;
  constructor(private ctx: GameContext, group: THREE.Object3D) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5); // unit quad running forward (-Z) from the origin; v = 0 at the car
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); this.kind.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aKind', this.kind);
    const m = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, premultipliedAlpha: true, toneMapped: false, /* road colour × light: the asphalt keeps its grain */ depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); const map = texture();
    m.onBeforeCompile = (s) => { s.uniforms.uBeam = { value: map }; s.vertexShader = 'attribute float aKind; varying float vK; varying vec2 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aKind; vB = uv;'); s.fragmentShader = 'uniform sampler2D uBeam; varying float vK; varying vec2 vB;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 t = texture2D(uBeam, vB).rg; diffuseColor.a = vK > .5 ? t.g : t.r; }'); };
    m.customProgramCacheKey = () => 'vehicles-glow'; this.mesh = new THREE.InstancedMesh(g, m, MAX); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 1; this.mesh.name = 'vehicles-glow'; group.add(this.mesh);
  }
  update(set: Iterable<LiveVehicle>) {
    const night = this.ctx.time.night, M = this.mesh; let n = 0; const C = M.instanceColor!.array as Float32Array, k = Math.min(1, Math.max(0, (night - 0.15) / 0.5));
    if (k > 0) for (const v of set) {
      if (v.dist > 190 || !v.draw || n > MAX - 2) continue; const L = v.info.length, w = v.info.width, fade = k * Math.min(1, (190 - v.dist) / 50); const cls = v.info.cls; if (cls === 'bicycle' || cls === 'kickscooter') continue;
      if (v.lights.head) { _o.makeScale(w * 3.6, 1, BEAM).setPosition(0, 0.05, -L / 2 + 0.1); _m.multiplyMatrices(v.chassis, _o); M.setMatrixAt(n, _m); this.kind.array[n] = 0; const cool = v.look.seed % 5 < 2, a = 7.5 * fade; C[n * 3] = (cool ? 0.86 : 1) * a; C[n * 3 + 1] = (cool ? 0.93 : 0.86) * a; C[n * 3 + 2] = (cool ? 1 : 0.6) * a; n++; }
      if (v.lights.brake && v.dist < 120) { _o.makeRotationY(Math.PI).scale(_v.set(w * 1.9, 1, 3.4)).setPosition(0, 0.05, L / 2 - 0.35); _m.multiplyMatrices(v.chassis, _o); M.setMatrixAt(n, _m); this.kind.array[n] = 1; C[n * 3] = 7 * fade; C[n * 3 + 1] = 0.15 * fade; C[n * 3 + 2] = 0.03 * fade; n++; }
    }
    M.visible = n > 0; M.count = n; if (n) { M.instanceMatrix.needsUpdate = true; M.instanceColor!.needsUpdate = true; this.kind.needsUpdate = true; }
  }
}
