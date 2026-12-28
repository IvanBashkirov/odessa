// Builds one AudioWorklet module from the kernel classes' own source text and loads it from a Blob (works in dev and in builds).
import { KERNELS, type KernelName } from './dsp/kernels';

const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();
export function workletSource(): string {
  const cls = Object.entries(KERNELS).map(([n, K]) => `const K_${n} = (${K.toString()});`).join('\n');
  return `${cls}
const mk = (K, ins) => class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [0,1,2,3].map((i) => ({ name: 'p' + i, defaultValue: 0, automationRate: 'k-rate' })); }
  constructor(o) { super(); this.k = new K(sampleRate, o.processorOptions); this.p = [0,0,0,0]; this.dead = false; this.port.onmessage = () => { this.dead = true; }; }
  process(inp, out, par) { if (this.dead) return false; const o = out[0]; for (let i = 0; i < 4; i++) this.p[i] = par['p' + i][0];
    this.k.process(o[0], o[1] || null, inp[0] && inp[0][0] || null, o[0].length, this.p); return true; }
};
${Object.keys(KERNELS).map((n) => `registerProcessor('od-${n}', mk(K_${n}));`).join('\n')}`;
}
export function loadWorklets(ac: BaseAudioContext): Promise<boolean> {
  let p = ready.get(ac);
  if (!p) {
    p = (async () => {
      if (!ac.audioWorklet) return false; // insecure origin: live kernels are skipped, everything else still plays
      const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
      try { await ac.audioWorklet.addModule(url); return true; } catch (e) { console.warn('[audio] worklets unavailable', e); return false; } finally { URL.revokeObjectURL(url); }
    })();
    ready.set(ac, p);
  }
  return p;
}
export function kernelNode(ac: BaseAudioContext, name: KernelName, cfg: any, p: number[], stereo = false) {
  const node = new AudioWorkletNode(ac, 'od-' + name, { numberOfInputs: name === 'space' ? 1 : 0, numberOfOutputs: 1, outputChannelCount: [stereo ? 2 : 1], channelCount: 1, channelCountMode: 'explicit', processorOptions: cfg });
  const par = [0, 1, 2, 3].map((i) => node.parameters.get('p' + i)!); par.forEach((a, i) => { a.value = p[i] ?? 0; });
  return { node, set(i: number, v: number) { if (Number.isFinite(v)) par[i].value = v; }, kill() { node.port.postMessage(0); node.disconnect(); } };
}
