# Odesa — the city bible

Written by the gazetteer. Generated file: edit `tools/pipeline/gazetteer/bible/*.md` (and `src/systems/gazetteer/phrases.ts`, `triggers.ts`), then run `pnpm exec tsx tools/pipeline/gazetteer/build.ts doc`.

**How sure are we?** Everything with an OSM id or a street name comes from the map data in `data/raw/osm`. Facts marked ⁽ʷ⁾ were checked on the web in December 2026. Everything else is general knowledge of the city, written down carefully; where it is a guess the text says *(unsure)*. Do not turn an *(unsure)* into a sign, a date or a plaque.

**Time and mood.** A peaceful late August. Heat, dust, sea, ripe fruit. No war imagery anywhere. Street names are the current OSM ones on signs (Ukrainian); people in the street mostly still say the old ones — «Пушкинская», «Екатерининская», «Жуковского», «Бунина», «Кирова» from the very old. That gap *is* Odesa: let signs and speech disagree (table in §10).

**Machine-readable companions**
- `public/data/districts.json` — polygons, kinds, style hints. `docs/contracts/gazetteer.md` explains the fields.
- `public/data/places.json` — named places with `look` notes.
- `src/systems/gazetteer/phrases.ts` — the phrase book of §7 as data. `src/systems/gazetteer/triggers.ts` — §9 as data.

Contents: 1 Layout and districts · 2 Building typology · 3 Trees, pavements, lamps · 4 Transport · 5 Landmark dossiers · 6 People · 7 Speech · 8 Food and trade · 9 Memory triggers · 10 Street names old and new · 11 Calendar and light
