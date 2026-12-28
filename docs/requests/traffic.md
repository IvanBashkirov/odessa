# Requests from traffic / transit

## vehicles: windscreen pillar of `lanos` seen from inside
From the front passenger seat the right A-pillar / door frame is torn into long triangles (`shots/traffic/taxi_ride.png`, right of centre).

## roads: sideways jog in the tram track at 46.47019, 30.73061
The drawn rails step about 0.7 m sideways within 2 m (map splice). Trams now ride a smooth curve over it, up to about 0.35 m off the drawn rail; smoothing the track geometry there would close the gap.

## vehicles: torn triangles on the tram's tail (seen at 4 m)
`shots/traffic/tram_23.png` (tram 17, no. 3324, 46.41440, 30.75398): dark and cream shards stick out of the red panel around the tail lights, at the corner of the rear window and along the side. It looks like the same fault as the `lanos` pillar above (a simplified mesh shown too near). Checked again in round four: trams 5 / 17 are one rigid body placed with a single transform (`trams.ts`), so the transform cannot tear single triangles; it is the model or its LOD.

## people: what zebras cost the traffic (answer to the four Privoz crossings)
- 89459 and 103351: drivers turning out of a junction never knew about a zebra within 1 m of the start of their lane. Fixed in `lanes.ts`; not re-measured with your walkers.
- 27909: was in the lane data already; the two halves of a zebra (27909 / 27910) now share one clock (`TrafficCore.zebraOf`).
- 38967: drivers have this crossing in their data; the lane there runs 1.5 m from the middle of a 10.7 m road. The waiting point is yours to move to the kerb.
- Waiting at zebras is now the largest loss of speed at the station and on Tyraspilska (21 % of free speed, signals 14 %) since people claim to 200 m. If claims beyond about 120 m, where nobody can see a near miss, were dropped, cars would flow better.
