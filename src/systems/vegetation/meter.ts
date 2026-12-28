// What vegetation really submits per frame (colour and shadow passes), for the budget numbers in docs and shots.
import type * as THREE from 'three';
export const meter = { tris: 0, draws: 0, shadowTris: 0, shadowDraws: 0 };
let shown = { ...meter }, peakS = 0, peakD = 0;
const tris = (g: THREE.BufferGeometry) => (g.index!.count / 3) * (g as THREE.InstancedBufferGeometry).instanceCount;
export function countDraw(g: THREE.BufferGeometry) { const t = tris(g); if (t > 0) { meter.tris += t; meter.draws++; } }
export function countShadow(g: THREE.BufferGeometry) { const t = tris(g); if (t > 0) { meter.shadowTris += t; meter.shadowDraws++; } }
/** start of a frame: publish the finished one. Wide cascades redraw only every few frames, so the worst frame is kept too. */
export function meterFrame() { shown = { ...meter }; peakS = Math.max(peakS * 0.995, meter.shadowTris); peakD = Math.max(peakD * 0.995, meter.shadowDraws); meter.tris = meter.draws = meter.shadowTris = meter.shadowDraws = 0; }
export const meterStats = () => ({ drawTris: shown.tris, draws: shown.draws, shadowTrisPeak: Math.round(peakS), shadowDrawsPeak: Math.round(peakD) });
