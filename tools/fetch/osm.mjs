// Downloads raw OpenStreetMap data for the whole Odessa world bbox via Overpass.
// Output: data/raw/osm/<name>.json  (Overpass JSON, `out geom` => ways carry inline geometry + node ids)
// Usage: node tools/fetch/osm.mjs [name ...]   (no args = all missing)
import fs from 'node:fs';
import path from 'node:path';

const BBOX = '46.32,30.60,46.62,30.84'; // S,W,N,E  — keep in sync with src/shared/coords.ts WORLD_BBOX
const OUT = path.resolve('data/raw/osm');
fs.mkdirSync(OUT, { recursive: true });

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter',
];

const H = '[out:json][timeout:900][maxsize:2000000000];';
const b = `(${BBOX})`;
const QUERIES = {
  buildings: `${H}(way["building"]${b};relation["building"]${b};way["building:part"]${b};relation["building:part"]${b};);out geom;`,
  highways: `${H}(way["highway"]${b};way["area:highway"]${b};relation["area:highway"]${b};relation["highway"]${b};);out geom;`,
  rail: `${H}(way["railway"]${b};way["aerialway"]${b};relation["railway"]${b};);out geom;`,
  areas: `${H}(
    way["landuse"]${b};relation["landuse"]${b};
    way["natural"]${b};relation["natural"]${b};
    way["leisure"]${b};relation["leisure"]${b};
    way["waterway"]${b};relation["waterway"]${b};
    way["water"]${b};relation["water"]${b};
    way["man_made"]${b};relation["man_made"]${b};
    way["amenity"]${b};relation["amenity"]${b};
    way["tourism"]${b};relation["tourism"]${b};
    way["historic"]${b};relation["historic"]${b};
    way["place"]${b};relation["place"]${b};
    way["barrier"]${b};relation["barrier"]${b};
    way["power"]${b};
    way["shop"]${b};way["sport"]${b};way["military"]${b};way["cemetery"]${b};
    way["golf"]${b};way["playground"]${b};way["attraction"]${b};way["harbour"]${b};
    way["bridge"]["man_made"]${b};way["tunnel"]["man_made"]${b};
  );out geom;`,
  nodes: `${H}node${b}(if:count_tags()>0);out;`,
  routes: `${H}(relation["type"="route"]${b};relation["type"="route_master"]${b};);out body;`,
  boundaries: `${H}(relation["boundary"="administrative"]["admin_level"~"^(6|7|8|9|10)$"]${b};relation["place"]${b};relation["boundary"="historic"]${b};);out geom;`,
  coastline: `[out:json][timeout:300];(way["natural"="coastline"](46.20,30.40,46.75,31.05););out geom;`,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOne(name) {
  const file = path.join(OUT, `${name}.json`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) {
    console.log(`[skip] ${name} (exists)`);
    return;
  }
  let attempt = 0;
  for (;;) {
    const url = MIRRORS[attempt % MIRRORS.length];
    attempt++;
    const t0 = Date.now();
    try {
      console.log(`[get ] ${name} via ${new URL(url).host} (attempt ${attempt})`);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'osm-city-fetch/1.0' },
        body: 'data=' + encodeURIComponent(QUERIES[name]),
        signal: AbortSignal.timeout(1000 * 60 * 20),
      });
      const text = await res.text();
      if (!res.ok || !text.trimStart().startsWith('{')) throw new Error(`HTTP ${res.status}: ${text.slice(0, 160).replace(/\s+/g, ' ')}`);
      const j = JSON.parse(text);
      if (!Array.isArray(j.elements)) throw new Error('no elements');
      if (j.remark && /error|timed out|out of memory/i.test(j.remark)) throw new Error('remark: ' + j.remark);
      fs.writeFileSync(file + '.tmp', text);
      fs.renameSync(file + '.tmp', file);
      console.log(`[ ok ] ${name}: ${j.elements.length} elements, ${(text.length / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      return;
    } catch (e) {
      console.log(`[fail] ${name}: ${String(e.message || e).slice(0, 200)}`);
      if (attempt > 40) throw new Error(`giving up on ${name}`);
      await sleep(Math.min(60000, 4000 * attempt));
    }
  }
}

const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(QUERIES);
for (const name of want) {
  if (!QUERIES[name]) { console.log('unknown', name); continue; }
  await fetchOne(name);
}
console.log('DONE');
