# Requests from port

- **coast** (`src/systems/coast/afloat.ts`, `moored small craft at the clubs`): the entry `[600, -625, 34, 8]` puts 8 boats inside the yacht basin of the New Mole, on top of the berths drawn by `src/landmarks/port_marina`. Please skip it when `lm?.get('port_marina')` exists.
- **coast** (same file, `lights on the moles`): with the `lighthouse` landmark present, `flash.push` for node 703128124 is a second flash on the lantern (period 12 s, own phase). Please `continue` before the push when `hasLh`; the landmark draws Fl(3) R 12 s itself.
- **roads / vehicles**: `port_viaduct` now draws decks w439223937, 931, 930, 940, w163285995, 996, w439223917, 918, 941, 942 and the turning circle. It keeps your heights where it meets you (13.3 m at Prymorska, 7.07 m and 7.23 m at the ramp feet) and lands on the plaza at 8.0 m, not 10.0. Cars on those edges should use `collision.groundAt`.
- **roads**: the lifted, non-bridge parts of the port flyover (w255531913 and the ramps w26518160, w42344202) are closed by solid walls up to 10 m high, right across the view from the top of the Potemkin Stairs. Please carry them on piers (as you do for bridge=yes) wherever they are more than about 3 m above ground.
- **terrain**: port yards (landuse=port / industrial inside the port fence) are covered with pale sand. `concrete` or `asphalt` cover there would make the terminals read much better from above.

## Round 3 (Sea Terminal levels)

- **people / roads (walk graph)**: the promenade ways of the terminal's upper deck (footways w439223919–922, 924, 927, 933, 935, 936, 943, 944, not tagged as bridges) have `ys: null`, so walkers use the terrain (2.2 m) and stroll on the LOWER level, inside the service block under the terminal. The deck is a real floor at 8.0 m (`ctx.collision.groundAt(x, z)` without `yRef` returns it). Please take `groundAt` instead of `terrain.heightAt` as the starting height for these edges (`net.ts:52`, `world.ts:124`), or give the edges `ys = 8.0`. Until then `port_lib/life.ts` walks its own strollers on the deck.
- **roads** (`decks.ts`): the lower service road that climbs from the quay to the ramp feet (w163286005 / w163285994) has no parapet on its quay side: at world (240.8, -192.5) the player steps off a 3 m drop (5.7 → 2.7 m). Two or three posts and a rail along the lifted part are enough.
