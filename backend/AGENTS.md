# AGENTS.md: backend

The backend's reference: settings, API, data, timetable import, the recorder and tests. The rules for the whole
repository are in the root [AGENTS.md](../AGENTS.md). Keep this file in step with behaviour (the API section above
all) in the same change as the code.

## Settings

| Setting | Env var | Default |
|---|---|---|
| JDBC URL | `DB_URL` | `jdbc:postgresql://localhost:5432/transit` |
| DB user / password | `DB_USER` / `DB_PASSWORD` | `transit` / `transit` |
| No background writes (assumed timetable days, vehicle classes), for the server's database from home (`bootRun -Pdb=prod`, which also connects read-only and turns off Flyway, warm-up, day summaries and the refresh crons) | `app.read-only` | `false` |
| JWT signing secret (≥ 32 bytes) | `JWT_SECRET` | dev-only value |
| JWT lifetime | `JWT_EXPIRATION_MINUTES` | `480` |
| CORS origins | `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` |
| zbiorkom.live API base URL | `ZBIORKOM_BASE_URL` | `https://api.zbiorkom.live/api6-open` |
| Białystok bounding box (`minLon,minLat,maxLon,maxLat`) | `ZBIORKOM_BIALYSTOK_BBOX` | `22.45,52.88,23.48,53.44` |
| Białystok GTFS feed (zip) | `GTFS_BIALYSTOK_URL` | `https://komunikacja.bialystok.pl/cms/File/download/gtfs/google_transit.zip` |
| transit-recorder address (Live map) | `RECORDER_URL` | `http://localhost:8081` |
| Password of the recorder's database role | `RECORDER_DB_PASSWORD` | `transit_recorder` |
| Raw snapshot archive folder | `RECORDING_ARCHIVE_DIR` | `data/raw` (inside `backend/`, git-ignored) |
| Password of the read-only `grafana_reader` DB user | `GRAFANA_DB_PASSWORD` | `grafana_reader` (set the same value for docker compose) |

## API

Interactive docs: Swagger UI at http://localhost:8080/swagger-ui.html, OpenAPI JSON at `/v3/api-docs`. To try
the secured endpoints, call `POST /api/auth/login`, copy the `token`, click **Authorize** and paste it. Set
`API_DOCS_ENABLED=false` to turn both off (e.g. in production).

Access rules: reads need ADMIN or GUEST; writes need ADMIN.

- `GET /api/version` → `{backend, recorder}`, each `{version, released}`: the versions running (`recorder` null when it doesn't answer)
- `POST /api/auth/login` `{username, password}` → `{token, username, role}`; `GET /api/auth/me`. A token stops
  working at once when its user is deleted.
- Users (admins only): `GET /api/users` (`{username, role, createdAt}`, by name), `POST /api/users`
  `{username, password, role}` → 201 (a name of 3–20 characters, no spaces, not starting with a digit, not taken in
  any case, else 400 or 409; a password of at least 10 characters of at least two kinds: lowercase, uppercase,
  digits, others; the role `ADMIN` or `GUEST`), `DELETE /api/users/{username}` → 204 (not your own account: 400).
- Timetable rows for the Stops and Stop times pages, a page at a time (`?page=&size=`, 50 by default, trains left
  out): `GET /api/stops?q=&zoneId=` (by name; `q` is text in the name or code) and
  `GET /api/stop-times?tripId=&stopId=` (a trip's calls in order, a stop's by departure). The timetable can't be
  edited through the API: the next import would replace it anyway.
- Position history (recorded time series), each with a window `from`/`to` (ISO-8601, `to` exclusive, at most a year;
  see *Time windows* below), optional `route`s (lines) and `agency`s (operators, e.g. `BKM`), each repeatable (all
  when left out; `PositionFilter`). The Dashboard asks for today's service with the live map's operators and lines:
  A position without a next stop has no delay (`Reports.delaySql`, here and in every other report and on the live map):
  the feed doesn't know the bus's trip then, and gives 0.
  - `GET /api/positions/fleet` — per bucket of polls: vehicles running (average per poll), the most at once,
    reports and mean delay. Buckets are 10 s (one poll) for windows up to an hour, 1 minute up to 24 h, and
    coarser beyond, keeping ≤ 1,500 points. The totals separate *running now* (latest poll) and *most at once* (peak poll) from *different
    vehicles seen*. The last is always larger, because vehicles start and end their runs during the window.
  - `GET /api/positions/delays` — vehicles and reports per delay band: on time (under 2 min late, or early), 2–5,
    5–10, and 10 min or more. A vehicle counts in every band it was in.
  - `GET /api/positions/routes` — routes recorded in the window, each with its reports' mean delay
    (`meanDelaySeconds`, outliers over 30 min left out) and how many reports that is over (`delaySamples`).
  - `GET /api/positions/dwell` — the 5 stops with the longest mean dwell in the window, of at least 20
    visits (`{stop, meanSeconds, visits}`). A visit is a bus's consecutive report pairs (`Reports.pairs`) within
    50 m of a stop along its route (the route's first and last stops left out): measured as a trip's stop is in its
    detail (`trips/Dwell`), passing without halting counts 0, halts over 10 min are breaks and left out. One route's
    stops; for several, each stop's visits on them pooled (all routes, or the chosen operators', when none is chosen). Per hour, route and stop, worked out
    per service day and stored (`stop-dwell`); the last week at startup.
  - `GET /api/positions/agencies` — the operators on the feed, BKM first, for the operator filter.
  - `GET /api/positions/today` — today's service (`ServicePeriod`): `{day, from, end}`, the timetable date running
    now, from its first bus's departure to its last bus's planned arrival (trains left out). Weekend night buses
    are on their date's timetable from 00:10, so they start it; the day turns over when the next date's first bus
    leaves. Without a timetable for yesterday or today, 03:00 to 03:00. Other reports keep the fixed 03:00 day.
- `GET /api/routes/stats` — per route, from the regular weekday timetable: length (main route, km), average speed,
  interval, regularity (coefficient of variation of the gaps between
  departures, graded A–F as in TCQSM) and vehicles in peak (06:30–08:30, 15:00–17:00) and off-peak
  (08:30–15:00, 17:00–20:00) hours, the same periods as on every timetable page; and, recorded, each route's mean
  delay in peak and off-peak hours on weekdays of the last `delayDays` (28) days (`peakDelaySeconds`,
  `offPeakDelaySeconds`; from the hourly `route_delay_hourly` aggregate, an hour counting in the part of the day its
  middle falls in). Routes ranks the routes by these and shows each route's regularity; the definitions are on the
  Routes page.
- **Time windows.** Every report over recorded positions (position history, Fleet, hotspots, delay generation,
  abnormal trips) takes `from` and `to` (ISO-8601 instants, `to` exclusive). Both are optional: `to` defaults to now,
  and without `from` the window starts at the first recorded position (*all time*). `from` after `to` is a 400.
  Answers for the same window are kept for a minute or two (two requests for one window at once compute it once).
  Service days that are over are computed once and kept for 92 days; a window that cuts a day takes from the whole
  day what starts inside it, so its edges round to what the report counts in: a standstill or run where it starts,
  a bus-lane half hour, a Fleet hour. The running day is read in pieces: what is finished is kept, and each refresh
  reads only from the oldest standstill, run or bucket still going on, giving what reading the whole day gives (the
  whole day is read again if positions are stored late in the part kept, e.g. after a database outage). Abnormal
  trips, Trips and brigades keep the running day's reports in memory the same way.
  Days that are over are also stored in the database (table `day_summary`, about 2 MB a day: standstills, delay runs,
  bus-lane half hours, Fleet hours and trip outcomes), so a restart reads them instead of the positions. They are
  worked out one at a time. A stored day is worked out again when the report's logic or the bus
  lanes change, or when positions of it turn up later (checked every night at 06:30). Trip outcomes also need the
  timetable, whose imports drop past trips: a stored day's outcomes stay when some of its trips are gone, and newly
  learnt brigades don't change them. An import changes them only for a day it still covers with other trips, once that
  day's recorded trips are built again (below). The other reports can always be worked out again from the
  positions; **don't empty the table by hand**, old days' trip outcomes would be lost. Nothing is stored with less than
  5 GB free on the backend's disk, with a table over 1 GB, or with `DAY_SUMMARIES_ENABLED=false`.
- **Recorded trips** (`trips/RecordedTrips`, tables `recorded_trip`, `recorded_trip_shape`, `recorded_trip_day`):
  every scheduled trip of a service day, built once from the positions (`TripBuilder`, the same code the live answers
  use) and kept with what Trips, a trip's detail, a brigade's day and Abnormal trips show: its outcome (as Abnormal
  trips judges it), what ran (`run`, as `/api/trip-runs` gives it), its stops with when a bus passed each, its route
  shape (shared between trips, by hash) and every report of its buses while it ran (`path`, the `TripPath` codec:
  deltas as varints, coordinates in millionths of a degree, so exactly what the feed gave; about 9 bytes a report).
  Summary columns for SQL: buses, first and last seen, start, end and largest delay, average speed, distance (GPS
  jumps left out), report count; and those of `TripStats`, for statistics over many trips: `direction` (the
  timetable's; null for feeds without; the one in `run` is relative to the brigade's first trip), `from_stop` (first
  seen heading to) and `to_stop` (last passed or reached), `actual_departure`, `actual_arrival` (first seen within
  150 m of the last stop, never estimated) and `actual_seconds` (seen at both ends only), `scheduled_seconds`,
  `delay_gain` (end less start, generated), `min_delay`, `standing_seconds` and the part of it over 50 m from every
  stop, `standing_away_seconds`, `dwell_seconds` and `dwell_stops` (of the stops where it is known; steps under 7 km/h,
  so not comparable with standing), `max_gap_s` (long: badly recorded), `stop_delay`, `stop_dwell` and `stop_passed`
  (arrays in stop order; the last in seconds from the scheduled departure), `vehicle_changed` and `detoured` (also when
  `kind` names another problem; null: not judged, or no route shape). Null is not known, never 0. Trips dropped by an
  import before they were built with these rules have only `delay_gain`. A value gets a column when SQL filters,
  groups or averages by it; the rest stays in JSON. About 4,000 trips and 20 MB a day.
  - A stop's passing time is spread between the two reports of a bus around it (`data/StopPasses`, also used by
    Routes' run tracker): halfway for one stop, by distance along the stops for several; not known across a gap of
    over 3 min. The last stop is passed when a bus heading there is first seen
    within 150 m of it (`TripMatching.arrived`), else not known.
  - A day that is over is built whole 3 hours into the next (`app.recorded-trips.build-cron`, hourly; also at startup,
    newest day first, back to the first recording), and again when its positions change (checked every night,
    `app.recorded-trips.check-cron`) or its rules do (`TripBuilder.LOGIC`, kept per trip and per day: raise it when a
    rule changes; trips kept with older rules are worked out live, or shown as kept when the timetable lacks them). A
    day that fails to build is logged and tried again an hour later; the others are built all the same. A weekday takes
    about 30 s. An import drops past trips from the timetable: a day it no longer covers keeps its trips as they were
    kept, and Trips and a brigade's day list those (`trips/DayTrips`; of such a day a timetable starting the next date
    still has the trips after midnight: left out). A built day it still covers, with other trips, times or stops' places
    (the city's feed gives its trips new ids), is forgotten after the import (`RecordedTrips.compare`) and built again
    by the hourly run: the feed's kept trips (`recorded_trip.feed`) make way for the new ones, also in `day_summary`.
    The running day's are dropped at once and kept anew. `gtfs_feed_import.trips_compared_at` says which import was
    compared last: one cut short is done at the next start or hourly run. A day with trips judged before but never kept
    (from before recorded trips) takes its outcomes from `day_summary` (`complete = false`).
  - The running day's trips are kept once they are due to have ended an hour ago and their buses' last report on them is
    10 min old (`app.recorded-trips.settled-every`, every 5 min; not while days are built or compared), from the reports
    in memory; the whole day is built again once it is over.
  - Answers read kept trips first and work out only the rest: `/api/trip-runs` (list and detail), a brigade's day and
    Abnormal trips for a whole built day. With `app.recorded-trips.enabled=false` (the database tests' default)
    nothing is kept or read; with `app.read-only` nothing is built.
- `DELETE /api/admin/day-summaries?from=&to=&report=` (admin): drops stored days (service days, both included) of one
  report (`hotspots`, `delay-generation`, `bus-lanes`, `fleet`, `trip-outcomes`) or of all, to work them out again (trip outcomes are kept until they have been). Recorded trips aren't dropped by it.
- Routes (`{route}` is the route's GTFS id, e.g. `103`):
  - `GET /api/routes` — all routes in numeric order, with their subtype, `geometry` and `capacityClass` (see
    *Vehicle and line classes*): the timetable's, and the routes only seen on the live feed (other operators' regional
    routes, 400–499 and 700), which have no `id` and no classes. Pages colour route labels by the subtype. The routes
    only seen live come from the hourly delay aggregate (`route_delay_hourly`), far quicker to read than the positions.
    `agency`: the operator the route's buses have on the live feed, from its timetable's feed settings (`BKM`,
    `WSCHODEXPRESS`, `TUROSN`); null for trains and for routes only seen live. The live map's line filter uses it.
  - `GET /api/routes/{route}/detail` — the route's `id` (for its trips), its `geometry` and `capacityClass`, and `url` (its timetable on the operator's
    website); from the weekday timetable: every variant (direction and shape, with its route
    shape, stops, length, trips and scheduled travel times; the most frequent one per direction is the base route,
    the others are longer, shorter or depot runs) with its scheduled travel times and average speeds, the base
    route's length, travel time and speed, the part in fare zone 2 on the base route and longer variants (stops
    and km; the stretch crossing the border counts half), every brigade (first departure, last arrival, runs and
    breaks of 30 min or more), the standard end stops, and the depot runs with their stops. Standard end stops are
    where a brigade starts its next run within 30 min; end stops less than 500 m from each other (e.g. arrival and
    departure platforms) are one, named after the stop where runs end. Depot-run stops are grouped the same way. A depot run starts or ends elsewhere, as a brigade's first or
    last run or next to a break of 30 min or more. A long wait at a standard end stop is a break.
  - `GET /api/routes/{route}/performance` — from recorded positions on weekdays: travel time and average speed of full
    runs by departure hour (min, max, mean, median), per route pattern (base route, each longer variant; both
    directions), and average delay per 15 minutes.
    Also, from all recorded days, the buses that served the route: days per bus, the most used bus per brigade, and
    brigades that changed bus during a day. A stop counts as passed midway between the two
    reports that bracket it (one a minute), so single runs are accurate to about ±30 s.
  - `GET /api/routes/{route}/delay-profile` — where along the route buses gain or lose delay (`trips/DelayProfile`,
    `trips/DelayProfiles`): per variant of today's timetable that was driven, its shape cut into segments of about 50 m,
    each with its runs and their mean change in delay (seconds, positive: falling behind) for the whole day and each
    part of it (`DelayGeneration.BANDS`), and its stops with the segment they are in. Over every service day that is
    over, weekends too. The feed's delay changes about every 10 s, between stops too; the change between two reports
    (at most 60 s apart) is spread over the way between them, a halt goes to the segment it was in. Left out: trips
    with a detour, reports over 50 m off the route, waiting before the first stop (without a known departure: until
    30 m from where the bus was first seen) and after the last.
    - Kept in `route_delay_profile` (per service day, route, shape and part of the day: runs and summed changes, in
      tenths of a second, as arrays over the segments; about 1,000 rows and 1.5 MB a weekday), worked out from the
      recorded trips, never from the positions. `DelayProfiles.update` (hourly at :50, `app.delay-profiles.cron`, and at
      startup) works out each day whose recorded trips were built since (`route_delay_profile_day.source_built_at`) or
      with older rules (`DelayProfile.LOGIC`: raise it when one changes), about 2 s a day, one route
      at a time so pages waiting for `DaySummaries.compute` get their turn: new days, days built again and
      old ones alike. Emptying both tables is safe: they fill again. Not with `app.read-only`.
    - An import may redraw a route, often by a metre, which gives its shape another hash. Runs on a former shape are
      carried over on reading to the variant most like it, where both go the same way (25 m, `DelayProfile.on`), when
      that is at least half of the longer one.
- `GET /api/corridors` — important corridors from the weekday timetable, built in three steps: (1) for each set of
  2+ lines, the longest stretch of at least 4 consecutive stops they all run along; (2) a shorter one inside a longer
  one is dropped unless it carries at least 1.5× the buses; (3) the rest are joined end to end where the way on
  doesn't fork (all continuations lead to the same next stop). No corridor passes the same stop (name) twice. Both
  directions are one row when at least half the lines run back between the same ends or along half the same stops.
  For each: stops, all lines and those running all of it, length, and buses, interval and regularity (CV of the
  gaps, graded A–F) in peak (06:30–08:30, 15:00–17:00) and off-peak (08:30–15:00, 17:00–20:00) hours, measured per
  stretch between stops and averaged along the corridor by length. Busiest first.
  Also every stretch between two consecutive stops (both directions together) with its peak and all-day buses and
  its route shape, for the maps. Computed in the background at startup and cached per timetable.
- `GET /api/gtfs/coverage` — until when each timetable runs: its last day with trips, days left, and whether it is
  ending (5 days or fewer left, ended, or not loaded), and its assumed days (see the feeds below). Also logged as a warning every night at 05:00.
- `GET /api/gtfs/feeds` — every feed that can be imported (`bialystok` first) with its last import: when, the
  download's size and its fingerprint.
- `POST /api/gtfs/{feed}/import` (admin) — downloads a GTFS timetable and loads it: `bialystok` (the city's) or
  another operator's feed from `app.gtfs.extra` (`pksnova-500`, `wschodexpress`, `turosn-koscielna`, `rail`); see below.
  A download the same as the feed's last import is not imported again: the answer says `unchanged: true`.
- `GET /api/zbiorkom/bialystok/positions` — live Białystok vehicle positions from [zbiorkom.live](https://zbiorkom.live),
  used by the live map: transit-recorder's latest snapshot (at most 10 s old), or straight from zbiorkom.live when the
  recorder doesn't answer. Vehicles seen for the first time are added to the vehicle table (number, type, agency,
  model; the backend adds its class, capacity and operating company within 5 minutes). The agency `default` is stored as `BKM`, and GTFS type codes become names
  (`3` → `BUS`). Each position carries its route's `subtype` (the stored one, else from the name, for other operators'
  routes). If zbiorkom.live fails or times out, the endpoint returns 502.
- `GET /api/fleet?from=&to=[&agency=BKM&agency=…]` — Fleet, from recorded positions: buses in use and in the fleet
  (every bus ever seen on the feed) and per model, per size class (`classes`) and per make (`makes`), the 10 most and least used (hours in service and lines), every
  bus's hours (unused ones with 0), and the bus changes (`busChanges`: buses replaced midway through a trip and not
  used again that day, as on Abnormal trips) with when they served a line again and how many hours that took (`hoursOut`). `agency`
  (repeatable) limits everything to those operators' buses; `agencies` lists every operator of the fleet. The last
  month is computed at startup in the background.
- `GET /api/fleet/vehicles/{id}?from=&to=` — one bus: its runs (consecutive reports on one route, brigade and headsign)
  and breaks of 30 min or more per service day, hours per day, and the abnormal trips it was involved in (trips it
  was changed on, each with its short `note` and `timeline` as on Abnormal trips and the `paths` of both buses over
  that time from their recorded positions, and its brigade's trips it missed); each with its `tripId`, for the
  trip's own page.
- `GET /api/fleet/vehicles/{id}/info` — one bus: its number, model, class and companies (the title of its page).
- `GET /api/hotspots?from=&to=[&route=21]` — Stop hotspots: where buses of the timetable's lines stand
  still away from stops. A standstill is two or more reports in a row within 10 m (up to 5 min; longer ones are
  layovers or breakdowns); those within 50 m of a stop or 150 m of a terminal are left out. The rest are clustered
  with DBSCAN (25 m, at least 5 standstills, 3 different buses) into hotspots, the most time lost first, each with
  its standstills, buses, typical and long wait, the directions buses were heading, the busiest hour and the lines.
  Per-day figures are over the days with recordings. Service days that are over are read once and kept; the last
  month is read at startup in the background. Cached for 2 minutes.
- `GET /api/city-rail` — City Rail: the railways (OpenStreetMap, `places/osm/railways.json`) and a route from Białystok to
  each end of the network (`app.city-rail`: Łapy, Knyszyn, Czarna Białostocka, Lewickie). A route has every train whose
  track leads past its end, wherever it runs beyond and whether it calls there (`CityRailService`): its stations, and
  for Polregio (`polregio`) and together with PKP Intercity (`all`) the destinations and the trains from and to
  Białystok on the next weekday, Saturday and Sunday of the timetable that are no public holiday. A through train is
  on both its routes.
- `GET /api/city-rail/comparison` — train against bus between the railway stations in the city limits (Białystok,
  Bacieczki, Starosielce, Zielone Wzgórza, Nowe Miasto, Stadion): for every pair, the fastest Polregio journey leaving
  at any time and the fastest bus journey (every bus timetable) leaving off-peak (08:30–15:00, 17:00–20:00), both on
  the weekday the trains are counted on, with up to two changes (`rail/RailBusComparison`, `JourneyPlanner`: a
  round-based search, as RAPTOR). A station's bus stops are the nearest one and those at most 200 m further. Changing
  trains takes 3 minutes; changing buses 1 minute, plus the walk to another stop up to 300 m away (4.5 km/h, a fifth
  longer than straight). Worked out in the background at startup and after each import (some seconds), then kept for
  the day.
- `GET /api/city-rail/proposal` — City Rail proposal no. 1 (`rail/proposal/`: `CityRailProposal` puts together
  `ProposalNetwork`, `TrainPaths`, `RunTimeModel`, `ProposalScheduler`, `ProposalTimetables` and
  `ProposalStore`; the trains of the day from `data/RailTrains`): city
  trains on the five railways from Białystok, ending at Niewodnica, Dobrzyniewo Duże, Lewickie, Wasilków and Henrykowo
  (the railway to Henrykowo through Białystok Fabryczny has no passenger trains today), calling at every station but
  Fasty (passed without stopping), nine new ones included (`places/osm/city-rail-proposal.json`). Two solutions:
  `radial`, five routes from Białystok; `through`, Wasilków–Juchnowiec Dolny and Dobrzyniewo Duże–Henrykowo through Białystok
  (standing 2 minutes there) and Białystok–Niewodnica. Each is timetabled at four frequencies (`variants`:
  `1tp2h`, `1tph`, `2tph`, `3tph`: at least one train every two hours, or 1, 2 or 3 an hour, each way, from about
  05:00 to 23:00) around the trains (Polregio and PKP Intercity, calling or passing; passing times from their track,
  between their calls) of the weekday the trains are counted on, with the trains (`vehicles`) all its routes need. This
  answer has the railways, the rules and each frequency's trains; a frequency's routes come one at a time from
  `GET /api/city-rail/proposal/{solution}/{frequency}` (404 for none such).
  Every train keeps at least 10 minutes from any other train going the same way on the same railway at every station
  (without catching up between stations; trains the other way aren't counted), and stands at least 5 minutes at its
  ends. Each way, every minute of the period is tried as the route's pattern, moving trains that would come too close
  as little as it takes; where no time keeps clear of all, the least close is taken and the train is marked; then the
  patterns needing the fewest vehicles win. Run times: Polregio's medians between the stations its trains call at,
  shared out by distance where a new station lies between, plus the time lost braking and starting there (minus it at
  Fasty); to Henrykowo, from the distance at up to 80 km/h, starting and braking at 0.6 m/s², scaled as Polregio's
  times compare elsewhere; whole minutes. New stations have Polregio's dwell at Białystok Starosielce (1 minute). Per
  route: stations with distances, track, length, average distance between the stations it calls at, run times, trains
  a day, the longest interval, trains needed, the shortest and longest time its trains stand at an end, the closest any of its trains comes to another, and its timetable both
  ways (`out`, `back`): its own trains (`kind` `city`) and, in order among them, today's Polregio (`PR`) and PKP
  Intercity (`IC`) trains on the part of its way they run on (`label`: number and name; `|` where a train passes,
  null where it isn't on the route). An analysis of the timetable as it is, not a live view: worked out once, in the
  background at startup, and stored in `city_rail_proposal_variant`; worked out again only when the network file or
  `CityRailProposal.MODEL` changes (or, while none is stored, after the trains' timetable is imported).
- `GET /api/bus-lanes` — the city's bus lanes from OpenStreetMap (`places/osm/bus-lanes.json`): each street section
  with how many lanes run each way and whether buses have a lane the other way too (on the section or the other
  carriageway), the sections grouped by street and direction, the length of bus lane (24.8 km) and the city's own
  figure (24 km, January 2025) for comparison.
  `POST /api/bus-lanes/refresh` (admin) fetches them again from Overpass (servers tried in turn; on failure the lanes
  stay as they are), only until the next restart: nothing is saved or refreshed by itself. To update the file in the
  repository, see `map/bus-lanes.yml`.
- `GET /api/bus-lanes/report?from=&to=` — speeds and delays on bus lanes and elsewhere: each pair of consecutive
  reports of a bus (5–90 s apart, timetable lines, inside the city, layovers at termini left out) counts as on a bus
  lane when its middle is within 15 m of one and the bus heads its way (45°); within 30 m of a lane running the other
  way (and no lane its own way) it is on the same street in the direction without a lane. Speed (stops included),
  weekday peak and off-peak speed, peak slowdown, and delay gained per km (within a trip) on lanes, the same streets
  the other way, and elsewhere; by weekday hour; and per stretch (street and direction) with the other way's figures.
  Service days that are over are read once and kept; the last week is read at startup. Cached for 2 minutes.
  Route details (`/api/routes/{route}/detail`) give `busLanes`: how much of each direction's main route runs on bus
  lanes, with those parts.
- `GET /api/delay-generation?from=&to=` — Delay generation: how much delay buses gain (or recover)
  between consecutive stops, on the timetable's lines. A passage is a report whose next stop moved on by one; the
  feed's delay then is the delay on leaving the stop just passed, and the change between two consecutive stops is the
  delay generated there (the drive and the dwell at the second stop). Reports that skip a stop, and delays over
  30 minutes, are left out. Every directed stretch measured at least 5 times (all lines together) with its buses
  and average change for the whole day and per part of it (before 06:30, morning peak, midday, afternoon peak,
  evening, after 20:00), and each line's gain per run (first stop to last, runs of 5 stops or more) with its worst
  stretch. Feed stop names are matched to the timetable's by name (without the stop code and "NŻ") and the nearest
  position. Service days that are over are read once and kept; the last month is read at startup in the
  background. Cached for 2 minutes. Per-day figures are over the days with runs of the line's operator, without days
  with under 5% of its busiest day's (hardly recorded).
- `GET /api/delay-generation/routes/{route}?from=&to=` — one route: per headsign, its stretches in route order with
  the average, median and 90th percentile change, the share of buses gaining a minute or more, the delay on leaving,
  and the average by hour of the day; its brigades by delay gained per run; and example runs (the most delay gained
  overall, and on each stretch) with the time and delay on leaving every stop.
- `GET /api/trip-anomalies?from=&to=` — Abnormal trips: every trip of the timetable
  scheduled to run in the window (for any part of it), judged against the recorded positions. A report belongs to
  the trip of its brigade and line scheduled to leave the report's next stop closest to the report's time minus its
  delay (within 20 min; the headsign only breaks ties, as the feed's don't always read as the timetable's); blank
  brigades are taken from the same bus's neighbouring reports. A report whose delay is over half an hour (no use for
  placing it) stays on the trip of the same bus's report up to 5 min before, when line, brigade and headsign are the
  same: a bus standing mid-trip, its delay growing, would otherwise look like it started the brigade's next trip. Outcomes: run in full (first seen heading to one of
  the first 3 stops, last to one of the last 2), detour (3 reports in a row over 150 m from the route shape),
  bus changed (run in full by two buses of the brigade, each reporting 3+ times on it, one after the other: the
  first past the first 3 stops and at least 200 m along, the second further than the first got; it took over at the
  same place within 300 m or heading to the same or next stop; a change on a partial trip is in its note;
  each change says where the replacement came from, and whether the replaced bus was used again that day: moving
  500 m away and reporting a brigade for 10 minutes, else it's not used again (`not-used`) — then how long it stood where
  it stopped and whether it went silent, moved off (how far) or still stands there. On a detour, `detourPath` (the bus's reports off the route, with three either side) and `detourRoute` (the
  usual route within 600 m of it), for a map. Each change has a time line per bus (`timeline`: running, standing,
  moving off, on its way without the brigade, on the brigade)),
  short-turned (the bus, reporting all along, joined midway, or left the trip more than 3 stops before the end and
  didn't drive on to it; within the last 3 stops only when it turned onto its brigade's next trip, 3 min or more less
  late there, and wasn't seen near the last stop afterwards: the feed often moves a bus on to its next trip two or
  three stops early, and buses go off to the depot from there), no signal (it stopped
  reporting partway but was back for its brigade's next trip), lost (it stopped reporting midway and didn't come
  back within 15 min), missed (not run while the brigade ran other trips; with where the brigade's bus was instead)
  and cancelled (no bus on the brigade all day). Trips during gaps in recording (3+ minutes without any report)
  aren't judged; nor are trips not seen, or seen only in part, while the feed told nothing of their operator's trips for
  3+ minutes (`Reports.silentMinutes`: most of its reports without a next stop, as for BKM all of 24 December 2026); trips are judged as soon as it's clear what the bus did. Counts overall and per line, and the
  abnormal trips (the latest 2000) with brigade, buses, stops seen, delays and a note. The `note` is one to three
  short phrases (`trips/AnomalyNotes`), `{key, params}`, e.g. "Lost at stop 8/25" or "Bus 230 → 412 at stop 4/5 ·
  230 not used again": the page writes them in the reader's language from `tripNotes.<key>` in its
  translations (`shared/i18n/phrases.ts`), separated by dots. Each finished
  service day is judged once; the running day again after a minute. The last month is judged at startup in the background.
- `GET /api/trip-anomalies/faulty-trackers` — buses whose tracker probably fails: over the last 7 days, no-signal
  trips on 3 days or more, 5 trips or more, and at least 10% of the trips the bus ran (fewer is chance). Each with its
  no-signal and all trips, days, lines and the latest one. Worked out again every 10 minutes. Lines that ran out of
  the recording area before it was enlarged show up here until those days are a week old.
- `GET /api/trip-runs?from=&to=&q=&page=` — Trips: every trip of the timetable scheduled to run (for any part) in the
  window, in departure order, 50 a page; of a window longer than 24 h, its last 24 h (`shownFrom`). Each with its
  outcome as on Abnormal trips, what ran as on the brigade's day (each bus's part, from which stop to which, when),
  the bus's delay and speed about every minute while it ran (speed averaged over the minute; over 100 km/h is a GPS
  jump), and where it stood still on the way for 3 min or more (within 40 m; not waiting at the first stop or
  arrived at the last), with how much later it was afterwards, and its average speed (the way its buses drove over the time
  it took, stops and waits included; gaps over 3 min and GPS jumps left out). `q` finds a bus by its number (the trips it ran), a
  brigade or a line (exactly), or part of a destination. The outcomes are Abnormal trips' when it has the day
  current; else the page's brigades are judged on their own, from the day's reports of their buses. Kept trips
  (*Recorded trips* above) are read as kept.
- `GET /api/trip-runs/{date}/{brigade}/{tripId}` — one trip in detail, asked for when it is opened and on its own page:
  the trip as the list gives it (`run`), every report of
  its buses while they ran it (about every 10 s) with its delay and speed — 0 when the bus stood still (moved under
  5 m, or 0.4 m/s over a longer interval: GPS jitter), else the average over 15 s either side; none for a bus's first
  report, after a 2 min gap or across a GPS jump — the trip's route shape, and its stops with where they are, when
  each was due and when a bus passed it (spread between its reports around the stop, with the delay then; see
  *Recorded trips*), and how long a bus halted within
  50 m of each (the stop's pole is often across a junction from where buses halt): its steps
  there under 7 km/h, as reports come every 10 s, longer than a short halt (to about 10 s), each step at
  the nearest stop only; 0 when every step there was
  12 km/h or more; null when that can't be told. 404 when the brigade
  has no such trip that day.
- `GET /api/brigades?date=&agency=` — the brigades of an operator (default: the city's, BKM) on a service day (default:
  today's): each with all its lines (a brigade with any trip of the agency is listed), trip count and first and last
  times, plus every operator: the city's agency (`BKM`), and each other operator's feed as one (`wschodexpress`).
  Other operators' brigades are learnt from the recordings (see below).
- `GET /api/brigades/{brigade}/day?date=` — a brigade's day (today's without `date`), its trips in departure order,
  each as in the Trips list (`/api/trip-runs`), and a summary: each trip as scheduled with what actually ran (a part per
  bus, from the first to the last stop it was seen heading to, timed by its reports: from leaving the
  first stop, or first seen further on, to arriving within 150 m of the last, or last seen), the parts not run (lost,
  missed, cancelled, turned short, skipped at a bus change) or not seen (the bus stopped reporting), its outcome as on
  Abnormal trips, and a summary (trips run in full, left on time between 1 min early and 3 min late, median start
  delay, buses).
- `GET /api/brigades/{brigade}/schedule` — a brigade's runs on the service day (03:00–03:00 Warsaw time) that `at`
  falls in (ISO instant, default now) from the timetable: line, headsign, first and last stop, scheduled departure
  and arrival. Brigades are named as on the live feed (`103-05`); the timetable's is the trip id's prefix. Used by
  the popups of the live map.
- `GET /api/boundaries` — Białystok's city limits and city centre (Osiedle Centrum) as closed rings of
  `[lat, lon]`, read by `domain/CityBoundaries` from `places/osm/bialystok.json` (OpenStreetMap relations 2910925 and
  4091287; © OpenStreetMap contributors, ODbL). Drawn on the live map and the other maps.
- `GET /api/network-coverage` — how much of the city lies within each walking distance of the nearest stop of the
  city's lines (400, 500 and 600 m, `map/network-coverage.yml`), of all of it and of the part outside its woods and
  the uninhabited valley of the river Biała; the woods and the valley; and each district, and each village and town
  reaching within 5 km of the city limits, with its area, residents, density (also outside its woods and the valley)
  and share near a stop. Areas are measured on a 10 m grid (20 m over the
  belt). Worked out again when the timetable's stops change.

## Reference data about places

Borders, woods, bus lanes and residents are data, not code: `backend/src/main/resources/places/`, described file by
file in its [README](backend/src/main/resources/places/README.md). The OpenStreetMap shapes are generated by the
scripts in `tools/geo/`; the residents (`places/population/*.csv`) are edited by hand, each figure with its date and
source. A file of the same path in `./config/places/` where the backend runs overrides the built-in one.

## Vehicle and line classes

Configured in three YAML files, not in code: `backend/src/main/resources/classification/vehicles.yml`, `routes.yml`
and `operators.yml`
(each explains its rules at the top). A copy in `./config/classification/` where the backend runs overrides the
built-in one without rebuilding; restart to apply. A company's lines are listed under `routes:`; an override still
using the old `lines:` stops the backend at startup, naming the company.

- **Vehicle class** (`vehicle.vehicle_class`): `mini` (under 8 m), `midi` (8 to 10.5 m), `maxi` (12 to 14.9 m),
  `mega` (15 m and more) or `double_decker` (`DD` in the model name). A model's length comes from its entry in
  `vehicles.yml` (the first whose pattern is found in the model name), else from the name ("Urbino 15", "10.6M").
  Lengths between 10.5 and 11 m count as midi, 11 to 12 m as maxi. Each entry may give the **capacity**
  (passengers, seated + standing), with its source: manufacturer or registration figures, which differ between
  operators' configurations; models without a reliable figure have none. Applied at startup and to every newly
  registered bus; a capacity entered by hand is kept when the model has none.
- **Line geometry** (`route.geometry`, the configured operators' lines only, i.e. BKM): from the line's main route
  shape and the city centre as set in `routes.yml` (the core around Rynek Kościuszki, Lipowa, Sienkiewicza and the
  Palace, up to al. Piłsudskiego; smaller than Osiedle Centrum: the intersections around Wzgórze św. Rocha, Poleska
  and Bohaterów Monte Cassino aren't the centre; a line passing within 100 m of it goes through it): `radial` (an end
  in the centre or at the railway station, a central terminus), `diameter` (through the centre, ends at least 143°
  apart seen from it), `arcantial` (through the centre, ends 30°–143° apart), `tangential` (not through the centre,
  swinging at least 60° round it, e.g. line 23) or `feeder` (not through the centre, ends on the same side); `overrides` for lines the
  measures get wrong (line 26: a diameter).
- **Operating company** (`route.operating_agency`): KPKM, KPK or KZK, from `classification/operators.yml` (BKM is
  the organiser, `route.agency`); stored when lines are classified.
- **A bus's operating company** (`vehicle.operating_agency`): for BKM's buses KPKM, KPK or KZK, by the bus's number
  (`vehicles` in `classification/operators.yml`; null for a number in no range); for others their agency. Stored with
  the vehicle class, at startup and for every newly registered bus. `operatingAgency` in
  `/api/fleet`; a bus's page shows the company's logo next to its number (`frontend/public/images/operators`).
- **Line capacity** (`route.capacity_class`; not for night lines, which get a geometry only — `skip-subtypes`): from
  the weekday departures (lines without weekday service: the service they run most) and the share of the line's recorded reports made by MEGA buses over the last 28 days, per day type. Ordered rules:
  `main` (MEGA every day, peak headway under 15 min), `primary` (MEGA on some weekday runs, under 20 min), `secondary`
  (average headway under 60 min), `tertiary` (at least 8 trips per direction with fairly even gaps), else
  `irregular`.
- Lines are classified at startup (in the background), after every timetable import and nightly at 03:30. Per-line
  `overrides` in `routes.yml` set a class outright.

## Timetable (GTFS) import

`POST /api/gtfs/bialystok/import`, or **Settings → Timetable data** in the app (admins only; one Import button per
feed, with its last import), downloads the feed and loads agency, routes, stops, trips, stop times, calendar dates and
shapes. It takes about 30 s, mostly inserting the ~384k stop times.

Each import keeps a fingerprint of what it loaded (`gtfs_feed_import`, migration V24; `gtfs/ImportedFeeds`): SHA-256
of the files the import reads, by name and content, and of the part of the feed it takes (`only`). When a download has
the same fingerprint as the feed's last import, and the feed's trips are still loaded, nothing is imported and nothing
is worked out again. Other files (such as `feed_info.txt`) and the zip's own dates don't count, so a feed packed again
with the same timetable is the same.

- The tables follow GTFS (migration V7). Each row keeps its feed id in `gtfs_id`; times stay as GTFS `HH:MM:SS` and can
  go past 24:00 for trips after midnight. Route colours are stored as `#RRGGBB`.
- Everything happens in one transaction: the app keeps showing the old timetable until the new one is complete, and a
  broken feed changes nothing (422). If the download fails the answer is 502; a second import while one runs gets 409.
- Agencies, routes, stops and trips are updated in place by `gtfs_id`, so their database ids stay the same across
  imports (and links to them keep working). Stop times, calendar dates and shape points are replaced.
- Each route has a `subtype`: `urban`, `suburban` (numbers from 100 up), `night_urban` (N1, N2, …) or `regional`
  (400–499 and 700, or set by hand). New routes get it from their name (`RouteSubtype.classify`, migrations V10, V12
  and V13); an
  import keeps the subtype of existing routes, so a manual change stays.
- Rows that point at a route, trip or stop that isn't in the feed are skipped and counted in the response. Files the
  app doesn't load (e.g. `feed_info.txt`) are listed as ignored.
- Code: `gtfs/GtfsImporter` (generic loader: files are streamed from the zip into temporary tables with PostgreSQL
  `COPY`, then merged with SQL) and `gtfs/GtfsFeedService` (download + import of each feed).

**The city's timetable** is looked for once a day (`trips/CityTimetableRefresh`, `app.gtfs.city-refresh-cron`: from
07:50, every hour until it worked; `-` never) and imported when it changed. Not while a day that is over still waits to
have its trips recorded, or to have them built again as its positions changed (its trips would be lost: a warning says
how many wait), nor when the new one has no service today (published ahead). A day at least 3 days back whose build
failed 3 times in a row no longer holds it back (an error in the log names it). An import by hand (Settings) checks
neither.

**Other operators' lines** (`app.gtfs.extra` in `application.yml`): each feed is loaded into its own share of the
timetable. Every timetable row has a `feed` column (`bialystok` for the city's, else the key below) and keeps its ids
as the feed gives them; feeds reuse each other's ids (stop `536`, service `319`, agency `1`), so ids are unique per
feed and the import looks them up within the feed. An import replaces only that feed's rows (the city's import leaves
the others alone too). Imported with `POST /api/gtfs/<key>/import` and again every night at 04:50
(`extra-refresh-cron`), as these feeds cover about two weeks at a time (the city's: see above). When no newer one is published, a feed is
continued after its last day, up to a week ahead and for at most eight weeks: each day gets the services of the same
weekday in its last known week. These days are marked as assumed (`assumed_timetable_day`) and an import that has them
replaces them. Public holidays (Christmas Eve included) get the last known Sunday's services.

- **Shared stops:** these feeds give a city stop their own id and BKM's id as its code (Wschód Express's stop `536`,
  code `305`, is BKM's al. Piłsudskiego/Rzeka Biała, `305`). A stop whose code is a BKM stop id within 60 m of it is
  BKM's stop: the line's trips stop there and no copy is loaded. Re-importing BKM's timetable keeps its stops (and
  their database ids); a BKM stop that leaves its timetable takes the other feeds' stop times there with it until
  their next import.
- `pksnova-500`: **PKS Nova line 500** (Białystok D.A. ⇄ Supraśl), `https://files.girlc.at/gtfs/pks_nova_suprasl.zip`
  (Transitland `f-u92~pks~nova~suprasl`). Agency "PKS NOVA S.A.", route `500`, a suburban line (from its number),
  about 50 trips a weekday; 15 of its 40 stops are BKM's. It isn't on the live feed (zbiorkom.live), so nothing is
  recorded for it.
- `wschodexpress`: **Wschód Express**, regional lines 400–476 run for the gminas Dobrzyniewo Duże, Zabłudów,
  Trzcianne and Krypno (five agencies), `https://files.girlc.at/gtfs/wschod_express.zip`; 98 of its 574 stops are
  BKM's. Its buses are on the live feed as `WSCHODEXPRESS`.
- `turosn-koscielna`: **Turośń Kościelna line 700**, `https://files.girlc.at/gtfs/turosn_koscielna.zip`; 7 of its 60
  stops are BKM's. Its buses are on the live feed as `TUROSN`.
- The three above are unofficial feeds generated from Time4Bus (CC0). `agency` in each feed's settings names the operator
  its buses have on the live feed, so a line's recorded runs (travel times, delays on the Routes page) are its own.
- On the Routes page such a line shows like the city's (map, variants, termini, bus lanes, zone 2, travel times),
  run by its own operator, at `/routes/route/<number>` (a city line wins if a feed ever had the same route id). What
  the feed doesn't have is said rather than guessed: without brigades there are no brigades or depot runs; trips
  without a direction get one from where they start; stops without a fare zone are zone 1 inside the city limits and
  2 outside. Its timetable is the weekday the line has the most trips (its feed has a service per date). Line classes
  (geometry, capacity) and Network coverage are the city's lines only. On Brigades each feed is one operator (key: the feed,
  e.g. `wschodexpress`, shown by its short name; Wschód Express's five agencies are the municipalities ordering its
  lines, and one bus runs lines of two of them; a former `wschodexpress-1` link opens it), and a feed whose buses aren't on the live feed (no `agency`: PKS
  Nova) is left out of Abnormal trips, as nothing can be recorded for it. The Stops page shows each stop's timetable.
- `rail`: **Polregio and PKP Intercity trains around Białystok**, from `https://mkuran.pl/gtfs/polish_trains.zip` (36 MB,
  every train in Poland for about a month; data of PKP Polskie Linie Kolejowe S.A., put into GTFS by Mikołaj
  Kuranowski). `only` in its settings keeps every trip of some agencies (`PR`, `IC`) calling at one of some stations
  (those of the City Rail network), with its whole run: about 440 trips, the train number as `trip.short_name`,
  platform and track in the stop's id. A station a train passes without a call has no time. For the City Rail page
  only: Routes, Stops, Stop times, Brigades, Delay generation, Stop hotspots and Abnormal trips leave its rows
  (`TimetableFeed.RAIL`) out. An import replaces the timetable; past days' trains aren't kept.
- **Brigades learnt from the recordings** (`brigades/RecordedBrigades`, `BrigadeLearning`): these feeds name no
  brigades (no block ids), but their buses report brigade numbers on the live feed. The numbers repeat from line to
  line ("1" on line 400 and "1" on line 414 are different buses), and a bus runs some lines together under one number
  (414, 415 and 416). So a brigade is a number on a group of lines (the lines one bus ran under it on some day,
  joined), named after the group's first line: `414-1`, `451-20`, `700-T1`. Each recorded report is matched to its
  line's trip by time (as Abnormal trips does), and a trip was run that day by the bus and number with most reports on
  it (3 at least). The feeds give every date its own trips, so what is learnt is the brigade of a *run* (the line's
  trip between two stops at a time of day, on a weekday, Saturday or Sunday): the brigade that ran it on most of the
  last 28 days. Every trip of that run, also on the dates ahead, belongs to it (`trip_brigade`); each live number on a
  line has its brigade (`recorded_brigade_line`), so reports are read with the timetable's brigades. Learnt again
  every night (`app.recorded-brigades.refresh-cron`), after a feed's import and at startup. With them these lines
  have brigades as the city's have: on Brigades (a brigade's day, scheduled and run), Abnormal trips, and the line's
  brigades and depot runs on Routes. A run never seen run (e.g. Wschód Express lines 404, 468–470, which no bus
  reports) has no brigade; the live map's brigade popups still name the live number.

## Vehicle position history (time series)

Every 10 seconds, all day and night (the night lines run 00:10–04:06 on weekend nights), **transit-recorder** polls the zbiorkom.live Białystok feed and
stores every vehicle's position in `position_sample`, a TimescaleDB hypertable. It also keeps the raw response,
gzipped, in the archive (`backend/data/raw/zbiorkom-bialystok/YYYY/MM/DD/<UTC time>.json.gz`).

### The recorder (transit-recorder)

The feed only ever gives current positions, so any moment nothing polls it is lost for good. Polling therefore runs in
its own small app, `backend/recorder` (Spring Boot, JDBC only, no schema of its own), not in the backend: restarting or
deploying the backend loses nothing.

- **Each poll:** fetch the response; archive it first, as received; then register vehicles seen for the first time
  and store the positions. A report seen twice (same vehicle and feed timestamp) is stored once.
- **Database down:** the archived response is listed in the spool (`backend/data/spool/pending`) and stored once the
  database is back (every 30 s and at startup), oldest first. Nothing is lost while the recorder itself runs.
- **Live map:** the backend takes the recorder's latest snapshot (`GET http://localhost:8081/live/bialystok/positions`,
  `RECORDER_URL`), adds each line's kind and serves it. When the recorder doesn't answer within 2 s, or its snapshot is
  over a minute old, the backend asks zbiorkom.live itself. Outside recording hours the recorder fetches on demand (at
  most every 10 s, not stored).
- **Database access:** it logs in as `transit_recorder` (migration V16: add vehicles and positions, read them back),
  password `RECORDER_DB_PASSWORD` (the same for the backend, which sets it, and the recorder). The backend owns the
  schema; the recorder checks the tables exist at startup. New buses get their size class and operating company from the backend within
  5 minutes (`VehicleClasses.applyToNew`).
- **Running it:** `backend/recorder/upgrade.sh` (also the first time; needs Docker access). It builds the image, creates
  `backend/data/raw` and `backend/data/spool` (the container runs as you; folders Docker creates itself belong to root
  and the recorder couldn't write there), and stops a recorder running outside Docker once the container records, so
  port 8081 is free. Docker restarts it after a crash or reboot (`restart: unless-stopped`). Health with details (last poll, last stored,
  responses waiting) at `http://localhost:8081/actuator/health`; it turns DOWN after a minute without a stored poll
  during recording hours. Without Docker: `./gradlew :recorder:bootRun` in `backend/`.
- **Upgrading without a gap:** the same script builds the new version, starts it next to the running one (port 8082),
  waits until it records, then replaces the old one. Both poll for a while; the duplicate reports are stored once. Or
  upgrade between 01:30 and 03:30 on a weekday night, when no buses run.
- **Monitoring:** the same metrics as before (`transit.recording.samples`, `.failures`, `.vehicles`, `.poll`), plus
  `transit.recording.spooled`; service name `transit-recorder` in Grafana.
- **Excluded lines:** `app.zbiorkom.bialystok.excluded-lines` (a regular expression on the line name, in both apps'
  `application.yml`) lists lines left out everywhere: not stored, not archived (removed from the response before it
  is saved) and not shown on the Live map. Set to `^C[0-9]+$`, the cemetery lines run around All Saints' Day; their
  recordings, and every recording of 31 October and 1 November 2026, were deleted from the database and the archive.
- **Settings** (`recorder/src/main/resources/application.yml`): `RECORDING_ENABLED`, `cron`, the window,
  `min-interval` (8 s), `RECORDING_ARCHIVE_DIR`, `RECORDING_SPOOL_DIR`, `DB_URL`/`DB_USER`/`DB_PASSWORD`, port 8081.
- **Code:** `backend/zbiorkom-feed` holds what both apps use (feed client and payloads, parsing positions and
  registering vehicles, archive, position writer); `backend/recorder` the polling, spool, live endpoint and backfill.

- **Why PostgreSQL + TimescaleDB.** Half a year is about 25 million rows (≈ 940k vehicle-minutes per week from the
  timetable; weekday peak 181 buses). That's small for PostgreSQL, and it keeps positions next to the GTFS and vehicle
  tables for joins. TimescaleDB adds weekly partitions, columnar compression after 7 days, self-updating aggregates,
  and statistics functions (`timescaledb_toolkit`).
- **Expected size for half a year at one poll per minute:** ~2 GB of gzipped archive (13 KiB per snapshot), ~6 GB in
  PostgreSQL uncompressed (measured ~230 bytes per row with indexes), ~0.7 GB once compressed (measured 8.6× on a real
  week of data). Polling every 10 seconds is about six times that (~1 million rows and ~100 MB of archive a day):
  most vehicles send a new report every few seconds, so nearly every poll stores a new row per vehicle.
- **Polling:** every 10 seconds (`cron`), never closer than 8 s (`min-interval` guard). Recorded every minute until
  November 2026, then every 20 seconds, then every 10.
  Polling faster gains nothing: zbiorkom.live publishes a new snapshot every 10 s (checked December 2026 with 5 s
  polls: every second poll was identical).
- **Vehicles running** at a poll are the vehicles that reported in the minute up to it, so a vehicle that skips a poll
  still counts, and the figure doesn't depend on the polling interval.
- **Aggregates (refresh in the background, include the newest rows):**
  - `fleet_5min`: vehicles in service and mean delay per 5 minutes.
  - `route_delay_hourly`: per route and hour, `delay_stats` (mean/stddev via `average()`, `stddev()`) and
    `delay_pct` (percentiles via `approx_percentile(0.9, …)`). Combine buckets with `rollup()`.
- **Grafana:** the **Transit Fleet** dashboard shows vehicles in service, delay over time, a route × hour delay
  matrix, the most delayed routes, outliers (> 3σ from the route's mean for that hour), and a map of the vehicles at
  the end of the selected time range. It reads the database as `grafana_reader`, which can't see users or passwords.
- Positions are only recorded while the recorder runs. Turn recording off with `RECORDING_ENABLED=false` (recorder).
- Vehicles with recorded positions can't be deleted (the history references them).

**Backfill saved snapshots** (one API response per file, `.json` or `.json.gz`, any folder depth). The command
imports them into `position_sample` and the archive, refreshes the aggregates for that period, and exits. Running it
twice adds nothing. It runs as the database owner, since refreshing the aggregates needs more than the recorder's role.

```bash
cd backend
DB_USER=transit DB_PASSWORD=transit ./gradlew :recorder:bootRun \
  --args='--app.recording.import-dir=/path/to/snapshots --server.port=0'
```

**Analysis examples** (psql: `psql -h localhost -U transit transit`):

```sql
-- Mean and p90 delay per route on weekdays, by hour of day
SELECT route_name, extract(hour FROM bucket AT TIME ZONE 'Europe/Warsaw') AS hour,
       average(rollup(delay_stats)) AS mean_s, approx_percentile(0.9, rollup(delay_pct)) AS p90_s
FROM route_delay_hourly
WHERE extract(isodow FROM bucket AT TIME ZONE 'Europe/Warsaw') <= 5
GROUP BY 1, 2 ORDER BY 1, 2;

-- One vehicle's track for a day
SELECT observed_at, latitude, longitude, delay_seconds, route_name
FROM position_sample p JOIN vehicle v ON v.id = p.vehicle_id
WHERE v.vehicle_number = '230' AND observed_at >= '2026-11-16' AND observed_at < '2026-11-17'
ORDER BY observed_at;

-- Storage used, before and after compression
SELECT * FROM hypertable_columnstore_stats('position_sample');
```

For projections and modelling, connect pandas or a notebook to the same database. For heavy offline work, export a
period to Parquet and use DuckDB.

## Tests

```bash
./gradlew test                                  # unit + web-slice tests, no DB needed
INTEGRATION_TESTS=true ./gradlew test           # also boots the full context against the DB (startup warm-ups and street routing off)
./gradlew check                                 # tests + coverage floor
```

Every test run writes a JaCoCo coverage report to `build/reports/jacoco/test/` (`html/index.html`, and
`jacocoTestReport.xml` for CI). Unit tests alone cover about 54% of lines; with the database tests about 95%.
`check` fails below 50% of lines, or below 90% when `INTEGRATION_TESTS=true` (as in CI).
Database tests use `@DbIntegrationTest` (the recorder's: `@RecorderDbTest`) and roll their data back; `TimetableFixture` inserts a small timetable.
They run against their own database, `transit_test` on the same server (`TEST_DB_URL` to change it; CI points it at
its own `transit`), never the one the recorder writes to. Roles belong to the whole server, so the tests keep their
passwords while migrating (`SharedRoles`). Create it once:

```bash
PGPASSWORD=transit psql -h localhost -U transit postgres -c "CREATE DATABASE transit_test"
PGPASSWORD=transit psql -h localhost -U transit transit_test -c "CREATE EXTENSION IF NOT EXISTS timescaledb"
```
