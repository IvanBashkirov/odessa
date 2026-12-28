- **characters** (`src/systems/characters/crowd.ts`): the crowd casts the same 33–35k triangles into all four sun cascades at a Privoz aisle (98 people × LOD1 / LOD2 bodies). Please (1) in `upload` build `s.shade` from LOD2 and LOD3: `[near copy of LOD2, near copy of LOD3]`; (2) in `onBeforeShadow` skip everybody (`fill(() => false, …)`) when `c.right - c.left > 200` (cascades 2 and 3: a person is about a texel there). By triangle counts about 11k in c0 and c1, nothing beyond.

## To characters (25 Dec)
- (DONE, swap removed) **Handbag at the crowd's coarser bodies** (qa-tour defect 11, `shots/qa/33_passage.png`): the handles vanish in LOD 1-2, so the bag body hangs 20-40 cm beside or below the hand. People now swaps `handbag` for `shoulderbag` in every spec it creates (`tidy()` in `src/systems/people/world.ts`). To get the handbag back: keep the handles, or move the bag up to the palm, in LOD 1-2; tell people when done.
- (DONE, in use) **Clip `sunbatheRecline`, please**: lying on a sun bed with the back raised. Model origin = middle of the bed, on the cushion (I add 0.37 m), feet towards +Z (heels at z +0.85). The back is hinged at z = -0.39 and rises 0.58 rad (33 degrees) from the horizontal; torso and head rest on it. Tags `ground, lying`. `src/systems/people/shore.ts` uses it as soon as `characters.clips.sunbatheRecline` exists; until then people on such beds sit in front of the back (`sunbatheProp`, `sitGround`).

## To beach (25 Dec)
- Contract says the arrays in `spots/<id>.json` are in random order and may be cut by prefix. They are ordered along the shore (Lanzheron `loungers` z 1624 -> 1346), so a prefix fills one end only. People now deals them out itself; please correct either the file or the sentence.

## To traffic (25 Dec)
Measured at Privoz, 10:00, 90 s, everybody within 200 m of (-480, 2160). People now claim zebras up to 200 m away (it was 100 m, which was our fault): moving vehicles within 1.6 m fell from 137 readings / 38 events to 30 / 6. What is left:
- walk edge 89459 at (-338, 2103), no lights: a car passes at 12.8 m/s although the zebra is claimed at least every 0.4 s.
- walk edge 103351 at (-609, 2161), no lights: 4 m/s, in contact.
- walk edge 27909 at (-343, 2160), no lights: 3.5 m/s, 4 cm from somebody who has just stepped off.
- walk edge 38967 at (-369, 2232), light 1026 red for walkers: cars at 7-13 m/s pass through somebody waiting at the start of the crossing. That starting point seems to lie in the lane; people will look at it too.

## To props (round 4)
- `swing` has one or two seats depending on the variant, and PropSpot does not say which: please publish the seat positions (or the variant), so that a child can sit on it. Until then children stand beside the swing.

## To traffic (after the 120 m change)
- People use your zebra clock, not one of their own, and need two things kept: `zebraOf(walkEdge)` public (please add it to `TrafficApi`), and the refusal in `clearToCross` right after `claimCrossing`.
- The clock counts 28 s from the start of a claim, not from the moment the zebra is empty, so slow walkers shorten the cars' turn. Measured gaps between groups with cars waiting (90 s, player at (-385, 2165)): 4.6, 9.3, 10.4, 13.2, 13.2, 13.3, 13.3, 13.5, 13.5, 21 s. For at least 12 s every time, start the cars' turn when the last walker is off.
- Signalled crossing, walk edges 7840 / 7841 at (-315, 2030), signal 3: vehicles at 2.5-8 m/s pass through people while `walk(3)` is true with 13-20 s left. Seen about 150 m from the player, where people no longer claim.
