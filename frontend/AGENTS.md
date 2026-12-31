# AGENTS.md: frontend

The frontend's reference: its structure, every page, and its commands. The rules for the whole repository
(Material, errors, colours, URL state, texts, tests) are in the root [AGENTS.md](../AGENTS.md). Keep this file in
step with behaviour (the pages above all) in the same change as the code.

## Structure

- `core/auth` — `AuthService`, `authInterceptor` (Bearer token, logout on 401), `authGuard`, `roleGuard`, `*appHasRole`
- `core/api` — one service per backend resource (`*.api.ts`), `paged-api.ts` for paged lists, the time window's
  query parameters (`window-params.ts`), error toasts and the activity bar
- `layout/shell` — the sidebar (pages grouped into *Operation* and *Network*, each with a filled Bootstrap icon from
  `shared/icons`) and the header bar with the page's title (from the route's `title`, see `core/title/page-title.ts`)
  and the hamburger menu (Settings, Users for admins, Data sources, Logout, each with an icon). On a desktop the icon at the right of the sidebar's header narrows it to its
  icons (names as tooltips; remembered in the browser; `layout/shell/sidebar.ts`). Up to 768 px wide (phones, small tablets) the sidebar is hidden to the
  left and shown over the page with the button at the left of the header bar; choosing a page, tapping beside it,
  its ‹ button or Escape hides it again. Up to 600 px the time window's presets are a dropdown, the From/To fields
  stack, and figure tiles sit two to a row.
- Theme: light by default, dark when chosen in Settings (remembered in the browser; `core/theme/theme.ts` sets
  `data-theme` on `<html>`). The tokens are at the top of `styles.scss`. Colours: two teals (`--brand` `#00a9bc` for
  marks: bars, meters, bus lanes; `--primary` `#007e91` behind white text: filled buttons, chosen toggles), and green,
  violet, rouge and amber, each an ink and a soft tint (`--green`, `--green-soft`); blue-tinted greys. Series in charts
  and maps take `SERIES_COLORS` in order (blue, orange, green, rouge, amber, violet, grey), the first ones also as
  `--blue`, `--orange` and `--green`. Type: Inter, served with the app (`@fontsource-variable/inter`), in the sizes
  `--text-xs` to `--text-figure` (`--text-chart` in charts). One radius (8 px; `--radius-sm` 4 px for badges, tags and
  swatches) and one shadow. Maps are `--map-lg` or `--map-sm` high (`.leaflet-map`, with `small` and `framed`).
- Shared classes in `styles.scss`, for what isn't a component: `.note` (small grey text), `.overline` (small capitals),
  `.loading` (faded while newer data loads), `.scroll` (wide content scrolls in its box; give it `tabindex="0"` so the
  keyboard can scroll it), `.fact-rows`, `.value-chip`, `.sign`, `.chart-tooltip`, `.small-button`, and `compact` and
  `clickable` on a table. Use these before writing a style in a page; a new kind of thing gets its class or component
  there. `npm run check:design` (`tools/check-design.mjs`, in CI) fails on a colour, text size, weight, radius,
  spacing or breakpoint outside the standards, and when `palette.ts` and the tokens differ.
- Errors: every 4xx or 5xx answer from the API (and a server that can't be reached) shows as a toast in the bottom
  right corner, with the backend's message (`core/api/error-toasts.ts`, Material's snack bar); pages never show the
  error text themselves. Toasts show one at a time, the next when the shown one closes (8 s, or its × button); the
  same error again (a polling map) only restarts the shown one's timer. `errors-as-toasts.spec.ts` opens every page
  with the API failing to check that.
- Languages: English (default), Polish, German and French, chosen in Settings from a dropdown of flags and native names,
  remembered in the browser and applied at once (Transloco). The texts are in `src/i18n/{en,pl,de,fr}.json`; English is
  built in, the others load from `/i18n/` when chosen. Templates and code translate with `t('key', params)` and
  counts with `tn('key', n)` (`core/i18n/t.ts`, plural forms per language); the `date` and `number` pipes follow the
  language (`shared/i18n/locale-pipes.ts`). `translations.spec.ts` checks every language has every text, the same
  placeholders and all its plural forms. Texts from the backend (trip notes, error details) and
  data names stay as they are.
- Users (`/users`, admins only; in the menu for admins): every user with their role and when added. New User opens
  an Angular Material dialog (raised like the login card): a name, a password typed twice and a role, each rule
  checked as you type (the backend checks the same); the new user shows at once. Delete (not on your own row) asks
  first in the same kind of dialog. Store slice `users`, registered by its lazy route.
- Loading: while a part of a page waits for its data it shows still grey shapes of what is coming, in its space
  (`shared/ui/loading.ts`: tiles, table rows, a chart, a map; without a card of their own inside a card). The one
  moving sign is the thin bar under the header, while any API request is in flight (`core/api/activity.ts`; the live
  map's polling doesn't count). Both appear after 300 ms, so quick answers don't flicker. Newer data for what is
  already shown fades it (`.loading`). No page says "Loading…" in words.
- Look: every control is Angular Material's (Material 3 theme in `src/theme.scss`, tuned to the app: the teal
  primary, blue-tinted greys, 8 px corners, compact controls; its system colours follow the tokens in `styles.scss`, so
  the dark theme carries over). Pages are built from the blocks in `shared/ui`: `app-card` (a section, with heading,
  intro and actions), `app-stat-tile` in `app-tile-grid` (figures, with an icon on a tint), `app-section-header` (a heading, note and
  actions over several cards), `app-ranked-list` (a top 10, each value with a bar: the longer, the more of what the list is called, so on Routes the
  most frequent and most regular lines have the longest), `app-entity-header` (the top of one
  route's or bus's page: its number, logo and facts), `app-table-card` around a `mat-table` (loading,
  empty text, sideways scroll), `app-legend`, `app-tag` (status labels, coloured by `tone`: danger, warning, success, accent, violet), `app-collapsible` ("How this is
  calculated", "Show as a table"), `app-loading`, `app-empty-state`, `app-page-header` and `app-filter-bar`
  (a panel of its own on a page, as `app-time-window`; plain inside a card).
- Storybook (`npm run storybook`, :6006; `@storybook/angular-vite`, telemetry off): every building block, the
  charts, the time window, the shell and several pages, with a toolbar for the theme and the language. Stories get
  their data from a mock store and fake APIs (`testing/story-providers.ts`).
- `store` — NgRx slices with functional effects, one folder each in `src/app/store/`; `stops` and `stopTimes`
  hold one server-side page each (shared helpers in `store/paged.ts`); `gtfsImport` tracks the import. Only `auth` is registered at startup; every other slice is registered by its
  page's lazy-loaded route (`*.routes.ts`), so it loads with the page. Events are in Title Case; the answer to an
  event that calls the API is that event's name with `Success` (`Load` → `Load Success`, `Load Vehicle` →
  `Load Vehicle Success`) or `Failure` (`Load Vehicle Failure`). When one event starts several calls, each result is
  `Load <Part> Success` and a failure of any of them is the event's (`Select` → `Load Detail Success`,
  `Load Performance Success`, `Select Failure`).
- `shared` — pieces several pages use: `app-time-window` (the time window and operators of every report page, see
  below), the time-series, hour-of-day and bar charts, the timeline styles, `createBaseMap` (Leaflet + OSM),
  `hostWidth` (chart width), `injectSetQuery` (merge changes into the URL's query parameters), time and delay
  formatting, and the colour palette (`cssColor` reads theme tokens).
- Time window: every page over recorded positions (Fleet, the Dashboard's recorded positions, Stop hotspots, Delay
  generation, Abnormal trips) has the same control: from/to pickers in the first row, then buttons for the last
  1 min, 5 min, 30 min, 1 h, 2 h, 12 h, 24 h, 3 days, 1 week, 1 month and all time, a dropdown of checkboxes for the
  operators where the page can filter by them (Fleet), and the page's own filters. It is kept in the URL
  (`?range=1w`, or `?from=…&to=…` in local time, and `?agency=`).
- Startup bundle: telemetry (the OpenTelemetry SDK) loads as its own chunk right after startup, and the NgRx
  devtools are only in development builds (`store-devtools.prod.ts` replaces them in production).

## Pages

- `pages` — login (a photo of BKM buses behind the form, in `public/images`), settings (theme; versions; GTFS import for admins), sources (where the data comes from; "Data sources" in the header menu), and:
- Dashboard (`/dashboard`, the start page; `/home` leads there): a warning on top while a timetable is ending (`/api/gtfs/coverage`; nothing otherwise; with the day until which it is assumed. Trips, Abnormal trips and a brigade's page opened from its operator's list say when a day shown is assumed); then
  today in four figures (running now / most at once / different vehicles seen / mean delay, of the recorded positions
  below; the operators and lines chosen on the map are named under the heading); then the live map
  (Leaflet/OSM; a `livePositions` load every 5 s, markers drawn from the store), with no title. Each bus is a pill-shaped badge with
  its line number in its kind's colour, an arrow pointing its way when the feed gives a bearing, and a ring in the
  delay's colour when over a minute late (none on time, up to a minute late, or not known). Its own filters, in the
  URL: operators (`?mapAgency=`, repeated; a multiple select of every operator ever recorded, `/api/positions/agencies`,
  so one with no bus out now is still there, shown by name: BKM, Wschód Express, Turośń Kościelna); lines
  (`?mapRoute=`, repeated; a multiple select of the chosen operators' bus lines from `/api/routes`, grouped urban
  (night lines last), suburban, regional; choosing operators drops chosen lines they don't run); delay
  (`?mapMinDelay=`: all, or over 1, 2, 5 or 10 min); and one bus, found by its number or its brigade among the buses
  reporting now (`?mapVehicle=` or `?mapBrigade=`, the field labelled "Vehicle"; it then shows it, with a button to
  clear it). Each filter is cleared in its own control; there is no reset button. The four have equal widths: one
  column on a phone, two by two in between, one row of at most 176 px each on a wide card (container queries on the
  map's card); the vehicle count and the time of the last update are on their own line above them.
  The popup shows the brigade and, folded away under it until clicked, its remaining runs today (kept open or
  folded as the popup redraws every 5 s); the city limits and centre are drawn under the buses. It
  always shows now: no time window changes it.
  Below it, the recorded positions of today's service (`/api/positions/today`: from the first bus of the timetable
  date running now, which at weekends is the night bus after midnight; it turns over when the next date's first bus
  leaves), for the operators and lines chosen on the map (`mapAgency`, `mapRoute`; none means all; its delay and
  vehicle filters don't count): no time window or filters of their own. They give the four figures above the map; below
  it, side by side on a wide screen, the lines by mean delay, a top 10 with a Most / Least toggle (only the chosen lines
  when there are any, so maybe fewer; of at least 50 reports with a delay; the least runs early first); the 5 stops
  with the longest mean dwell (on the chosen lines pooled, or on all lines); vehicles running and mean delay every
  minute (SVG line charts with a hover/keyboard tooltip and a table view); and the delay distribution in four bands
  (on time, more than 2, 5 and 10 min), folded to its title like the trackers below. Today is read every minute and
  each answer loads the figures until now; a change of the map's operators or lines loads at once. Store slices
  `livePositions` and `positionHistory`, registered by the Dashboard's lazy route. At the bottom, buses with a
  possibly faulty tracker (a tile folded to its title and count, opened with a click, with a red border while any bus
  is listed: each bus links to its page, with its no-signal trips of all it ran, the days, its lines and the latest).
  The former pages `/live-map`, `/positions` and `/delays` lead to the Dashboard. The former Line statistics page
  (`/lines`) leads to Routes, where each line's regularity is a tile.
- Routes: every line in a table of kinds of line (rows: urban, suburban, night, regional) by geometry (columns:
  radial, diameter, arcantial, tangential, feeder, and not classified for other operators' lines); a line's button
  shows its capacity class by its border's thickness and its fill (strongest for main lines, dashed for irregular
  ones), with a legend. Under it, eight tiles rank the lines, a top 10 from either end, under three headings: Service (length,
  frequency in peak and off-peak hours), Speed (peak, off-peak) and Reliability (regularity in peak hours; delay in peak
  and off-peak hours, recorded, last 28 days). Choosing a line opens its page, `/routes/route/103` (a former `?line=` link leads there too; title "Route 103", the way back is the header's chevron;
  Corridors links there too); its title says what its geometry and
  capacity class mean and links to its trips and its timetable on the operator's website. Regional lines of other
  operators aren't in the timetable: for them the map shows where their buses actually went, from every recorded
  position (each bus's reports split into runs towards one destination, and runs along the same streets grouped
  into variants: the most driven first, rare ones thin and dashed, listed with how often and when last driven), with
  the delay over the day and the buses. The map shows the base
  route thick and other variants thin and dashed in the same colour, with zone-2 stops filled. Below: length,
  scheduled travel time and speed, zone 2, the variants, charts of measured travel time, speed and delay over the
  day (each with a table view), and a timeline of the brigades with their breaks: a brigade's name opens its page for
  today, and a run opens Trips on that trip today (`?q=<brigade>&trip=<id>@<day>`, today's service day as the window;
  the timeline shows the busiest weekday's timetable, so on another day the trip may not run and the brigade's trips
  are listed instead). Depot runs are yellow and labelled everywhere, the standard end stops
  and depot-run stops are listed under the title, and a Vehicles section lists the buses and brigade changes.
  "Where buses gain or lose delay" (`delay-profile.ts`) draws one variant on a grey map in 50 m parts, blended from green
  (catching up) through grey (on schedule) to red (falling behind; `delayFlowColor` in `palette.ts`, full colour at 10 s
  per part, 45 s per leg), with the five worst parts listed (one chosen moves the map there). Its choices are in the URL:
  `variant` (base routes first), `part` (of the day) and `per=leg` (from stop to stop: the parts added up, drive and the
  halt at its end; exact parts are red at most stops, as the delay grows while a bus halts). Parts with under 10 runs, or
  a tenth of the route's usual number, are thin and dashed, and not added to a leg. Stops lie under the line, so they don't hide the colours.
  Store slice `routeDetail`, registered by its lazy route.
  Under the title: who runs the line — BKM organises, and one of three companies operates it (KPKM, KPK or KZK, its
  logo under the line number; see
  `classification/operators.yml`, from the BKM contact page) from its depot. The map draws the city limits and the
  centre lines are classified by, every depot's area (OpenStreetMap outlines in `map/depots.yml`: KPKM and KPK on
  ul. Składowa, KZK on ul. Pomocna; the operator's darker and named), and dashed yellow lines along the streets
  between the operator's depot and each place where the line's brigades start their day (the first stop of their
  first trip) or end it (the last stop of their last trip): the shortest drive from an OSRM server (the public demo
  by default, `app.map.routing` in `map/depots.yml`; only coordinates are sent; remembered while the app runs;
  straight when it can't answer). The detail API gives `operator`, `depots` and `depotLinks` (each with its `path`).
- Important corridors: two maps of every stretch between stops by its buses in peak hours (one by line width, one
  by colour in equal classes of a sequential blue), then the corridors above in a sortable table (busiest first), with each corridor's stops in an
  expandable list and its lines linking to Routes. Store slice `corridors`, registered by its lazy route.
- Fleet (`/vehicles`; `/fleet` leads there, and a former `?vehicle=7` link to the bus's page; title "Fleet Overview"):
  a card with the search by number or model and the time window; three figures (buses in use, fleet size, bus changes);
  the fleet by model, by size class (smallest first) and by make (the model name's first word), as bars of in use / in
  the fleet; the 10 most and least used buses, ranked by hours; the bus changes in a table (when, and how long in days
  and hours until the bus was back, or that it isn't yet; left out when there are none); and a bar chart of every bus's
  hours, the most used first. A
  chosen bus opens its page, `/vehicles/7` (its id; title "Vehicle 230", its number; the time window kept; the way
  back is a chevron at the left of the header), with its runs and breaks as a timeline (a row per day, or per run for a window of a day or less), its hours per
  day (days with an abnormal trip marked) and the abnormal trips it was changed on or missed. Each bus change shows
  (open at first, folds away) a time line of the bus and its replacement (a lane per bus: on the trip,
  standing still, moving off or on its way without a brigade, on the brigade), then a map of where both buses went
  over that time (the replaced one in
  orange, ringed where last seen; the one that took over in blue). Store slice `fleet`,
  registered by its lazy route.
- Stop hotspots: where buses lose time standing still away from stops (traffic lights, junctions, congestion), as
  circles on a grey map sized by the time lost, and a table of the hotspots, the most time lost first. Pick the time
  window and one line or all (kept in the URL with `?line=`). Click a row to show
  its hotspot on the map (with its spread), or a circle to find its row. Store slice `hotspots`, registered by its
  lazy route.
- Bus lanes: how long they are (OpenStreetMap against the city's figure); a map of where they are, each section
  violet when buses have a lane one way and orange both ways (on one section, or on both carriageways), with arrows
  the way each lane runs from zoom 15; how buses fare on bus lanes, on the same streets the other way and elsewhere
  (speed, weekday peak and off-peak, delay change per km); a map of the lanes coloured by speed; speed and delay
  change by weekday hour; and a sortable table of each lane (street and direction) against the same street the
  other way. Store slice `busLanes`, registered by its lazy route. Bus lanes are also drawn (a translucent violet
  band) on the live map (Dashboard) and the Routes map, and Routes says how much of the line runs on them each way.
- Delay generation: a map of every stretch between stops coloured by the delay buses gain on it (red) or recover
  (blue), both directions side by side, for the whole day or a part of it; the stretches creating and recovering
  the most delay altogether; and each line's gain per run. Click a line for, per direction, a table of its stretches
  in route order with the change by hour of the day (a heatmap with the numbers in the cells), the runs that gained
  the most (overall or on a chosen stretch) with a chart and table of how their delay built up stop by stop, and
  its brigades. Window, part of the day and line are kept in the URL (`?part=`, `?line=`). Store slice
  `delayGeneration`, registered by its lazy route.
- Brigades: every brigade of an operator (BKM by default; `?agency=`, e.g. `wschodexpress`; other operators by their short name) in rows by line, with a search by name or line.
  Choosing one opens its page, `/brigades/103-05` (a former `?brigade=` link leads there too; title "Brigade 103-05"; the way back is a chevron at the
  left of the header), with only the day (`?date=`, today's service day by default) at the top. Tiles sum the
  day up; a timeline shows every scheduled trip in turn (consecutive trips alternate blue and green, labelled with
  time, line and destination) and, under each, what actually ran: a bar per bus labelled with the bus and how late it
  set off, a dashed line from the scheduled to the actual start, parts not run hatched red, parts the bus wasn't seen on
  hatched grey, markers for a bus change, a lost trip and a detour, and outlines for trips without data or still to
  come. Hover a trip for details. Below, every trip of the day in the Trips page's list (`app-trip-list`, shared;
  `GET /api/brigades/{brigade}/day`, one request for the timeline and the list): open one for its delay, speed, halts and map (`?trip=`, `?map=1`); it is marked on the
  timeline, and choosing a trip there opens it in the list. Loaded again every minute while the brigade is out.
- City Rail (last in the sidebar, below a line): a submenu that drops down with its two pages, Current state and
  Proposal no. 1 (`/city-rail` opens the first).
- City Rail, current state (`/city-rail/current`): a map of the railways in and around the city with the
  routes in their colours and their stations, and two tables of the routes with trains per day both ways: Polregio's,
  and all (with PKP Intercity's). The route pointed at, or chosen (`?route=`), is highlighted on the map. Last, train
  or bus in the city: a table of every pair of stations in the city with the fastest train and off-peak bus journey,
  the lines taken (point at them for every ride), the faster way in green and how much longer the bus takes; each
  station's bus stops below it.
- City Rail, proposal no. 1 (`/city-rail/proposal-1`), with tabs for its three pages. Network: a map of the five
  railways in their colours (the one to Henrykowo, without passenger trains today, dashed) and their stations, each
  named on pointing at it (new ones in orange, Fasty, passed without stopping, small and grey); each railway's
  stations with their distance from Białystok (new ones, passed ones and those without trains today marked); what
  every timetable keeps to; and links to the two solutions. Solution 1, five lines from Białystok
  (`/city-rail/proposal-1/radial`), and solution 2, lines through Białystok (`.../through`): at the top, a frequency
  (`?freq=`, 1 train every 2 hours to 3 an hour) and the trains at most (`?fleet=`); choosing one decides the other
  (a frequency shows the trains it needs; a number of trains, the most frequent variant they run, the same on every
  line); it opens at 1 an hour and 10 trains (or what that needs, when more). Then the lines on the map, each
  numbered (S1, S2, ...) in its colour; a table of the lines (length, stations, average distance between them, run
  time there and back, average speed, trains a day, longest wait, trains needed, closest other train, in red
  when closer than 10 minutes); and under it the timetable of the line chosen (`?line=S2`; a row of the table or the
  line on the map chooses it), both ways, stations down and trains across (scrolling sideways), with today's Polregio
  (green) and PKP Intercity (blue) trains on its way among the line's own, `|` where a train passes, trains too close
  to another in red.
- Network coverage: for each walking distance (400, 500, 600 m), tiles with the share of the city within it of the
  nearest bus stop, with and without the woods and the Biała valley, and a map (rolls up to its title) of the area
  near a stop with the woods hatched green and the valley hatched light blue; the woods and the valley's stretches
  listed. Then the population density: one map of the districts and the villages and towns around the city on one
  scale (density outside the woods and the valley, and around the city also outside open land: fields, meadows and the
  like; those as nobody living there; places without a figure left white), and tables of the districts, the districts with large woods or valley, and the belt.
- Abnormal trips: the trips of any time window (preset windows up to 12 hours refresh every minute). Cards count the trips by outcome (click a kind to list only those), a table shows the
  lines with abnormal trips, and the trips table lists each abnormal trip with its kind, scheduled times, line and
  brigade, buses, the stops it was seen on, its delays and what happened (filter by line, or by bus). Bus changes show
  where the new bus came from and whether the old one was used again or reassigned, and how long an unused
  one stood and what it did next. Each bus change has a time line on the bus's page under
  Fleet. Each detour gets a map on a line of its own under its trip: the usual route around it in blue, the bus's
  path in orange with its reports as dots. Store slice
  `tripAnomalies`, registered by its lazy route.
- Trips: every trip scheduled in the time window (the last hour by default; preset windows up to 12 hours refresh
  every minute), 50 a page, each on one time axis shared by the list: the scheduled bar over what ran, coloured by
  the bus's delay along the way (on time, 3, 6, 10+ min), parts not run hatched red and not seen grey, where the bus
  stood still 3+ min outlined, and marks for a change of bus (⇄), a turn short of the end (↩), a lost bus (✕) and a
  detour (↷). A search box finds a bus, a brigade, a line or a destination (`?q=`). Opening a trip (`?trip=`) shows it
  on its own axis with the bus's delay and its speed over the whole trip in two charts (the delay per minute; the speed, once the trip's detail is in, from
  every report, so a halt shows as a drop to 0) (hover for the values at a
  moment), its average speed, its longest halts at stops, what happened on the way in words (`trip-facts.ts`), and links to the trip's own page and the brigade's day. Each stop is a
  tick on the scheduled bar (when due) and a dot on the delay and speed lines (where the bus passed it); hovering one
  shows its name, times and how long the bus stood there, and a guide down the charts, so it's clear between which stops delay grew or the bus stood. A Map button beside the actual bar
  (`?map=1`) shows the trip on a map: its route in grey and the bus's path over it, coloured by its delay the same
  way (hover a stretch for the time, bus and delay), its stops (hover one for its name, when it was due and when
  the bus passed it, and how long it stood there), and where it set off and was last seen. Store slice `tripRuns`, registered by
  its lazy route. Its time lines are pure functions in `trip-layout.ts`. The former timetable list of trips is gone;
  Routes links a line's trips here (`/trips?q=103`).
- One trip (`/trips/:day/:brigade/:trip`, `trip-page.ts`; title "Trip of brigade 103-05"): the trip from
  `/api/trip-runs/{date}/{brigade}/{tripId}`, what it is (line, destination, day and times, brigade, buses, outcome),
  its charts and map (shown unless `?map=0`) and what happened, as an opened trip on Trips. Its way back leads to the
  brigade's day with the trip open there. Linked from an opened trip, from Abnormal trips (a trip's stops, when it
  has a brigade) and from a bus's abnormal trips (the departure).
- Line labels everywhere (Routes, its map and table, Corridors, Stop times, Abnormal trips, Delay generation,
  Brigades, a bus's page, Trips, the live map) take their kind's colour: indigo urban, green suburban,
  blue regional, near-black night lines (`--line-*` in `styles.scss`; `RouteBadge` and `RouteKinds` in `shared/route-kind`, which
  ask `/api/routes` once and classify a route not in the timetable by its name).
- Timetable pages (read-only): Stop times of a trip; Stops (search, zone) → departure board of a stop. Filters and the page number live in the URL, so every view can be
  linked and the back button works.

## Commands

In `frontend/`:

```bash
npm start        # dev server with API proxy
npm test         # Vitest unit tests
npm run test:coverage   # once, with coverage of all of src/app (report in coverage/frontend/index.html);
                        # fails below the thresholds in angular.json (test options)
npm run build
npm run storybook       # Storybook on :6006
npm run check:design    # colours, sizes, radii and spacing keep to the standards in src/styles.scss
npm run test:stories    # every story in Chromium, in both themes: no errors or accessibility violations
npm run test:visual     # the same in the pinned Playwright image (Docker), comparing each story's picture in
                        # both themes with __screenshots__; `-- --update` rewrites them after a change of look
```

`test:visual` is paused (off in CI too) while the look changes a lot: don't run it or update its pictures until it
is turned back on.
