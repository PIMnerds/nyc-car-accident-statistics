// Step 1: save every crash record since 2019, the two maps and the neighborhood names in raw/.
//   npm run download              all years (about 225 MB)
//   npm run download -- 2026      one year again
import fs from 'node:fs';
import path from 'node:path';
import { BOROUGH_MAP, CRASHES, FIELDS, FIRST_YEAR, RAW, ZIP_MAP, ZIP_NAMES, get, query } from './nyc.mjs';

const PAGE = 50000;
fs.mkdirSync(RAW, { recursive: true });

async function downloadYear(year) {
  const file = path.join(RAW, `crashes_${year}.ndjson`);
  const part = `${file}.part`;
  fs.writeFileSync(part, '');
  let total = 0;
  for (let offset = 0; ; offset += PAGE) {
    const rows = await query(CRASHES, {
      $select: FIELDS.join(','),
      $where: `crash_date between '${year}-01-01T00:00:00' and '${year}-12-31T23:59:59'`,
      $order: 'collision_id',
      $limit: PAGE,
      $offset: offset,
    });
    const lines = rows.map((r) => {
      const values = FIELDS.map((f) => String(r[f] ?? ''));
      values[1] = values[1].slice(0, 10); // the date without its empty time
      return `${JSON.stringify(values)}\n`;
    });
    fs.appendFileSync(part, lines.join(''));
    total += rows.length;
    if (rows.length < PAGE) break;
  }
  fs.renameSync(part, file); // only a finished download takes the real name
  console.log(`${year}: ${total.toLocaleString('en-US')} crashes`);
}

async function downloadFile(url, name) {
  const file = path.join(RAW, name);
  if (fs.existsSync(file)) return;
  fs.writeFileSync(file, await (await get(url)).text());
  console.log(name);
}

await downloadFile(BOROUGH_MAP, 'boroughs.geojson');
await downloadFile(ZIP_MAP, 'modzcta.geojson');
await downloadFile(ZIP_NAMES, 'data-by-modzcta.csv');

const asked = process.argv.slice(2).map(Number);
const thisYear = new Date().getFullYear();
const years = asked.length ? asked : Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
for (const year of years) await downloadYear(year);
