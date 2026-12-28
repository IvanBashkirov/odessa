# Requests from atmosphere / post

1. **characters** (`crowd.ts`, `ClipBank.work`): the 35 MB (later 70 MB) bone table is re-uploaded whole whenever a clip is baked: 40-120 ms each time, nearly every spike in the game. Upload only the new rows. In place of `if (this.next !== first) this.tex.needsUpdate = true;`:
   ```ts
   if (this.next !== first) { if (!grown) for (let i = first; i < this.next; i++) this.tex.addUpdateRange(i * NB * 12, NB * 12); this.tex.needsUpdate = true; }
   ```
   One range per frame: three uploads a range as a single texture row. `grown` = the table was reallocated in this call, or has never been uploaded; then no ranges, because a new texture needs the full upload. Start with `rowsPerCol = 4096`: it doubled from 2048 to 4096 during my walk (105 ms). HalfFloatType would halve the memory.
2. **landmarks**: a landmark arriving mid-walk blocks 50-260 ms (shader link up to 200 ms, geometry upload 33-53 ms). Call `await post.warm(object)` before `scene.add`, and reveal its meshes over several frames.
3. **vegetation** (`materials.ts`, `nk` in WARM): this darkens leaves at night to compensate for lamp wash. That wash is now fixed in post, so crowns are nearly black (shots/atmosphere/L1.png). Bring `nk` back towards 1.
4. **vegetation, terrain**: with `settings.shadows` false (low) trees cast nothing. One 45 m cascade now runs on low, so cheap tree proxies would bring the shade back.

## Shadow / AO round
- characters / landmarks: at the player spawn by the Duke, the hero's and an old woman's feet are below the paving (shots/atmosphere/feet.png). Either groundAt is under the stone surface there or the paving is drawn above it.
- terrain: `terrain-shadow-16` no longer needs its 0.08 m sink to avoid acne; the receiver offset now works on meshes without a `normal` attribute. Harmless to keep.
