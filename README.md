# New York City car accident statistics

The code that counts the crashes in The Orlow Firm's report
[New York City Car Accident Statistics](https://www.orlowlaw.com/new-york-city-car-accident-statistics),
and its results. Everything comes from [NYC Open Data](https://opendata.cityofnewyork.us/).

It reads every crash the NYPD has reported since January 2019 (889,692 through November 2026), works
out where each one happened, and counts them by ZIP code area, borough, month, hour, road,
intersection, cause and vehicle type.

## The results

- [`data/crashes-by-zip-area.csv`](data/crashes-by-zip-area.csv): crashes and people injured in each
  of the city's 177 ZIP code areas, in total and by year. Opens in any spreadsheet.
- [`data/summary.json`](data/summary.json): everything else: crashes by borough, year, month and hour,
  causes and vehicle types, roads (by borough and for the whole city), intersections, crashes with no named
  cause, and crashes where no one was hurt.

These are the counts in the published report, from records downloaded on December 16, 2026.

## Run it yourself

You need [Node.js](https://nodejs.org/) 20 or newer and about 300 MB of disk space. There is nothing else to install.

```
npm run download    # every crash record since 2019, and the maps
npm run count       # writes data/
npm run check       # do the counts add up, and do they match NYC Open Data today?
```

Records you have already downloaded can stay where they are: set `RAW_DIR` to that folder and `count` reads them from there.

The city adds and corrects records every day, so a new download gives slightly different counts.

## How it works

1. **Place.** About 28% of the records name no borough. Those crashes go to the borough their
   coordinates fall in. ZIP code areas work the other way around: coordinates first, and the ZIP code
   police recorded only when a record has none, because older records often leave the ZIP code out.
   (`src/geo.mjs`)
2. **Clean.** Street names, causes and vehicle types are typed in many ways. Different spellings of the same
   street in the same borough are merged ("Grand Conc" and "Grand Concourse", "Third Ave" and "3rd Avenue"), and
   vehicle descriptions are sorted into 11 types. "Standing Scooter", a label police used from 2025, counts as an
   e-scooter. (`src/clean.mjs`)
3. **Count.** A crash counts once for each cause and each vehicle type listed for any of its vehicles.
   Counting stops at the last complete month. (`src/count.mjs`)

How the counts are defined:

- **Roads.** A crash counts for the street police recorded it on. When they recorded a street address instead
  (27.2% of all crashes), it counts for the street in the address. Only 33 of 889,692 crashes name no street at all.
- **Borough rows.** A borough's row counts only the crashes we could place in that borough.
- **Whole roads.** A road's citywide total adds every borough it runs through and the crashes on it that could not
  be placed in any borough. A borough is listed for a road only when it holds at least 1% of the crashes placed on
  that road, so one stray map point does not put a parkway in a borough it does not reach. Crashes that could not
  be placed, on a street name that exists in more than one borough, are left out (6,756 crashes).
- **Intersections.** An intersection counts the crashes whose report names both streets. When a report gives no
  borough and no usable location, the crash counts for the corner where those two streets meet, if they meet in
  only one place in the city's crash records (11,844 crashes at 1,206 corners). Pairs that meet in two or more
  boroughs, at several places, or that are never placed stay out (5,930 crashes), so the lists do not claim to
  hold every intersection. This rule is used for intersection tables only, not for borough totals, roads or ZIP areas.
- **No named cause.** Police named no cause for any vehicle: the record says only "Unspecified" or "Does Not Apply",
  or is blank. It sits next to the cause counts, where "Unspecified" counts a crash when any one vehicle's cause
  was left unspecified.
- **No one hurt.** Crashes with no one injured and no one killed.

## Before you use the numbers

- **Do not compare crash totals before and after April 2020.** The NYPD then stopped requiring reports
  for crashes that only damage property. People injured is the better measure of the trend.
- **ZIP code areas before and after 2025.** 92% to 93% of each year's crashes could be placed from
  2019 to 2024, and 98.5% from 2025, so part of a rise in one area can come from better records.
- **Cyclists and e-bikes.** Many e-bike riders are recorded separately from cyclists from 2021, and nearly all of
  them from 2025, so a change in cyclist counts can come from the way riders are recorded.
- **Roads and intersections.** Ramps recorded under their own name, service roads, and Astoria Boulevard North and
  South are kept apart from the highway they belong to. Road totals by borough hold placed crashes only, so they are
  smaller than the whole-road totals.
- **Deaths.** The `killed` counts are the NYPD's and differ from NYC DOT's official count, which the
  report uses.

## Changes

**January 1, 2027.** The counts were corrected and the published figures now match this code again.

- Different spellings of the same street are merged within each borough.
- Crashes logged by street address are counted for the street in the address.
- Roads are also added up across boroughs, and a borough is listed for a road only when the road really runs there.
- Intersections include the crashes that name two streets but have no borough and no usable location, when the two
  streets meet at one corner.
- "No named cause" and "no one hurt" are new counts; "no one hurt" leaves out crashes where someone died.
- "Standing Scooter" is counted as an e-scooter.
- The note on cyclists and e-bikes was corrected (see "Before you use the numbers").

Borough, year, month, hour and ZIP code area counts are unchanged.

## Data

| Dataset | Used for |
|---|---|
| [Motor Vehicle Collisions - Crashes](https://data.cityofnewyork.us/Public-Safety/Motor-Vehicle-Collisions-Crashes/h9gi-nx95) | Every count |
| [Borough Boundaries](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne) | Placing crashes in a borough |
| [Modified ZIP Code Tabulation Areas](https://data.cityofnewyork.us/Health/Modified-Zip-Code-Tabulation-Areas-MODZCTA-/pri4-ifjk) | Placing crashes in a ZIP code area |
| [NYC Health, data-by-modzcta](https://github.com/nychealth/coronavirus-data) | Neighborhood names |

The code is free to use under the [MIT license](LICENSE). The results are free to use under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): credit The Orlow Firm and link to the report.
