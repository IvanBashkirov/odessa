// Renderer construction options. OWNED BY THE ATMOSPHERE SYSTEM AGENT (the only file in core it may edit).
// Things that can only be chosen at context creation live here; everything else (tone mapping, shadow maps,
// exposure) should be set from the atmosphere system at init via ctx.renderer.
//
// DEPTH STRATEGY: reversed-Z (EXT_clip_control) into a 32-bit FLOAT depth texture owned by the frame pipeline
// (src/systems/post). Relative precision is ~1e-7 at every distance, so 0.3 m … 60 km works with no
// logarithmic depth (which would disable early-Z and cost fill rate). Rules for coplanar surfaces:
// docs/contracts/atmosphere.md. Browsers without clip_control silently fall back to a normal depth buffer.
import type * as THREE from 'three';

export const RENDERER_OPTS: Partial<THREE.WebGLRendererParameters> = {
  antialias: false, // the scene is drawn into an MSAA half-float target; the canvas only receives the final pass
  powerPreference: 'high-performance',
  logarithmicDepthBuffer: false,
  reversedDepthBuffer: true,
  stencil: false,
};
export const CAMERA_NEAR = 0.25;
export const CAMERA_FAR = 60000;
