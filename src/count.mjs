// Step 2: place, clean and count the downloaded crashes. Writes data/.
import fs from 'node:fs';
import path from 'node:path';
import { CLASS_LABEL, NO_CAUSE, addressStreet, classifyVehicle, factorKey, learnStreets, normStreet } from './clean.mjs';
import { makeLocator, polysFrom, validCoord } from './geo.mjs';
import { BOROUGHS, DATA, FIRST_YEAR, RAW, readJson } from './nyc.mjs';

/** The map's own polygon for places with no ZIP code (parks and similar). */
const NO_ZIP = '99999';
const MEASURES = ['crashes', 'injuryCrashes', 'injured', 'killed', 'pedestriansInjured', 'cyclistsInjured', 'pedestriansKilled'];

// ---------------------------------------------------------------- whole roads
// A borough's row holds only the crashes placed in that borough. A road's citywide total adds every borough it
// runs through and the crashes on it that could not be placed in any borough:
//   - highways, parkways, bridges and tunnels run through every borough they have crashes in;
//   - the streets listed in RUNS_ACROSS run on across the line between the boroughs named;
//   - every other street counts in one borough only (Park Avenue in Manhattan, the Bronx and Brooklyn are three streets).
// A crash with no borough on an ordinary street counts for it when 98% or more of the placed crashes on that name are
// on one road; the rest are left out and counted in crashesOnSharedNamesWithNoBorough.
const HIGHWAY_RE = /EXPRESSWAY|PARKWAY|HIGHWAY|THRUWAY|TURNPIKE|FREEWAY|FDR DRIVE|BRIDGE|TUNNEL/;
const RUNS_ACROSS = {
  BROADWAY: ['MANHATTAN', 'BRONX'], '3 AVENUE': ['MANHATTAN', 'BRONX'],
  // Each name's Brooklyn and Queens crashes meet at the borough line (checked by coordinates).
  ...Object.fromEntries(['ATLANTIC AVENUE', 'LINDEN BOULEVARD', 'JAMAICA AVENUE', 'MYRTLE AVENUE', 'METROPOLITAN AVENUE', 'LIBERTY AVENUE', 'FLUSHING AVENUE', 'PITKIN AVENUE', 'SUTTER AVENUE', 'GREENPOINT AVENUE',
    'SAINT NICHOLAS AVENUE', 'DE KALB AVENUE', 'GATES AVENUE', 'CYPRESS AVENUE', 'WYCKOFF AVENUE', 'MADISON STREET', 'GREENE AVENUE', 'BLEECKER STREET', 'IRVING AVENUE', 'PUTNAM AVENUE', 'GLENMORE AVENUE', 'WILLOUGHBY AVENUE',
    'JEFFERSON AVENUE', 'DECATUR STREET', 'HANCOCK STREET', 'LINDEN STREET', 'HARMAN STREET', 'ELDERT LANE', 'GROVE STREET', 'TROUTMAN STREET', 'STANHOPE STREET', 'HIMROD STREET', 'MENAHAN STREET', 'PALMETTO STREET', 'STARR STREET', 'WEIRFIELD STREET'].map((n) => [n, ['BROOKLYN', 'QUEENS']])),
};
const wholeRoadKey = (road, area) => (HIGHWAY_RE.test(road) ? road : RUNS_ACROSS[road]?.includes(area) ? `${road}|${RUNS_ACROSS[road].join('+')}` : `${road}|${area}`);
/** A road lists a borough only when that borough holds at least 1% of its placed crashes: a stray map point does not put the Brooklyn-Queens Expressway in the Bronx. */
const BOROUGH_MIN_SHARE = 0.01;
const NOT_PLACED = 'NOT PLACED';

// ---------------------------------------------------------------- corners
// A crash with no borough and no usable location, on two named streets, counts for the corner where those two streets
// meet when they meet, among the placed crashes, in exactly one borough and at one place. A pair whose placed points are
// not at one place (fewer than half within 250 metres of their middle) is two or more junctions of the same two roads, so
// its crashes cannot be given to a corner. Only intersection tables use this: borough totals, roads and ZIP areas do not.
const metersApart = (la1, lo1, la2, lo2) => Math.hypot((la1 - la2) * 111132, (lo1 - lo2) * 111320 * Math.cos((la1 * Math.PI) / 180));
function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** The share (in percent, one decimal) of a corner's placed points within 250 metres of their middle. */
function shareNearMiddle(it) {
  const mlat = median(it.lat), mlng = median(it.lng);
  const near = it.lat.filter((la, i) => metersApart(la, it.lng[i], mlat, mlng) <= 250).length;
  return Math.round((near / it.lat.length) * 1000) / 10;
}
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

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

// Street spellings are merged using every record, so the most used spelling in a borough is known before counting.
learnStreets((function* () { for (const file of files) for (const r of readCrashes(file)) yield r; })());

const seen = new Set();
const areas = Object.fromEntries(['CITYWIDE', ...BOROUGHS, NOT_PLACED].map((a) => [a, { byYear: {}, byMonth: {} }]));
/** [Sunday..Saturday][hour] */
const byHour = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ crashes: 0, injured: 0, killed: 0 })));
const causes = new Map();
const causeSpelling = new Map();
const vehicles = Object.fromEntries(Object.values(CLASS_LABEL).map((label) => [label, newCount()]));
/** `${borough or NOT PLACED}|${road}` -> count. The road is the street police recorded, or the street of the address. */
const roads = new Map();
/** `${borough}|${street}|${street}` -> a corner with its counts and the points of its placed crashes. */
const intersections = new Map();
/** Corners of crashes with no borough and no usable location, by pair of streets. */
const unplacedCorners = new Map();
/** Crashes where police named no cause for any vehicle, and crashes where no one was hurt. */
const noNamedCause = { crashes: 0, crashes2025: 0, pedestrianCrashes: 0 };
const noOneHurt = {};
const addressStats = { crashesLoggedByAddress: 0, noStreetAtAll: 0, crashesWithTwoStreets: 0 };

for (const file of files) {
  for (const r of readCrashes(file)) {
    const [id, date, time, boroughField, zipField, latText, lngText, onStreet, addressText, crossStreet] = r;
    if (date < `${FIRST_YEAR}-01-01` || date > through || seen.has(id)) continue;
    seen.add(id);
    const crash = {
      crashes: 1,
      injuryCrashes: int(r[10]) > 0 ? 1 : 0,
      injured: int(r[10]),
      killed: int(r[11]),
      pedestriansInjured: int(r[12]),
      cyclistsInjured: int(r[14]),
      pedestriansKilled: int(r[13]),
    };
    const lat = parseFloat(latText), lng = parseFloat(lngText);
    const located = validCoord(lat, lng);
    const point = `${latText},${lngText}`;

    // Borough: what police recorded; without it, where the coordinates fall.
    const recorded = boroughField.trim().toUpperCase();
    const borough = BOROUGHS.includes(recorded) ? recorded : (located && boroughOf(lat, lng, point).b) || NOT_PLACED;
    const placed = borough !== NOT_PLACED;
    const year = date.slice(0, 4);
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

    // No named cause: every vehicle's cause is Unspecified, Does Not Apply or blank.
    if (![...crashCauses].some((k) => !NO_CAUSE.has(k))) {
      noNamedCause.crashes++;
      if (year === '2025') noNamedCause.crashes2025++;
      if (crash.pedestriansInjured + crash.pedestriansKilled > 0) noNamedCause.pedestrianCrashes++;
    }
    // No one hurt: no one injured and no one killed.
    if (crash.injured + crash.killed === 0) noOneHurt[year] = (noOneHurt[year] ?? 0) + 1;

    // Roads are counted inside a borough, because many street names repeat across the city; a crash with no borough is
    // kept under NOT PLACED and added to its road in the citywide table. The street is the one police recorded or, when
    // they recorded an address instead, the street in the address.
    const where = placed ? borough : '';
    const on = normStreet(onStreet.trim(), where), cross = normStreet(crossStreet, where);
    const road = normStreet(onStreet.trim() || addressStreet(addressText), where);
    if (!on) {
      addressStats.crashesLoggedByAddress++;
      if (!road) addressStats.noStreetAtAll++;
    }
    if (road) add(at(roads, `${borough}|${road}`), crash);

    // Intersections use the two street fields only. A crash with no borough and a location outside the city is left out.
    if (on && cross && on !== cross) {
      addressStats.crashesWithTwoStreets++;
      if (placed || !located) {
        const [a, b] = on < cross ? [on, cross] : [cross, on];
        const map = placed ? intersections : unplacedCorners, key = placed ? `${borough}|${a}|${b}` : `${a}|${b}`;
        let corner = map.get(key);
        if (!corner) map.set(key, (corner = { borough: placed ? borough : '', a, b, count: newCount(), lat: [], lng: [], added: 0 }));
        add(corner.count, crash);
        if (located) { corner.lat.push(lat); corner.lng.push(lng); }
      }
    }
  }
  console.log(file);
}

// Corners: crashes with no borough and no usable location join the corner of their two streets (see the top of this file).
const corners = { crashesAdded: 0, crashesNotPlaced: 0, pairsAdded: 0, addedByBorough: {} };
for (const [key, u] of unplacedCorners) {
  const homes = BOROUGHS.map((b) => intersections.get(`${b}|${key}`)).filter(Boolean);
  const scattered = homes.length === 1 && homes[0].lat.length > 0 && shareNearMiddle(homes[0]) < 50;
  if (homes.length === 1 && !scattered) {
    add(homes[0].count, u.count);
    homes[0].added = u.count.crashes;
    corners.crashesAdded += u.count.crashes;
    corners.pairsAdded++;
    corners.addedByBorough[homes[0].borough] = (corners.addedByBorough[homes[0].borough] ?? 0) + u.count.crashes;
  } else corners.crashesNotPlaced += u.count.crashes;
}

// Whole roads: every borough a road runs through, plus the crashes on it that could not be placed in a borough.
const roadEntries = [...roads].map(([k, count]) => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1), count]; });
const homeOf = new Map(); // an ordinary street name -> the one road that holds 98% or more of its placed crashes
{
  const by = new Map();
  for (const [area, road, count] of roadEntries) {
    if (area === NOT_PLACED || HIGHWAY_RE.test(road)) continue;
    const m = by.get(road) ?? by.set(road, new Map()).get(road);
    const w = wholeRoadKey(road, area);
    m.set(w, (m.get(w) ?? 0) + count.crashes);
  }
  for (const [road, m] of by) {
    const total = [...m.values()].reduce((x, y) => x + y, 0);
    const [w, n] = [...m].sort((x, y) => y[1] - x[1])[0];
    if (n / total >= 0.98) homeOf.set(road, w);
  }
}
const wholeRoadMap = new Map();
for (const [area, road, count] of roadEntries) {
  const key = area === NOT_PLACED && !HIGHWAY_RE.test(road) ? homeOf.get(road) ?? `${road}|${NOT_PLACED}` : wholeRoadKey(road, area);
  const e = wholeRoadMap.get(key) ?? { name: road, count: newCount(), by: {} };
  add(e.count, count);
  e.by[area] = (e.by[area] ?? 0) + count.crashes;
  wholeRoadMap.set(key, e);
}
const wholeRoads = [...wholeRoadMap.values()].map((e) => {
  const placedCrashes = BOROUGHS.reduce((t, b) => t + (e.by[b] ?? 0), 0);
  return {
    name: e.name,
    boroughs: BOROUGHS.filter((b) => e.by[b] && e.by[b] >= BOROUGH_MIN_SHARE * placedCrashes),
    ...e.count,
    crashesByBorough: Object.fromEntries(BOROUGHS.filter((b) => e.by[b]).map((b) => [b, e.by[b]])),
    crashesNotPlacedInABorough: e.by[NOT_PLACED] ?? 0,
  };
});
const roadIsPlaced = (r) => r.boroughs.length > 0 || HIGHWAY_RE.test(r.name);
const roadsLeftOut = wholeRoads.filter((r) => !roadIsPlaced(r)).reduce((t, r) => t + r.crashes, 0);

// ---------------------------------------------------------------- results
const byName = (x, y) => (x.name < y.name ? -1 : 1);
/** The 50 roads with the most crashes in each borough (only the crashes placed in that borough). */
const topRoads = () => Object.fromEntries(BOROUGHS.map((b) => [b,
  roadEntries.filter(([area]) => area === b).map(([, name, count]) => ({ name, ...count }))
    .sort((x, y) => y.crashes - x.crashes || y.injured - x.injured || byName(x, y)).slice(0, 50),
]));
/** Corners as rows: the two streets as one name, the counts, and how many of the crashes were placed by their street names. */
const cornerRow = (c) => ({ name: `${c.a} & ${c.b}`, borough: c.borough, ...c.count, crashesPlacedByStreetNames: c.added });
/** The 50 corners with the most crashes in each borough. */
const topIntersections = () => Object.fromEntries(BOROUGHS.map((b) => [b,
  [...intersections.values()].filter((c) => c.borough === b).sort((x, y) => y.count.crashes - x.count.crashes || y.count.injured - x.count.injured || byName(cornerRow(x), cornerRow(y))).slice(0, 50).map(cornerRow),
]));
/** The 50 corners of the whole city that lead on one count. */
const citywide = (score) => [...intersections.values()].map((c) => ({ c, s: score(c.count) })).filter((x) => x.s > 0)
  .sort((x, y) => y.s - x.s || y.c.count.injured - x.c.count.injured || (x.c.a + x.c.b < y.c.a + y.c.b ? -1 : 1)).slice(0, 50).map((x) => cornerRow(x.c));
const mostUsed = (spellings) => [...spellings].sort((a, b) => b[1] - a[1])[0][0];

const summary = {
  source: 'NYPD Motor Vehicle Collisions - Crashes, NYC Open Data h9gi-nx95',
  from: `${FIRST_YEAR}-01-01`,
  through,
  crashes: seen.size,
  areas,
  byHour: { layout: '[weekday, 0 = Sunday][hour, 0 to 23]', grid: byHour },
  causes: Object.fromEntries([...causes].sort((a, b) => b[1].crashes - a[1].crashes).map(([k, count]) => [/^invalid/.test(k) ? k : mostUsed(causeSpelling.get(k)), count])),
  noNamedCause: { note: 'Crashes where police named no cause for any vehicle: every cause field says Unspecified or Does Not Apply, or is blank.', ...noNamedCause },
  noOneHurt: { note: 'Crashes with no one injured and no one killed, by year.', byYear: noOneHurt },
  vehicles,
  roads: topRoads(),
  wholeRoads: {
    note: 'Roads added up over the whole city, 50 with the most crashes. A road lists a borough only when it holds at least 1% of the crashes placed on it.',
    crashesOnSharedNamesWithNoBorough: roadsLeftOut,
    roads: wholeRoads.filter(roadIsPlaced).sort((x, y) => y.crashes - x.crashes || y.injured - x.injured || byName(x, y)).slice(0, 50),
  },
  intersections: topIntersections(),
  wholeCityIntersections: {
    byCrashes: citywide((n) => n.crashes),
    byInjured: citywide((n) => n.injured),
    byPedestriansInjuredOrKilled: citywide((n) => n.pedestriansInjured + n.pedestriansKilled),
  },
  method: {
    crashesLoggedByAddressPct: pct(addressStats.crashesLoggedByAddress, seen.size),
    crashesWithNoReadableStreet: addressStats.noStreetAtAll,
    crashesWithTwoStreetsPct: pct(addressStats.crashesWithTwoStreets, seen.size),
    cornerCrashesPlacedByStreetNames: corners.crashesAdded,
    cornerPairsPlacedByStreetNames: corners.pairsAdded,
    cornerCrashesPlacedByStreetNamesByBorough: corners.addedByBorough,
    cornerCrashesNotPlaced: corners.crashesNotPlaced,
  },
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
