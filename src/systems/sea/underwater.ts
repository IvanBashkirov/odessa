// Under the surface: closely nested tinted shells around the camera stand in for absorption (anything further away sits behind more of them).
import * as THREE from 'three';

const N = 28, STEP = 1.5, A = 0.115;
export class Underwater {
  readonly group = new THREE.Group(); private mats: THREE.MeshBasicMaterial[] = [];
  constructor() {
    const g = new THREE.SphereGeometry(1, 32, 20), mat = (opacity: number) => { const m = new THREE.MeshBasicMaterial({ color: 0x1f6f78, side: THREE.BackSide, transparent: true, opacity, depthWrite: false, fog: false }); this.mats.push(m); return m; };
    const far = new THREE.Mesh(g, mat(0.97)); far.scale.setScalar(N * STEP + 1.5); far.renderOrder = 50; far.frustumCulled = false;
    const im = new THREE.InstancedMesh(g, mat(A), N), m = new THREE.Matrix4(); for (let i = 0; i < N; i++) im.setMatrixAt(i, m.makeScale((N - i) * STEP, (N - i) * STEP, (N - i) * STEP));
    im.renderOrder = 51; im.frustumCulled = false; this.group.name = 'underwater'; this.group.add(far, im); this.group.visible = false;
  }
  update(cam: THREE.Camera, depth: number, sun: THREE.Color, amb: THREE.Color, sunY: number) {
    this.group.visible = depth > 0; if (depth <= 0) return;
    this.group.position.copy(cam.position);
    const fade = Math.exp(-depth * 0.16), r = (sun.r * Math.max(0, sunY) + amb.r) / Math.PI, g = (sun.g * Math.max(0, sunY) + amb.g) / Math.PI, b = (sun.b * Math.max(0, sunY) + amb.b) / Math.PI;
    for (const m of this.mats) m.color.setRGB(0.045 * r * fade * 2, 0.33 * g * fade * 1.5, 0.36 * b * fade * 1.5, THREE.LinearSRGBColorSpace);
  }
}
