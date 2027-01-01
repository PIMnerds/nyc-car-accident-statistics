// Step 2: place, clean and count the downloaded crashes. Writes data/.
import fs from 'node:fs';
import path from 'node:path';
import { CLASS_LABEL, classifyVehicle, factorKey, normStreet } from './clean.mjs';
import { makeLocator, polysFrom, validCoord } from './geo.mjs';
import { BOROUGHS, DATA, FIRST_YEAR, RAW, readJson } from './nyc.mjs';

/** The map's own polygon for places with no ZIP code (parks and similar). */
const NO_ZIP = '99999';
const MEASURES = ['crashes', 'injuryCrashes', 'injured', 'killed', 'pedestriansInjured', 'cyclistsInjured'];

// ---------------------------------------------------------------- the maps
const boroughOf = makeLocator(
  polysFrom(readJson(path.join(RAW, 'boroughs.geojson')).features, (f) => String(f.properties.boro_name || f.properties.boroname).toUpperCase()),
);

function csvCells(line) {
  const cells = [''];
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) cells.push('');
    else cells[cells.length - 1] += ch;
  }
  return cells;
}
const [nameHead, ...nameRows] = fs.readFileSync(path.join(RAW, 'data-by-modzcta.csv'), 'utf8').trim().split(/\r?\n/).map(csvCells);
const nameOf = new Map(nameRows.map((c) => [c[nameHead.indexOf('MODIFIED_ZCTA')], c]));

const zipMap = readJson(path.join(RAW, 'modzcta.geojson')).features;
const zipAreaOf = makeLocator(polysFrom(zipMap, (f) => String(f.properties.modzcta)), NO_ZIP);
const zipAreas = new Map();
/** Some areas take in a second ZIP code. */
const areaOfZip = new Map();
for (const f of zipMap) {
  const area = String(f.properties.modzcta);
  if (area === NO_ZIP) continue;
  const names = nameOf.get(area);
  const zips = String(f.properties.label || '').split(',').map((z) => z.trim()).filter(Boolean);
  for (const z of zips) areaOfZip.set(z, area);
  zipAreas.set(area, {
    zips,
    neighborhood: names[nameHead.indexOf('NEIGHBORHOOD_NAME')].trim(),
    borough: names[nameHead.indexOf('BOROUGH_GROUP')].trim(),
    total: newCount(),
    byYear: {},
  });
}

// ---------------------------------------------------------------- counting
function newCount() {
  return Object.fromEntries(MEASURES.map((m) => [m, 0]));
}
function add(count, crash) {
  for (const m of MEASURES) count[m] += crash[m];
}
/** The count at `key` in an object or a Map, started at zero the first time. */
function at(store, key) {
  if (store instanceof Map) {
    if (!store.has(key)) store.set(key, newCount());
    return store.get(key);
  }
  return (store[key] ??= newCount());
}
const int = (v) => parseInt(v || '0', 10) || 0;

const files = fs.readdirSync(RAW).filter((f) => /^crashes_\d{4}\.ndjson$/.test(f)).sort();
if (!files.length) throw new Error('Nothing in raw/ yet: run "npm run download" first.');
const readCrashes = (file) => fs.readFileSync(path.join(RAW, file), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// The city adds crashes with a few days' delay, so counting stops at the last complete month.
let newest = '';
for (const r of readCrashes(files.at(-1))) if (r[1] > newest) newest = r[1];
const [ny, nm, nd] = newest.split('-').map(Number);
const monthIsComplete = nd === new Date(Date.UTC(ny, nm, 0)).getUTCDate();
const through = new Date(Date.UTC(ny, monthIsComplete ? nm : nm - 1, 0)).toISOString().slice(0, 10);

const seen = new Set();
const areas = Object.fromEntries(['CITYWIDE', ...BOROUGHS, 'NOT PLACED'].map((a) => [a, { byYear: {}, byMonth: {} }]));
/** [Sunday..Saturday][hour] */
const byHour = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ crashes: 0, injured: 0, killed: 0 })));
const causes = new Map();
const causeSpelling = new Map();
const vehicles = Object.fromEntries(Object.values(CLASS_LABEL).map((label) => [label, newCount()]));
const roads = new Map();
const intersections = new Map();

for (const file of files) {
  for (const r of readCrashes(file)) {
    const [id, date, time, boroughField, zipField, latText, lngText, onStreet, , crossStreet] = r;
    if (date < `${FIRST_YEAR}-01-01` || date > through || seen.has(id)) continue;
    seen.add(id);
    const crash = {
      crashes: 1,
      injuryCrashes: int(r[10]) > 0 ? 1 : 0,
      injured: int(r[10]),
      killed: int(r[11]),
      pedestriansInjured: int(r[12]),
      cyclistsInjured: int(r[14]),
    };
    const lat = parseFloat(latText), lng = parseFloat(lngText);
    const located = validCoord(lat, lng);
    const point = `${latText},${lngText}`;

    // Borough: what police recorded; without it, where the coordinates fall.
    const recorded = boroughField.trim().toUpperCase();
    const borough = BOROUGHS.includes(recorded) ? recorded : (located && boroughOf(lat, lng, point).b) || 'NOT PLACED';
    for (const a of ['CITYWIDE', borough]) {
      add(at(areas[a].byYear, date.slice(0, 4)), crash);
      add(at(areas[a].byMonth, date.slice(0, 7)), crash);
    }

    // ZIP code area: where the coordinates fall; without coordinates, the ZIP code police recorded.
    const zipArea = zipAreas.get(located ? zipAreaOf(lat, lng, point).b : areaOfZip.get(zipField.trim()));
    if (zipArea) {
      add(zipArea.total, crash);
      add(at(zipArea.byYear, date.slice(0, 4)), crash);
    }

    const hour = parseInt(time, 10);
    if (hour >= 0 && hour <= 23) {
      const cell = byHour[new Date(`${date}T00:00:00Z`).getUTCDay()][hour];
      for (const m of Object.keys(cell)) cell[m] += crash[m];
    }

    // A crash counts once for each cause and each vehicle type listed for any of its vehicles.
    const crashCauses = new Set();
    for (const text of r.slice(18, 23)) {
      const key = factorKey(text);
      if (!key) continue;
      crashCauses.add(key);
      const spellings = causeSpelling.get(key) ?? causeSpelling.set(key, new Map()).get(key);
      spellings.set(text.trim(), (spellings.get(text.trim()) ?? 0) + 1);
    }
    for (const key of crashCauses) add(at(causes, key), crash);
    const types = new Set(r.slice(23, 28).filter((v) => v.trim()).map((v) => CLASS_LABEL[classifyVehicle(v.trim()).cls]));
    if (!types.size) types.add(CLASS_LABEL.other_unknown);
    for (const type of types) add(vehicles[type], crash);

    // Roads and intersections are counted inside a borough: many street names repeat across the city.
    if (borough === 'NOT PLACED') continue;
    const on = normStreet(onStreet), cross = normStreet(crossStreet);
    if (on) add(at(roads, `${borough}|${on}`), crash);
    if (on && cross && on !== cross) add(at(intersections, `${borough}|${[on, cross].sort().join(' & ')}`), crash);
  }
  console.log(file);
}

// ---------------------------------------------------------------- results
/** The 50 entries with the most crashes in each borough. */
const top50 = (map) => Object.fromEntries(BOROUGHS.map((b) => [b,
  [...map].filter(([k]) => k.startsWith(`${b}|`)).map(([k, count]) => ({ name: k.slice(b.length + 1), ...count }))
    .sort((x, y) => y.crashes - x.crashes || y.injured - x.injured || (x.name < y.name ? -1 : 1)).slice(0, 50),
]));
const mostUsed = (spellings) => [...spellings].sort((a, b) => b[1] - a[1])[0][0];

const summary = {
  source: 'NYPD Motor Vehicle Collisions - Crashes, NYC Open Data h9gi-nx95',
  from: `${FIRST_YEAR}-01-01`,
  through,
  crashes: seen.size,
  areas,
  byHour: { layout: '[weekday, 0 = Sunday][hour, 0 to 23]', grid: byHour },
  causes: Object.fromEntries([...causes].sort((a, b) => b[1].crashes - a[1].crashes).map(([k, count]) => [/^invalid/.test(k) ? k : mostUsed(causeSpelling.get(k)), count])),
  vehicles,
  roads: top50(roads),
  intersections: top50(intersections),
};
fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'summary.json'), `${JSON.stringify(summary, null, 1)}\n`);

const years = Object.keys(areas.CITYWIDE.byYear);
const quote = (v) => (/[",]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v);
const table = [...zipAreas]
  .sort(([a, x], [b, y]) => y.total.injured - x.total.injured || a.localeCompare(b))
  .map(([area, z]) => [
    area, z.zips.join(', '), z.neighborhood, z.borough, z.total.crashes, z.total.injured, z.total.pedestriansInjured, z.total.cyclistsInjured,
    ...years.map((y) => z.byYear[y]?.injured ?? 0),
  ]);
const head = ['zip_area', 'zip_codes', 'neighborhood', 'borough', 'crashes', 'injured', 'pedestrians_injured', 'cyclists_injured', ...years.map((y) => `injured_${y}`)];
fs.writeFileSync(path.join(DATA, 'crashes-by-zip-area.csv'), `${[head, ...table].map((row) => row.map(quote).join(',')).join('\n')}\n`);
console.log(`${seen.size.toLocaleString('en-US')} crashes, ${FIRST_YEAR}-01-01 to ${through}. Wrote data/summary.json and data/crashes-by-zip-area.csv`);
