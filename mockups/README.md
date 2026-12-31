# SPP/APR report mock-ups

Interactive mock-ups of the IDEA Part B and Part C SPP/APR reports as they would
look inside ADAPT, for sharing the vision with stakeholders. The charts are the
packages in this repository; the ADAPT menu, breadcrumb, Share button, and footer
around them are drawn here (`shared/`). Only the report works: the rest of ADAPT
answers with a short notice.

From the repository root:

| Command | Action |
| --- | --- |
| `npm run mockup:dev` | Serve at `localhost:4333/spp-apr-part-b/` and `/spp-apr-part-c/`. |
| `npm run mockup:build` | Build `dist/mockups/spp-apr-part-b.html` and `spp-apr-part-c.html`. |
| `npm run mockup:typecheck` | Typecheck the sources (after a build). |
| `npm run browser:mockups` | Browser and accessibility checks (after a build). |

## Sharing

Each built page is one HTML file with everything inside. Send the file, or use
the deployed site: `/reports/spp-apr/` and `/reports/spp-apr-part-c/`. Share
links keep the reader's indicator, measure, age, and display settings (Part C:
display settings only),
but only for the deployed copy; a link to a file works on one computer.

Part B follows the December 2026 measure selector requirements: one measure at a
time, with every section below the selector showing that measure (and age, when a
state sets targets by age).

Part B Indicator 6 opens on one target for all ages. The other ways a state can
set targets have no control on the page; open them with a link:

- `?indicator=6&setup=by-age`: a target for each age (Minnesota, FFY 2024)
- `?indicator=6&measure=6C&setup=range`: a 6C target range (made-up ranges)
- `?indicator=6&measure=6C&setup=range-by-age`: a 6C range for each age (made-up ranges)
- `?indicator=6&measure=6C&setup=no-target`: no 6C target or baseline (made-up counts)

## Data

Styles, status badges, and chart setup for both reports are in `shared/`.
Part B content is in `spp-apr-part-b/data.ts`; Part C content is in its
`index.html` and `main.ts`. Values for Part B Indicators 5 and 6 come from the
December 2026 report mock-ups and have not been checked against the published
SPP/APRs. The footer and data notes say the data is illustrative. Keep that until
the numbers are confirmed.

"Example State" stands in for a state whose name is unconfirmed, in both reports.
The source mock-ups say Hawaii, but the Part B Indicator 6 values match an APR
page that describes an Arkansas program. The Part C source has not been checked.
