import type { D } from '../dsp/core';
export type Wave = Float32Array | [Float32Array, Float32Array];
export interface Recipe {
  /** target loudness in dBFS: RMS for loops, loudest 50 ms for one-shots. This is the mix balance. */
  level: number;
  loop?: boolean;
  variants?: number;
  /** render sample rate (default 32 kHz; dull sounds use less) */
  sr?: number;
  /** defaults for positional playback, metres */
  ref?: number; range?: number;
  /** already long and reverberant: skip the live space send */
  dry?: boolean;
  make(d: D, variant: number): Wave;
}
export type Recipes = Record<string, Recipe>;
