// Public contract of the `textures` service. Docs: docs/contracts/textures.md
import type * as THREE from 'three';
import type { TexSet } from '@/core/api';

export type SignStyle =
  | 'street_plate' | 'house_number' | 'shop_modern' | 'shop_soviet' | 'shop_script' | 'route_card' | 'stop_name'
  | 'chalk_price' | 'plaque' | 'licence_plate' | 'neon' | 'poster' | 'shop_painted' | 'cardboard_sign' | 'label';

export interface SignTex {
  /** Shared atlas page. Many signs share one page: use `signMaterial(sign)` and merge the quads. */
  texture: THREE.Texture;
  /** (u0,v0) = bottom-left corner, (u1,v1) = top-right corner. */
  u0: number; v0: number; u1: number; v1: number;
  /** width / height */
  aspect: number;
}
export interface DecalTex extends SignTex {
  /** Real-world size in metres (width across, height along the direction of travel / up). */
  width: number; height: number;
}
export interface TextOptions {
  /** Colour scheme / border variant. Default: stable hash of the text. */
  variant?: number;
}
export interface PainterlyOptions {
  /** World-space macro tint strength, 0..1 (default 1). */
  macro?: number;
  /** Tint (material.color × vertex/instance colour) only where the map's alpha is 1. For sets marked "mask" in the catalogue. */
  tintMask?: boolean;
  /** Break visible repetition by blending two offset samples of the map (costs one extra texture read). For large ground areas. */
  detile?: boolean;
}

export interface TexturesApi {
  /** Tileable PBR set. Shared; do not dispose. undefined for unknown names. */
  get(name: string): TexSet | undefined;
  names(): string[];
  /** World text. Returns at once; the pixels arrive a few frames later. '\n' starts the second line. */
  text(str: string, style: SignStyle, opts?: TextOptions): SignTex;
  decal(name: string): DecalTex;
  decalNames(): string[];
  /** One shared, prepped material per atlas page (cut-out, vertexColors on). Lit pages glow at night. */
  signMaterial(tex: SignTex): THREE.MeshStandardMaterial;
  /** Convenience: a w×h quad (m), centred on its origin, facing +Z, with the right UVs and white vertex colours. */
  signGeometry(tex: SignTex, height: number, width?: number): THREE.BufferGeometry;
  /** Wires a tex set into a new material: map + normal + roughness (+AO strength 0). */
  material(name: string, params?: THREE.MeshStandardMaterialParameters, opts?: PainterlyOptions): THREE.MeshStandardMaterial;
  /** World-space macro variation, tint mask, detiling. Call BEFORE ctx.gfx.prepMaterial(). */
  painterly<T extends THREE.Material>(mat: T, opts?: PainterlyOptions): T;
  /** Average colour of a set's map (linear working space): use it for far-LOD vertex colours. */
  mean(name: string): THREE.Color;
  /** Resolves once everything requested so far is on the GPU. */
  settled(): Promise<void>;
}
