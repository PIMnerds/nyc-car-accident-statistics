// Step 3: do the counts add up, and does the city's own server count the same?
import path from 'node:path';
import { BOROUGHS, CRASHES, DATA, query, readJson } from './nyc.mjs';

const s = readJson(path.join(DATA, 'summary.json'));
let problems = 0;


// Every borough plus the crashes that could not be placed is the whole city, for every year and month.
for (const span of ['byYear', 'byMonth']) {
  for (const [when, city] of Object.entries(s.areas.CITYWIDE[span])) {
    for (const [measure, total] of Object.entries(city)) {
      const sum = [...BOROUGHS, 'NOT PLACED'].reduce((t, a) => t + (s.areas[a][span][when]?.[measure] ?? 0), 0);
      if (sum !== total) { problems++; console.log(`WRONG ${when} ${measure}: areas add up to ${sum}, citywide ${total}`); }
    }
  }
}
if (!problems) console.log('Boroughs and unplaced crashes add up to the citywide totals.');

// The city keeps revising its records, so a small difference means they changed after the download.
const rows = await query(CRASHES, {
  $select: 'date_extract_y(crash_date) as year, count(*) as crashes, sum(number_of_persons_injured) as injured',
  $where: `crash_date between '${s.from}T00:00:00' and '${s.through}T23:59:59'`,
  $group: 'year',
  $order: 'year',
});
for (const r of rows) {
  const ours = s.areas.CITYWIDE.byYear[r.year];
  const same = ours.crashes === Number(r.crashes) && ours.injured === Number(r.injured);
  console.log(`${r.year}: ${ours.crashes} crashes, ${ours.injured} people injured. ${same ? 'The same on NYC Open Data today.' : `On NYC Open Data today: ${r.crashes} and ${r.injured}.`}`);
}
process.exitCode = problems ? 1 : 0;
