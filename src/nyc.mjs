// Reading NYC Open Data, and where this project keeps its files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** Downloads (not committed). Set RAW_DIR to keep them somewhere else. */
export const RAW = process.env.RAW_DIR || path.join(ROOT, 'raw');
export const DATA = path.join(ROOT, 'data');

const SODA = 'https://data.cityofnewyork.us/resource';
/** Motor Vehicle Collisions - Crashes. */
export const CRASHES = 'h9gi-nx95';
/** Borough Boundaries. */
export const BOROUGH_MAP = `${SODA}/gthc-hcne.geojson`;
/** NYC Health's Modified ZIP Code Tabulation Areas. */
export const ZIP_MAP = `${SODA}/pri4-ifjk.geojson?$limit=500`;
/** NYC Health's neighborhood name and borough for each ZIP code area. */
export const ZIP_NAMES = 'https://raw.githubusercontent.com/nychealth/coronavirus-data/master/totals/data-by-modzcta.csv';

export const FIRST_YEAR = 2019;
export const BOROUGHS = ['BRONX', 'BROOKLYN', 'MANHATTAN', 'QUEENS', 'STATEN ISLAND'];

/** The fields we keep from each crash record, in the order they are saved. */
export const FIELDS = [
  'collision_id', 'crash_date', 'crash_time', 'borough', 'zip_code', 'latitude', 'longitude',
  'on_street_name', 'off_street_name', 'cross_street_name',
  'number_of_persons_injured', 'number_of_persons_killed',
  'number_of_pedestrians_injured', 'number_of_pedestrians_killed',
  'number_of_cyclist_injured', 'number_of_cyclist_killed',
  'number_of_motorist_injured', 'number_of_motorist_killed',
  'contributing_factor_vehicle_1', 'contributing_factor_vehicle_2', 'contributing_factor_vehicle_3',
  'contributing_factor_vehicle_4', 'contributing_factor_vehicle_5',
  'vehicle_type_code1', 'vehicle_type_code2', 'vehicle_type_code_3', 'vehicle_type_code_4', 'vehicle_type_code_5',
];

// A free app token from NYC Open Data makes downloads faster; everything works without one.
const TOKEN = process.env.SOCRATA_APP_TOKEN || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET with retries when the server is busy. */
export async function get(url, tries = 6) {
  for (let i = 1; ; i++) {
    let problem;
    try {
      const res = await fetch(url, { headers: TOKEN ? { 'X-App-Token': TOKEN } : {}, signal: AbortSignal.timeout(90000) });
      if (res.ok) return res;
      problem = new Error(`HTTP ${res.status} from ${url}: ${(await res.text()).slice(0, 200)}`);
      if (res.status !== 429 && res.status < 500) i = tries;
    } catch (e) {
      problem = e;
    }
    if (i >= tries) throw problem;
    await sleep(2000 * 2 ** (i - 1));
  }
}

/** One query against a dataset, in the city's SoQL query language. */
export async function query(dataset, params) {
  return (await get(`${SODA}/${dataset}.json?${new URLSearchParams(params)}`)).json();
}

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
