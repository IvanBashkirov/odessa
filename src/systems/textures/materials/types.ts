export interface MatDef {
  name: string; desc: string;
  /** metres per repeat */
  repeat: number;
  size?: 512 | 1024;
  /** white-based: multiply with a paint colour */
  tint?: boolean;
  /** alpha channel meaning: 'tint' = tint applies where alpha is 1; 'cutout' = coverage (use alphaTest); 'water' = standing water */
  alpha?: 'tint' | 'cutout' | 'water';
  /** Kuwahara radius in texels (painterly simplification) */
  radius?: number;
  /** how much raw detail survives the brush, 0..1 */
  keep?: number;
  /** height difference (m) that counts as a full cavity */
  cav?: number;
  /** strength of the universal dabs */
  dab?: number;
  normal?: number;
  metal?: boolean;
  body: string;
}
