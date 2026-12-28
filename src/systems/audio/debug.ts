// ?audiodebug=render:<name>[:variant][,<name>…]   render offline in the page; result in window.__audio.wavs[name] (base64 WAV) + stats
//   <name> = a recipe | music:<piece>[:section] | kernel:engine:<cls> | kernel:tram | scene:<seconds>
// ?audiodebug=live        start the live system without a gesture (window.__audio.api)
import type { GameContext } from '@/core/api';
import { peakOf, rms } from './dsp/core';
import { ENGINES, TRAMS } from './dsp/kernels';
import { run } from './render';
import { Engine } from './engine';
import { kernelNode, loadWorklets } from './worklets';

export function wavBase64(sr: number, ch: Float32Array[]) { const n = ch[0].length, b = new DataView(new ArrayBuffer(44 + n * ch.length * 2)), s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); }; s(0, 'RIFF'); b.setUint32(4, 36 + n * ch.length * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, ch.length, true); b.setUint32(24, sr, true); b.setUint32(28, sr * ch.length * 2, true); b.setUint16(32, ch.length * 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * ch.length * 2, true); let o = 44; for (let i = 0; i < n; i++) for (const c of ch) { b.setInt16(o, Math.max(-1, Math.min(1, c[i])) * 32767, true); o += 2; } const u = new Uint8Array(b.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }

/** Through the real Web Audio graph: buffers and worklets played into an OfflineAudioContext. */
async function offline(spec: string): Promise<{ sr: number; ch: Float32Array[] }> {
  const [a, b, c] = spec.split(':'); const sr = 48000;
  if (a === 'kernel') { const T = 12, oc = new OfflineAudioContext(1, sr * T, sr); if (!(await loadWorklets(oc))) throw new Error('no worklets'); const k = b === 'engine' ? kernelNode(oc, 'engine', ENGINES[c ?? 'zhiguli'], [850, 0.05, 1, 0]) : kernelNode(oc, 'tram', TRAMS[b], [0, 0, 0, 1]); const p = (i: number, v: [number, number][]) => { const q = k.node.parameters.get('p' + i)!; q.setValueAtTime(v[0][1], 0); v.slice(1).forEach(([t, x]) => q.linearRampToValueAtTime(x, t)); }; if (b === 'engine') { p(0, [[0, 850], [2, 850], [8, 5000], [10, 900]]); p(1, [[0, 0.05], [2, 0.05], [2.1, 0.9], [8, 0.9], [8.1, 0]]); } else { p(0, [[0, 0], [2, 0], [8, 11], [12, 4]]); p(1, [[0, 0], [2, 0], [2.5, 1], [8, 1], [8.5, -0.5]]); p(2, [[0, 0], [9, 0], [9.5, 0.04]]); } k.node.connect(oc.destination); const r = await oc.startRendering(); return { sr, ch: [r.getChannelData(0)] }; }
  const r = a === 'music' ? run({ t: 'music', piece: b, n: Number(c ?? 0), seed: 1 }) : run({ t: 'sound', name: a, v: Number(b ?? 0) }); if (!r) throw new Error('nothing rendered'); const oc = new OfflineAudioContext(r.ch.length, Math.ceil((r.ch[0].length / r.sr) * sr), sr), buf = oc.createBuffer(r.ch.length, r.ch[0].length, r.sr); r.ch.forEach((x, i) => buf.copyToChannel(x as Float32Array<ArrayBuffer>, i)); const s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start(); const o = await oc.startRendering(); return { sr, ch: r.ch.map((_, i) => o.getChannelData(i)) };
}
export function runDebug(ctx: GameContext, arg: string, live: () => any) {
  const W = ((window as any).__audio = { api: ctx.use('audio'), wavs: {} as Record<string, string>, stats: {} as Record<string, any>, sys: null as any, record: null as any });
  if (arg === 'live') { W.sys = live(); W.record = (sec: number) => record(W.sys.E.ac, W.sys.E.meter, sec); return; }
  if (arg === 'mix') { void ctx.busy.track(mix().then((r) => { W.stats.mix = r; }), 'audio-debug'); return; }
  if (arg === 'bench') { void ctx.busy.track(bench().then((r) => { W.stats.bench = r; }), 'audio-debug'); return; }
  if (!arg.startsWith('render:')) return;
  void ctx.busy.track((async () => { for (const n of arg.slice(7).split(',')) try { const t = performance.now(), r = await offline(n), dbv = (v: number) => +(20 * Math.log10(v + 1e-9)).toFixed(1); W.stats[n] = { sec: +(r.ch[0].length / r.sr).toFixed(2), peak: dbv(Math.max(...r.ch.map(peakOf))), rms: dbv(rms(r.ch[0])), ms: Math.round(performance.now() - t) }; W.wavs[n] = wavBase64(r.sr, r.ch); console.log('[audio] rendered', n, JSON.stringify(W.stats[n])); } catch (e) { W.stats[n] = { error: String(e) }; console.error('[audio] render', n, e); } })(), 'audio-debug');
}
/** capture the live master output (after the limiter) */
async function record(ac: AudioContext, from: AudioNode, sec: number) { const src = `registerProcessor('od-rec', class extends AudioWorkletProcessor { process(i) { const x = i[0]; if (x && x[0]) this.port.postMessage([x[0].slice(), (x[1] || x[0]).slice()]); return true; } })`; const u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); try { await ac.audioWorklet.addModule(u); } catch { /* already there */ } const n = new AudioWorkletNode(ac, 'od-rec', { channelCount: 2, channelCountMode: 'explicit' }), L: Float32Array[] = [], R: Float32Array[] = []; n.port.onmessage = (e) => { L.push(e.data[0]); R.push(e.data[1]); }; from.connect(n); n.connect(ac.destination); await new Promise((r) => setTimeout(r, sec * 1000)); from.disconnect(n); n.disconnect(); const cat = (a: Float32Array[]) => { const o = new Float32Array(a.length * 128); a.forEach((x, i) => o.set(x, i * 128)); return o; }; const ch = [cat(L), cat(R)]; return { wav: wavBase64(ac.sampleRate, ch), peak: peakOf(ch[0]), rms: rms(ch[0]) }; }

/** audio-thread cost of a busy street, part by part */
async function bench() {
  const T = 10, out: Record<string, number> = {}; const near = (i: number) => ({ x: Math.cos(i) * 8, y: 1, z: Math.sin(i) * 8 }), far = (i: number) => ({ x: Math.cos(i) * 40, y: 1, z: Math.sin(i) * 40 });
  for (const part of ['empty', 'engines6', 'trams2', 'beds8', 'near8', 'far16', 'all']) {
    const has = (p: string) => part === p || part === 'all', oc = new OfflineAudioContext(2, 48000 * T, 48000), E = new Engine(oc); E.gate.gain.value = 1; await E.ready;
    if (has('engines6')) for (let i = 0; i < 6; i++) { const st = E.strip('sfx', true, false, 0.3), k = kernelNode(oc, 'engine', ENGINES[['zhiguli', 'modern', 'marshrutka'][i % 3]], [1500 + i * 400, 0.6, 1, 0]); k.node.connect(st.in); st.in.gain.value = 0.5; st.place(near(i), 0); }
    if (has('trams2')) for (let i = 0; i < 2; i++) { const st = E.strip('sfx', true, false, 0.3), k = kernelNode(oc, 'tram', {}, [8, 0.6, 0.02, 1]); k.node.connect(st.in); st.in.gain.value = 0.5; st.place(near(i + 7), 0); }
    if (has('beds8')) for (const b of ['traffic_far', 'traffic_near', 'crowd_bed', 'market_bed', 'sea_bed', 'wind', 'rain_street', 'cricket_field_far']) E.play((await E.bank.get(b))!, { loop: true, bus: 'ambience', send: 0, gain: 0.3 });
    const q = (await E.bank.get('quay_bed'))!; if (has('near8')) for (let i = 0; i < 8; i++) E.play(q, { loop: true, at: near(i), gain: 0.2 }); if (has('far16')) for (let i = 0; i < 16; i++) E.play(q, { loop: true, at: far(i), gain: 0.2, range: 200 });
    const t = performance.now(); await oc.startRendering(); out[part] = +((performance.now() - t) / T / 10).toFixed(2); E.bank.dispose();
  }
  return out;
}

/** Privoz at 13:40 as an offline sum, then three times as crowded: does the master ever clip, and does a call stand clear of the murmur? */
async function mix() {
  const out: Record<string, any> = {}, T = 14, dbv = (v: number) => +(20 * Math.log10(v + 1e-9)).toFixed(1);
  const band = async (b: AudioBuffer) => { const oc = new OfflineAudioContext(1, b.length, b.sampleRate), s = oc.createBufferSource(), h = oc.createBiquadFilter(), l = oc.createBiquadFilter(); s.buffer = b; h.type = 'highpass'; h.frequency.value = 500; l.type = 'lowpass'; l.frequency.value = 3500; s.connect(h).connect(l).connect(oc.destination); s.start(); return (await oc.startRendering()).getChannelData(0); };
  const run = async (o: { bed: number; calls: number[]; crowd: number; street: boolean }) => {
    const oc = new OfflineAudioContext(2, 48000 * T, 48000), E = new Engine(oc); E.gate.gain.value = 1; await E.ready; const at = (d: number, i: number) => ({ x: Math.cos(i * 2.4) * d, y: 0, z: Math.sin(i * 2.4) * d });
    if (o.bed) { E.play((await E.bank.get('market_bed'))!, { loop: true, bus: 'ambience', send: 0, gain: o.bed }); E.play((await E.bank.get('traffic_far'))!, { loop: true, bus: 'ambience', send: 0, gain: 0.3 }); }
    for (let i = 0; i < o.calls.length; i++) E.play((await E.bank.get('cry', i % 6))!, { at: at(o.calls[i], i), ref: 8, range: 120, bus: 'ambience', delay: 2 + i * (9 / o.calls.length) });
    const small = ['haggle', 'scale', 'cleaver', 'crate', 'cart', 'coins', 'say_tetya', 'gull_cry']; for (let i = 0; i < o.crowd; i++) { const b = await E.bank.get(small[i % small.length], i % 3); if (b) E.play(b, { at: at(3 + (i * 7) % 22, i), ref: 4, range: 60, bus: 'ambience', delay: 1 + ((i * 1.37) % 10) }); }
    if (o.street) for (const [n, t, d] of [['horn_modern', 5, 9], ['horn_marshrutka', 5.1, 10], ['tram_bell', 5.2, 12], ['impact', 5.3, 7]] as const) E.play((await E.bank.get(n))!, { at: at(d, t), ref: 9, range: 300, delay: t });
    const r = await oc.startRendering(), L = r.getChannelData(0), Q = r.getChannelData(1), pk = Math.max(peakOf(L), peakOf(Q)); let clip = 0; for (const c of [L, Q]) for (const v of c) if (Math.abs(v) >= 0.999) clip++; E.bank.dispose(); return { r, pk: dbv(pk), rms: dbv(rms(L)), clip, shots: E.peakShots };
  };
  const bed = await run({ bed: 0.95, calls: [], crowd: 0, street: false }), bb = await band(bed.r), br = rms(bb.subarray(48000 * 3));
  for (const d of [8, 15, 25, 35]) { const c = await run({ bed: 0, calls: [d], crowd: 0, street: false }), x = await band(c.r); let best = 0; for (let i = 0; i + 14400 < x.length; i += 4800) best = Math.max(best, rms(x.subarray(i, i + 14400))); out['call_over_murmur_dB_at_' + d + 'm'] = +(dbv(best) - dbv(br)).toFixed(1); }
  const a = await run({ bed: 1, calls: [8, 14, 20, 27, 12], crowd: 14, street: true }), b = await run({ bed: 1, calls: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15], crowd: 60, street: true }); for (const [k, q] of [['murmur_only', bed], ['typical', a], ['threefold', b]] as const) out[k] = { peak: q.pk, rms: q.rms, clipped: q.clip, shots: q.shots }; return out;
}
