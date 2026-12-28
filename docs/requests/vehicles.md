# Requests from vehicles
- **props:** two gate leaves / posts stand in the carriageway of Троїцька вулиця around x 85, z 1275 (collision tag `gate`); a car driving down the lane is stopped by them. Gates whose gap spans a drivable street edge wider than ~5 m should be dropped or pulled back to the kerb.
- **anyone rebuilding roads, buildings, infra, vegetation or props data:** afterwards run `pnpm exec tsx tools/pipeline/vehicles/build.ts` (about 10 s of CPU).

## roads (25 Dec): parking lanes on broad old "primary" streets
Miasoidivska (edges 40317, 40437; 17.5 m, 2+3 lanes) and other `cls:'primary'`, no tram, width >= 13.5 m streets in `moldavanka` / `old_suburb` / `stalinist` have `parkL/parkR = false`, so traffic uses the kerb lane. Setting the flags there (as `net.ts` does for tertiary/residential) would let `parked` fill a proper kerb row with traffic kept clear. Until then only narrow cars stand there, two wheels on the kerb.
