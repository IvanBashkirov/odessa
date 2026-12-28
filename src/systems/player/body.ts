// The player's figure. Uses the `characters` service when it exists; a simple jointed stand-in until then.
// `root` follows the project convention (front = local −Z).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { rngFor } from '@/shared/rng';
import type { Character, CharacterSpec, CharactersApi, ClipName } from '@/systems/characters/api';
import type { Mountable } from './api';
import type { Walker } from './controller';

const STORE = 'odessa.avatar';
export type Emote = 'none' | 'wave' | 'squat';

export class Body {
  readonly root = new THREE.Group();
  private chars: CharactersApi | null = null;
  private me: Character | null = null;
  private spec: CharacterSpec | null = null;
  private stand: StandIn | null;
  private state = '';
  emote: Emote = 'none';
  /** exact stride of the clip in use (metres per footfall), 0 = unknown */
  stepLength = 0;

  constructor(private ctx: GameContext) {
    this.root.name = 'player';
    this.stand = new StandIn(ctx);
    this.root.add(this.stand.group);
    ctx.when<CharactersApi>('characters').then((c) => { this.chars = c; this.load(); }).catch((e) => console.warn('[player] characters', e));
  }

  private load() {
    let spec: CharacterSpec | null = null;
    try { spec = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { /* corrupt store */ }
    this.build(spec ?? this.defaultSpec());
  }
  /** someone who came home for the summer: a sailor's shirt, jeans, white trainers */
  private defaultSpec(): CharacterSpec {
    const c = this.chars!, base = c.randomSpec(c.archetypes.includes('telnyashka') ? 'telnyashka' : c.archetypes[0], rngFor('player', 'home', 7));
    const wear = [
      { part: 'hair_side' }, { part: 'sailor_long', color: 0xece6dc, color2: 0x27344c, pattern: 'sailor' as const },
      { part: 'jeans', color: 0x465f80, color2: 0xb8c6da, pattern: 'denim' as const }, { part: 'trainers', color: 0xece6dc, color2: 0xd8d1c4 }, { part: 'socks', color: 0xece6dc },
    ];
    if (!wear.every((w) => c.parts.includes(w.part))) return base;
    return { ...base, sex: 'm', age: 'adult', height: 1.8, shape: { fat: 0.08, belly: 0.05, muscle: 0.5, bust: 0.3, hips: 0.2 }, skin: 0xc99a78, hair: 0x33241c, wear, props: [],
      style: { idle: 'idlePockets', walk: 'walk', run: 'run', extra: ['idleLook', 'eatSeeds', 'takePhoto', 'idleAkimbo'] } };
  }
  setAvatar(spec: unknown) {
    try { localStorage.setItem(STORE, JSON.stringify(spec)); } catch { /* private mode */ }
    if (this.chars) this.build((spec as CharacterSpec) ?? this.defaultSpec());
  }
  private build(spec: CharacterSpec) {
    const old = this.me;
    try {
      const me = this.chars!.create(spec);
      me.object.rotation.y = Math.PI; // the model faces +Z, our root faces −Z
      me.whenReady.then(() => {
        if (this.me !== me) { me.dispose(); return; }
        old?.object.removeFromParent(); old?.dispose();
        this.stand?.dispose(); this.stand = null;
        this.root.add(me.object); this.state = '';
      }).catch((e) => console.error('[player] avatar', e));
      this.me = me; this.spec = spec;
    } catch (e) { console.error('[player] avatar', e); this.me = old; }
  }

  private clip(...names: string[]): ClipName | null { const c = this.chars?.clips; if (c) for (const n of names) if (n && c[n]) return n; return null; }
  private play(state: string, names: string[], opts?: Parameters<Character['play']>[1]): boolean {
    if (this.state === state) return true;
    const n = this.clip(...names);
    if (!n) return false;
    this.me!.play(n, opts); this.state = state; return true;
  }

  /** place and animate for this frame */
  update(dt: number, w: Walker, mounted: Mountable | null, sprinting: boolean) {
    const me = this.me?.ready ? this.me : null;
    if (!me) { this.stand?.update(dt, w, mounted, this.emote); this.stepLength = 0; return; }
    const v = w.speed;
    me.object.position.set(0, 0, 0);
    if (mounted) {
      const pose = mounted.pose ?? (mounted.kind === 'bike' ? 'ride' : mounted.drive ? 'drive' : 'sit');
      const names = pose === 'stand' ? ['tramHold', 'tramPole', 'idle'] : pose === 'drive' ? (mounted.kind === 'tram' || mounted.kind === 'bus' ? ['tramDrive', 'drive', 'sit'] : ['drive', 'sit']) : pose === 'ride' ? ['cycle', 'sit'] : ['sitRelaxed', 'sit'];
      this.play('m:' + pose + mounted.kind, names);
      if (pose !== 'stand') { // the seat object is the cushion; seated clips have their origin on the floor under its front edge
        me.object.position.set(0, -(this.chars!.clips[me.clip]?.seatHeight ?? 0.45), pose === 'ride' ? 0 : pose === 'drive' ? -0.3 : -0.22);
      }
      if (mounted.drive && pose !== 'stand') me.lookAt(null);
    } else if (w.climb >= 0) {
      this.play('climb', ['climb', 'jump'], { loop: false, fade: 0.1, speed: 0.8 });
    } else if (w.swimming) {
      const moving = v > 0.35;
      this.play(moving ? (sprinting ? 'crawl' : 'breast') : 'tread', moving ? (sprinting ? ['swimCrawl', 'swimBreast'] : ['swimBreast', 'swimCrawl']) : ['treadWater', 'swimBreast'], { fade: 0.45 });
      me.object.position.y = w.floatOffset;
    } else if (!w.grounded) {
      if (w.vel.y > 1) this.play('jump', ['jump'], { loop: false, fade: 0.08 });
      else if (this.state !== 'jump' || w.vel.y < -5.5) { if (w.vel.y < -2.2) this.play('fall', ['fall', 'jump'], { fade: 0.25 }); }
    } else if (w.sliding) {
      this.play('slide', ['fall', 'idle'], { fade: 0.3 });
    } else if (this.emote === 'squat' && v < 0.2) {
      this.play('squat', this.spec?.archetype === 'gopnik' ? ['squatSeeds', 'squat'] : ['squat', 'squatSeeds'], { fade: 0.35 });
    } else if (w.wade > 0.75 && v < 0.12) {
      this.play('wade', ['wadeStand', 'idle'], { fade: 0.5 });
    } else {
      if (this.state !== 'loco') {
        // a real landing gets its own beat; anything else blends straight into walking
        const land = (this.state === 'fall' || this.state === 'jump') && w.dip > 0.09 ? this.clip('land') : null;
        this.state = 'loco'; this.still = 0;
        if (land && v < 1.5) me.play(land, { loop: false, fade: 0.06 });
        else if (v < 0.05) me.play(this.spec!.style.idle, { fade: 0.35 });
      }
      // standing about: now and then look around, crack some sunflower seeds, take a picture
      this.still = v < 0.05 && this.emote === 'none' ? this.still + dt : 0;
      if (this.still > 16) {
        this.still = -6; const ex = (this.spec?.style.extra ?? []).filter((n) => { const c = this.chars!.clips[n]; return c && !c.tags.includes('wall') && !c.tags.includes('rail') && !c.tags.includes('seat'); });
        if (ex.length) me.play(ex[this.nth++ % ex.length], { loop: false, fade: 0.5 });
      }
      me.setLocomotion(v, -w.yawRate);
    }
    if (this.emote === 'wave' && !this.waving) {
      const n = this.clip('wave', 'greet');
      if (n) { this.waving = true; me.play(n, { layer: 'upper', loop: false, onEnd: () => { this.waving = false; if (this.emote === 'wave') this.emote = 'none'; } }); } else this.emote = 'none';
    }
    me.update(dt);
    const c = this.chars!.clips[me.clip];
    this.stepLength = c?.stride && this.spec ? this.chars!.strideOf(this.spec, me.clip) / 2 : 0;
    // footfalls straight from the animation, so sound, dust and head bob match the picture
    const ph = (me as unknown as { locoPh?: number }).locoPh;
    if (typeof ph === 'number') {
      const g = ph * 2;
      if (w.grounded && !mounted && v > 0.35 && Math.floor(g) !== Math.floor(this.lastPh)) w.events.push({ t: 'step', foot: g < 1 ? 'L' : 'R' });
      this.lastPh = g; w.gait = g; w.externalGait = true;
    } else w.externalGait = false;
  }
  private still = 0; private nth = 0; private lastPh = 0;
  private waving = false;
  lookAt(p: THREE.Vector3 | null) { this.me?.lookAt(p); }
  get character() { return this.me; }
  get visible() { return this.root.visible; }
  set visible(v: boolean) { this.root.visible = v; }
}

/** Jointed figure in linen trousers and a sailor stripe; good enough to judge scale and motion. */
class StandIn {
  readonly group = new THREE.Group();
  private hips = new THREE.Group(); private legs: THREE.Group[] = []; private knees: THREE.Group[] = []; private arms: THREE.Group[] = [];
  private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = []; private t = 0; private amp = 0;

  constructor(ctx: GameContext) {
    const mat = (c: number) => { const m = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })); this.mats.push(m); return m; };
    const skin = mat(0xc89a78), shirt = mat(0xe9e2d0), navy = mat(0x2a3c5a), linen = mat(0xb9ab8b), shoe = mat(0x5a4636), hair = mat(0x3a2a20);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => { this.geos.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 14);
    this.group.add(this.hips); this.hips.position.y = 0.92;
    mesh(cap(0.15, 0.1), linen, this.hips, 0, 0.0).scale.set(1.1, 1, 0.8);
    mesh(cap(0.165, 0.3), shirt, this.hips, 0, 0.33).scale.set(1.15, 1, 0.74);
    for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.022, 18, 1, true), navy, this.hips, 0, 0.17 + i * 0.075).scale.set(1.16, 1, 0.76);
    mesh(cap(0.05, 0.06), skin, this.hips, 0, 0.64);
    mesh(new THREE.SphereGeometry(0.105, 18, 14), skin, this.hips, 0, 0.76, -0.01).scale.set(0.86, 1.12, 0.96);
    mesh(new THREE.SphereGeometry(0.11, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, this.hips, 0, 0.785, 0.012).scale.set(0.9, 1.05, 1);
    mesh(new THREE.SphereGeometry(0.018, 8, 6), skin, this.hips, 0, 0.75, -0.112);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * 0.09, -0.04, 0); this.hips.add(leg); this.legs.push(leg);
      mesh(cap(0.076, 0.3), linen, leg, 0, -0.2);
      const knee = new THREE.Group(); knee.position.y = -0.43; leg.add(knee); this.knees.push(knee);
      mesh(cap(0.06, 0.29), linen, knee, 0, -0.19);
      const f = mesh(cap(0.045, 0.14), shoe, knee, 0, -0.405, -0.05); f.rotation.x = Math.PI / 2;
      const arm = new THREE.Group(); arm.position.set(s * 0.215, 0.5, 0); this.hips.add(arm); this.arms.push(arm);
      mesh(cap(0.048, 0.2), shirt, arm, 0, -0.12); mesh(cap(0.038, 0.24), skin, arm, 0, -0.38); mesh(new THREE.SphereGeometry(0.045, 10, 8), skin, arm, 0, -0.56);
    }
  }
  update(dt: number, w: Walker, mounted: Mountable | null, emote: Emote) {
    this.t += dt;
    const k = 1 - Math.exp(-dt * 10), v = w.speed;
    const pose = { hy: 0.92, pitch: 0, leg: [0, 0], knee: [0, 0], arm: [0, 0], az: [-0.08, 0.08], z: 0 };
    if (mounted && mounted.pose !== 'stand') { pose.hy = 0.1; pose.leg = [1.45, 1.45]; pose.knee = [-1.4, -1.4]; pose.arm = mounted.drive ? [1.1, 1.1] : [0.5, 0.5]; } else if (w.swimming) {
      const s = Math.sin(this.t * (v > 0.4 ? 4 : 2)); pose.hy = v > 0.4 ? -0.05 : -0.75; pose.pitch = v > 0.4 ? -1.35 : -0.15; pose.leg = [s * 0.4, -s * 0.4]; pose.arm = v > 0.4 ? [2.6 + s * 0.5, 2.6 - s * 0.5] : [0.8, 0.8]; pose.az = [-0.5 - s * 0.3, 0.5 + s * 0.3];
    } else if (emote === 'squat' && v < 0.2) { pose.hy = 0.36; pose.pitch = -0.35; pose.leg = [2.0, 2.0]; pose.knee = [-2.35, -2.35]; pose.arm = [1.2, 1.2]; } else if (!w.grounded || w.climb >= 0) { pose.leg = [0.7, -0.1]; pose.knee = [-1.0, -0.5]; pose.arm = [1.4, 0.9]; pose.az = [-0.4, 0.4]; } else {
      this.amp += (Math.min(1, v / 2) * (0.42 + Math.min(0.45, v * 0.07)) - this.amp) * k;
      const ph = w.gait * Math.PI, s = Math.sin(ph), c = Math.cos(ph), a = this.amp;
      pose.leg = [c * a, -c * a]; pose.knee = [-Math.max(0, -s) * a * 1.7 - 0.05, -Math.max(0, s) * a * 1.7 - 0.05]; pose.arm = [-c * a * 0.8, c * a * 0.8];
      pose.hy = 0.92 - a * 0.05 + Math.abs(s) * a * 0.05 - w.dip; pose.pitch = -Math.min(0.2, v * 0.025);
      if (emote === 'wave') { pose.arm[1] = 2.7; pose.az[1] = 0.35 + Math.sin(this.t * 9) * 0.3; }
    }
    const L = (o: THREE.Euler, a: 'x' | 'z', t: number) => { o[a] += (t - o[a]) * k; };
    this.hips.position.y += (pose.hy - this.hips.position.y) * k; L(this.hips.rotation, 'x', pose.pitch);
    for (let i = 0; i < 2; i++) { L(this.legs[i].rotation, 'x', pose.leg[i]); L(this.knees[i].rotation, 'x', pose.knee[i]); L(this.arms[i].rotation, 'x', pose.arm[i]); L(this.arms[i].rotation, 'z', pose.az[i]); }
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}
