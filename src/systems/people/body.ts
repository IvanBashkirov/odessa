// One body, two tiers: an instance in the crowd batch far away, an individually blended hero close by.
// The swap keeps clip and phase, so nobody sees it happen.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { coarseShadow } from './shade';
import type { Character, CharactersApi, CharacterSpec, ClipName, CrowdHandle } from '@/systems/characters/api';

export class Body {
  crowd: CrowdHandle | null = null; hero: Character | null = null; private pending: Character | null = null;
  clip: ClipName; private rate = 1; private walking = false; private speed = 0; /** nobody keeps step with his neighbour */ private cad: number;
  x = 0; y = 0; z = 0; yaw = 0; private lastYaw = 0;
  constructor(private ctx: GameContext, private ch: CharactersApi, readonly spec: CharacterSpec, clip: ClipName, phase: number, x: number, y: number, z: number, yaw: number) {
    this.cad = 0.95 + 0.1 * ((spec.height * 137.31 + (spec.skin % 97) * 0.0713) % 1); this.heroPhase = phase;
    this.clip = ch.clips[clip] ? clip : spec.style.idle; this.x = x; this.y = y; this.z = z; this.yaw = this.lastYaw = yaw;
    this.crowd = ch.crowd.add(spec, { x, y, z, yaw }, this.clip, phase);
  }
  get isHero() { return !!this.hero; }
  get busy() { return !!this.pending; }
  place(x: number, y: number, z: number, yaw: number) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.crowd?.setTransform(x, y, z, yaw); for (const h of [this.hero, this.pending]) if (h) { h.object.position.set(x, y, z); h.object.rotation.y = yaw; } }
  /** a standing / sitting / working clip */
  play(clip: ClipName, fade = 0.35, phase = 0, speed = 1) {
    if (!this.ch.clips[clip]) clip = this.spec.style.idle;
    if (clip === this.clip && !this.walking) return; this.walking = false; this.speed = 0; this.clip = clip; this.rate = speed;
    this.crowd?.play(clip, { fade, speed, phase }); this.hero?.play(clip, { fade, phase, speed, loop: true });
  }
  /** legs matched to the ground speed */
  move(v: number, walkClip?: ClipName) {
    const st = this.spec.style, c = v > 3.4 ? 'run' : v > 1.95 && st.walk !== 'march' ? 'jog' : walkClip ?? st.walk;
    if (!this.walking || c !== this.clip) { const ph = this.phase; this.walking = true; this.clip = c; this.speed = v; this.rate = this.ch.rateFor(this.spec, c, v) * this.cad; this.crowd?.play(c, { fade: 0.3, speed: this.rate, phase: ph }); if (this.hero) this.heroMove(v, c, 0.3); }
    else if (Math.abs(v - this.speed) > 0.05 * Math.max(0.6, this.speed)) { this.speed = v; this.rate = this.ch.rateFor(this.spec, c, v) * this.cad; this.crowd?.setSpeed(this.rate); }
  }
  // the hero's own gait blending only knows style.walk: other gaits are played as clips
  private heroMove(v: number, c: ClipName, fade: number, phase = 0) { const h = this.hero ?? this.pending; if (!h) return; if (c === this.spec.style.walk || c === 'jog' || c === 'run') h.setLocomotion(v); else { h.play(c, { fade, phase, speed: this.rate, loop: true }); } }
  get phase() { return this.crowd ? this.crowd.phase() : this.heroPhase; }
  /** m/s while the legs go, else null */
  get gait() { return this.walking ? this.speed : null; }
  /** overlay gesture (hero) or a short full-body clip (crowd, only when standing) */
  gesture(clip: ClipName) { if (!this.ch.clips[clip]) return; this.hero?.play(clip, { layer: 'upper', loop: false, fade: 0.25 }); }
  look(p: THREE.Vector3 | null) { this.hero?.lookAt(p); }

  promote() {
    if (this.hero || this.pending || !this.crowd) return;
    const h = (this.pending = this.ch.create(this.spec)); h.object.position.set(this.x, this.y, this.z); h.object.rotation.y = this.yaw;
    h.whenReady.then(() => {
      if (this.pending !== h) return; this.pending = null; if (!this.crowd) { h.dispose(); return; }
      const ph = this.crowd.phase(); this.hero = h; coarseShadow(h.object); this.ctx.scene.add(h.object); h.play(this.clip, { fade: 0, phase: ph, speed: this.rate, loop: true });
      h.update(0); this.crowd.remove(); this.crowd = null; this.heroPhase = ph;
      if (this.walking && (this.clip === this.spec.style.walk || this.clip === 'jog' || this.clip === 'run')) h.setLocomotion(this.speed);
    }).catch(() => { this.pending = null; });
  }
  private heroPhase = 0;
  demote() {
    if (this.pending) { const p = this.pending; this.pending = null; p.dispose(); }
    if (!this.hero) return; const h = this.hero; this.hero = null;
    this.crowd = this.ch.crowd.add(this.spec, { x: this.x, y: this.y, z: this.z, yaw: this.yaw }, this.clip, this.heroPhase); this.crowd.setSpeed(this.rate); h.dispose();
  }
  /** heroes only; the crowd animates itself */
  update(dt: number) {
    const h = this.hero; if (!h) return; const inf = this.ch.clips[this.clip]; if (inf) { this.heroPhase += (dt * this.rate) / inf.duration; this.heroPhase -= Math.floor(this.heroPhase); }
    if (this.walking && (this.clip === this.spec.style.walk || this.clip === 'jog' || this.clip === 'run')) { let t = this.yaw - this.lastYaw; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; h.setLocomotion(this.speed, dt > 0 ? t / dt : 0); }
    this.lastYaw = this.yaw; h.update(dt);
  }
  dispose() { this.pending?.dispose(); this.pending = null; this.hero?.dispose(); this.hero = null; this.crowd?.remove(); this.crowd = null; }
}
