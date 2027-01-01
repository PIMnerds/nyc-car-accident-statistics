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

// A road's crashes in each borough plus its crashes in no borough are its citywide total.
const roadsBefore = problems;
for (const r of s.wholeRoads.roads) {
  const sum = Object.values(r.crashesByBorough).reduce((t, n) => t + n, 0) + r.crashesNotPlacedInABorough;
  if (sum !== r.crashes) { problems++; console.log(`WRONG ${r.name}: boroughs and unplaced add up to ${sum}, road ${r.crashes}`); }
}
if (problems === roadsBefore) console.log('Every road adds up across its boroughs.');

// No one hurt and no named cause are parts of the whole.
const hurtFree = Object.values(s.noOneHurt.byYear).reduce((t, n) => t + n, 0);
if (hurtFree > s.crashes || s.noNamedCause.crashes > s.crashes) { problems++; console.log('WRONG no-one-hurt or no-named-cause counts exceed all crashes'); }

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
