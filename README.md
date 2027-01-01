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
- [`data/summary.json`](data/summary.json): everything else.

These are the counts in the published report, from records downloaded on December 16, 2026.

## Run it yourself

You need [Node.js](https://nodejs.org/) 20 or newer and about 300 MB of disk space. There is nothing else to install.

```
npm run download    # every crash record since 2019, and the maps
npm run count       # writes data/
npm run check       # do the counts add up, and do they match NYC Open Data today?
```

The city adds and corrects records every day, so a new download gives slightly different counts.

## How it works

1. **Place.** About 28% of the records name no borough. Those crashes go to the borough their
   coordinates fall in. ZIP code areas work the other way around: coordinates first, and the ZIP code
   police recorded only when a record has none, because older records often leave the ZIP code out.
   (`src/geo.mjs`)
2. **Clean.** Street names, causes and vehicle types are typed in many ways. "AVE" and "AVENUE" become
   one street, and vehicle descriptions are sorted into 11 types. (`src/clean.mjs`)
3. **Count.** A crash counts once for each cause and each vehicle type listed for any of its vehicles.
   Counting stops at the last complete month. (`src/count.mjs`)

## Before you use the numbers

- **Do not compare crash totals before and after April 2020.** The NYPD then stopped requiring reports
  for crashes that only damage property. People injured is the better measure of the trend.
- **ZIP code areas before and after 2025.** 92% to 93% of each year's crashes could be placed from
  2019 to 2024, and 98.5% from 2025, so part of a rise in one area can come from better records.
- **Cyclists.** From 2025 the NYPD records most e-bike riders separately from cyclists.
- **Deaths.** The `killed` counts are the NYPD's and differ from NYC DOT's official count, which the
  report uses.

## Data

| Dataset | Used for |
|---|---|
| [Motor Vehicle Collisions - Crashes](https://data.cityofnewyork.us/Public-Safety/Motor-Vehicle-Collisions-Crashes/h9gi-nx95) | Every count |
| [Borough Boundaries](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne) | Placing crashes in a borough |
| [Modified ZIP Code Tabulation Areas](https://data.cityofnewyork.us/Health/Modified-Zip-Code-Tabulation-Areas-MODZCTA-/pri4-ifjk) | Placing crashes in a ZIP code area |
| [NYC Health, data-by-modzcta](https://github.com/nychealth/coronavirus-data) | Neighborhood names |

The code is free to use under the [MIT license](LICENSE). The results are free to use under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): credit The Orlow Firm and link to the report.
