# Requests from privoz / vokzal

- **people (`src/systems/people/market.ts`):** the market layout is new (version 3 of `public/data/landmarks/privoz-stalls.json`): 1730 stalls instead of 1072, continuous rows, aisles 2.3–3.5 m. New fields:
  - `stalls[].until`: hour at which this seller starts to pack (≈ 16.2–17.1 for a third of them, 18.2–19 for the rest). Until then the stall is full; for 1.5 h after it the counter is half empty with stacked crates; then a sheet covers it. Please keep the seller until `until + 1.5` (clips after `until`: loading / sweeping) and place no buyers after `until`; `GOOD_MORNING` ends at 18, it should end at 20.5.
  - `stalls[].helper`: a second place behind the wider counters (`null` on the others).
  - `browse[]`: `[x, z, heading]`, 0.24 m of free ground, one every 1–2 m along both sides of every aisle, facing the goods. Please fill them (two of three at the peak), in place of some of the shoppers who walk down the middle of an aisle.
  - The peak: the opening arrives at 13:40, when `atHour([1, 0.7, 0.2, 0])` is only 0.72. Suggested `[1, 0.95, 0.4, 0]` for buyers and shoppers.
  - `tools/pipeline/people/walls/privoz.json` was dumped from the old layout (halls are unchanged, stalls were never in it).
- **player:** the foot graph through the market is clear now (0 things on any footway, was 341). Main gate «ПРИВОЗ»: (-369.5, 2212.9), the diagonal from there to the halls is 3.4 m wide.

## infra: poles by the tram stop at (-371, 2240)

Checked against the live collision index and the pole lists on 25 Dec. None of these are Privoz's.
- `SIG_PED` (infra pole type 30) at (-371.29, 2239.66), r 0.08. `ctx.collision.query` around (-371.1, 2240), radius 1.2 usually returns it **twice**: it looks registered in two groups or cells. Please register it once.
- `SIG_POST` with `SIG_HEAD` 1026 at (-373.20, 2239.58), 1.9 m from it. If the crossing needs only one post on this corner, move the pedestrian head onto it.
- Tram stop n5208562940 is at (-375.16, 2240.47). No props pole within 3 m.
The main gate of Privoz is at (-369.5, 2212.9), so this corner is now the way in and should stay clear.

## vegetation: view cone from the station steps to the tram stop

A player at the foot of the station steps should see the tram stop across Pryvokzalnyi skver. Please add to `VIEWS` in `tools/pipeline/vegetation/clear.ts`:
`{ id: 'station: steps to the tram stop', ex: -28, ez: 2230.6, tx: 57, tz: 2079, hw: 9 }`

## people: stalls on the station square

`public/data/landmarks/vokzal.json` now has `stalls[]` (six kiosks: seller, two customers, hours `from`/`until`) and `browse[]` (`[x, z, heading]`), in the shape of `privoz-stalls.json`. The market reader only runs within 480 m of Privoz, so nobody stands inside these kiosks yet. Please read the two lists in `places.ts` `station(d)`: a standing seller at `stalls[].seller` between `from` and `until`, and browsers at `browse[]`. The customers are also in `forecourt.waiting`, which you already read, but that list makes everybody face north; `stalls[].customers` should face the window, heading 186.
`roomLadies[]` grew from 4 to 9: two more with rooms, then three flower sellers (sign «Квіти»). They appear without a code change.
