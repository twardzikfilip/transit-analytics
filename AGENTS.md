# AGENTS.md

Transit analytics for Białystok's buses (BKM and other operators): live positions, recorded history, timetable
(GTFS) analysis and network coverage. `README.md` is for people (overview, architecture, data model, data sources).
This file and the two below are for agents.

**Before working in a part, read its file**, and keep it in step with behaviour in the same change as the code:

| File | Holds |
|---|---|
| [`backend/AGENTS.md`](backend/AGENTS.md) | settings, every API endpoint and how it computes its answer, places data, vehicle and line classes, GTFS import, position recording and the recorder, backend tests |
| [`frontend/AGENTS.md`](frontend/AGENTS.md) | the app's structure, every page and what it shows, frontend commands |
| [`docs/server-setup.md`](docs/server-setup.md) | how the server was set up, nightly backups to the home computer |

## Layout

- `backend/`: Spring Boot 4, Java 17 (no `List.getFirst()` and other Java 21 API), Gradle (Kotlin DSL), JdbcTemplate
  over PostgreSQL + TimescaleDB (`position_sample` hypertable), Flyway migrations in `src/main/resources/db/migration`.
  No JPA: every read and write is SQL through JdbcTemplate. Packages under `com.transitanalytics`, one per feature:
  `web` (controllers), `dto`, `domain` (shared records and enums), `common` (report windows, caches, stored days),
  `data` (shared readers, so features don't write their own SQL for the same data: `Timetables` (trips of a day),
  `Reports` (recorded positions, and pairs of consecutive ones with one rule for all features), `StopPasses`
  (when a bus passed each stop), `Shapes`,
  `RailTrains`),
  `timetable` (service days, routes, stops), `routes`, `trips` (abnormal trips, trip runs, recorded trips), `brigades`, `fleet`,
  `corridors`, `delays`, `dwell` (stops' dwell), `hotspots`, `buslanes`, `coverage`, `rail` (with `rail.proposal`),
  `recording` (position history), `gtfs` (import), `zbiorkom` (live feed), `geo`, `classification`, `security`
  (sign-in, users), `telemetry`. A transit line is a *route* in code and API (`/api/routes`, `route` fields); UI
  texts still say "line".
  - `backend/zbiorkom-feed/` (live feed client, shared) and `backend/recorder/` (the app that stores positions).
  - Settings in `src/main/resources/map/*.yml` and `classification/`; `./config/...` files override them.
  - Place data (borders, woods, Biała valley, residents) in `src/main/resources/places/` (see its README): generated
    files under `osm/`, hand-edited CSVs under `population/`.
- `frontend/`: Angular 22 (standalone components, signals), NgRx (`createFeature`, functional effects; each page
  registers its own slice in its `*.routes.ts`), Angular Material for every control (Material 3 theme in
  `src/theme.scss`, tuned to the app's look), Leaflet maps, Vitest through `ng test`, Storybook 11 (Vite).
  - `src/app/pages/<page>/` (the Dashboard is `home/`), `src/app/store/<slice>/`, `src/app/core/` (API, auth, theme,
    title, i18n, telemetry, models), `src/app/shared/` (maps, charts, formatting, palette, icons, time window),
    `src/app/shared/ui/` (the building blocks on Material: card, stat tile and grid, section and entity header, ranked list, table card, legend, tag,
    collapsible, loading, empty state, page header, filter bar), `src/app/layout/shell/` (Material sidenav, toolbar
    and menu).
- `tools/`: `version.sh`, `release.sh`, `deploy.sh`, `server-env.sh`, `fetch-backup.sh` (with `backup-timer/`).
  `tools/geo/`: OpenStreetMap fetch (`fetch_osm.sh [file.json]`, Overpass, tries mirrors with backoff) and the Python
  builds of `places/osm/*.json` (`build_bialystok_geo.py`, `biala_valley.py`, `build_belt_geo.py` with
  `build_belt_land.py` and `worldcover.py`, `build_railways.py`, `build_city_rail_proposal.py`). Raw answers go to
  `tools/geo/raw/` (not committed). No shapely; numpy is available.
- `grafana/`: the server's Grafana image and its dashboards.
- `docker-compose.yml` (local): `postgres` (TimescaleDB), `recorder`, `otel-lgtm` (Grafana on :3000).
  `docker-compose.prod.yml`: the server.

## Setup and run

Prerequisites: Docker, Java 17, Node 24 (pinned with Volta in `frontend/package.json`). Python 3.9+ with numpy only
to rebuild the map data (`tools/geo`).

```sh
docker compose up -d postgres otel-lgtm         # database; Grafana on :3000
cd backend && ./gradlew bootRun                 # :8080, Flyway migrates on startup
backend/recorder/upgrade.sh                     # the recorder, after the backend's first start (see below)
cd frontend && npm install && npx ng serve      # :4200, proxies /api to :8080 (add --host 0.0.0.0 for the LAN)
```

Production instead (README, "Run"): `TRANSIT_URL=https://<domain> npm run start:prod` serves the frontend on the
server's API (`proxy.conf.prod.mjs`, which sends the server's own `Origin`); `./gradlew bootRun -Pdb=prod` runs the
backend on the server's database through an SSH tunnel (`tools/prod-db-tunnel.sh`, the host `transit` with its key in
the agent), read-only (`default_transaction_read_only`, `app.read-only`, no Flyway, no writing background work).

The local `transit` is its own database, but its vehicle positions follow the server's: each night the positions of the
server's newest backup that it lacks are added (`tools/merge-prod-positions.sh`; [docs/server-setup.md](docs/server-setup.md),
"The server's positions at home"), so there is the server's history to work with. Nothing else of the server's comes
over.

Dev users (from `V2__seed_users.sql`; in production `.env` sets their passwords): `guest`/`guest` (GUEST, reads),
`admin`/`admin` (ADMIN, reads and writes). A fresh database needs a timetable: Settings → Timetable data → Import, as
admin.

**The recorder must keep running.** It stores the live positions all the time, and a gap is lost data. It runs in
Docker (`restart: unless-stopped`; Docker starts at boot), separately from any dev session. Never stop it; upgrade it
with `backend/recorder/upgrade.sh`, which leaves no gap. Check it with `curl -s localhost:8081/actuator/health`
(`recording.lastStored` should be seconds old). Never run a bare `docker compose up` while it runs: that can
recreate it (after a reboot, `docker start` the stopped containers). Its folders `backend/data/raw` and
`backend/data/spool` must belong to the user it runs as (1000), or polls aren't archived (the health says so from
recorder 1.0.0 on). Never `docker compose down -v`: it deletes the database volume.

## Checks before calling a change done

- Backend: `cd backend && INTEGRATION_TESTS=true ./gradlew check` (needs the database up, and the `transit_test`
  database the tests use: `backend/AGENTS.md`, "Tests"; coverage floor 90%).
  To run some tests: `./gradlew :test --tests '*Name*'` (`:test`, the root project; plain `test` also runs the
  subprojects, where the filter fails).
- Frontend: `cd frontend && npx ng test --watch=false`, `npx ng build`, `npx prettier --check src`,
  `npm run check:design`.
  A run whose tests all pass can still exit 1 for unhandled errors: read the log, not only the counts.
  `npm run test:stories` runs every story in Chromium in both themes (errors, accessibility); `npm run test:visual` compares their
  pictures in the pinned Playwright image (Docker; `-- --update` after an intended change of look). Paused for now
  (off in CI too) while the look changes a lot: don't run it or update its pictures until it is turned back on.
  Storybook: `npm run storybook` (:6006).
- UI changes: look at the page in a browser (log in as guest), with no console errors. Styles in `angular.json`
  need the dev server restarted.

## Conventions

- **Material:** build pages from `shared/ui` and Material components (`mat-table` in an `app-table-card`,
  `mat-form-field` with `mat-select`/`matInput`, `matButton`, `mat-button-toggle-group`), not native controls; a
  page's own visual (charts, maps, the trip timelines, route badges) keeps its drawing. Specs drive Material
  controls through its harnesses (`MatSelectHarness`, …); unit tests run with Material's animations off
  (`src/test-providers.ts`). A new component gets a story (`*.stories.ts`, data through
  `testing/story-providers.ts`).
- **Errors:** backend 4xx/5xx answers show only as toasts (`core/api/error-toasts.ts`, Material's snack bar, one at a
  time); never render an error's text on a page. `errors-as-toasts.spec.ts` opens every page with the API failing;
  add new pages there.
- **Colours and sizes:** only the tokens and shared classes of `src/styles.scss`, never a hex value, a font size or a
  spacing of one's own in a component (`npm run check:design` fails on them, in CI too; flags and `palette.ts` aside):
  `--brand` for teal marks, `--primary` behind white text, `--link` for teal text, the pairs `--green`/`--violet`/
  `--rouge`/`--amber` with their `-soft` tints, `--text-*` sizes, `--radius` (8 px) and `--radius-sm` (4 px). Material's
  system colours follow them (`src/theme.scss`); colours set from code are in `shared/palette.ts`, kept in step with
  the tokens. Text keeps 4.5:1 contrast everywhere (the stories' tests check it in both themes; only what
  fades while newer data loads is exempt). Light theme by
  default, dark via `data-theme` (`core/theme/theme.ts`).
- **URL state:** filters, time windows and selections live in query parameters. The live map on the Dashboard has
  its own (`mapAgency`, `mapRoute`, `mapMinDelay`, `mapVehicle`, `mapBrigade`) so the history's time window never
  changes it.
- **Page titles** come from the route's `title` (shown in the header; `core/title/page-title.ts`); a title can be a
  function of the path ("Brigade 103-05"). One that has to be loaded ("Vehicle 230") is set by the page with
  `injectPageTitle`, never by a resolver, which would keep the page blank until the answer.
- **One thing's page** has its own route under its list (`/brigades/:brigade`, `/vehicles/:id`,
  `/routes/route/:line`); filters stay in query parameters. Its way back is the header's chevron
  (`injectBackLink`, `core/title/page-back.ts`).
- **Loading:** show `<app-loading>` (`shared/ui/loading.ts`: still grey shapes in the space of what is
  coming) for a part's first load, and only while loading (a failure is a toast); fade what is already shown with
  `.loading` while newer data loads. Never a "Loading…" text, a spinner or a second moving bar: the header's
  progress bar is the only one, and comes on by itself for `/api` requests; mark polling with the `BACKGROUND` context
  (`core/api/activity.ts`).
- **Tests:** a page test renders with `renderPage(...)` and `stateAfter(feature, ...actions)` from
  `src/app/testing/page-testing.ts`; maps in tests need `useSvgMaps()`. Backend database tests use
  `@DbIntegrationTest` and `TimetableFixture`.
- **Texts:** every UI text is a key in `frontend/src/i18n/en.json`, `pl.json`, `de.json` and `fr.json` (all four, or
  `translations.spec.ts` fails), shown with `t('section.key', params)` or `tn()` for counts (`core/i18n/t.ts`;
  components expose `protected readonly t = t`; where a template already uses `t` as a loop variable, import it as
  `tr`). Long explanations with markup go through `[innerHTML]`. Use the `date`/`number` pipes from
  `shared/i18n/locale-pipes.ts`, not Angular's.
- **Versions:** the app's (`VERSION`) and the recorder's (`backend/recorder/VERSION`) are set with `tools/version.sh`
  (see "Versions" below); a change in `zbiorkom-feed` raises both.
- **Docs:** keep the AGENTS.md files in step with behaviour: `backend/AGENTS.md` (API), `frontend/AGENTS.md`
  (pages), this file (setup, checks, rules, operations).
- Code comments and UI text: plain English, short sentences; say what something is and why, not a history of changes.

## Working with the user

- Commit only when asked; never push or open a PR without asking. Branch off rather than commit to `main`.
- Don't send the user's data to outside services. Overpass/OpenStreetMap fetches of public map data are fine.
- Ask before large or irreversible changes; for UI tweaks, just make them and show the result.

## Versions

Three, each raised on its own (semantic versions: patch for a fix, minor for a feature, major for a change that needs
something done by hand):

| Version | Of | File |
|---|---|---|
| app | backend and frontend, released together | `VERSION` (and `frontend/package.json`) |
| recorder | transit-recorder | `backend/recorder/VERSION` |
| grafana | Grafana's dashboards and setup on the server | `grafana/VERSION` |

Each file has the version and its release date (the day it was set). `tools/version.sh` shows all; `tools/version.sh app 1.1.0` or `recorder 1.0.1` sets one; CI runs `check`, which fails
when the files disagree. A change in `backend/zbiorkom-feed` is in both apps, so it raises both. A release is a tag on
`main`: `app-v1.1.0`, `recorder-v1.0.1` or `grafana-v1.0.1` (made by the Release workflow). The sidebar shows the app's version; Settings both with their release dates, and tells when the server has a newer
one than the open page; each app also has its own in `/actuator/info` (the backend's needs a sign-in).

## Hosting

A server runs released images with `docker-compose.prod.yml`: PostgreSQL, transit-recorder, the backend, and Caddy with
the frontend (`frontend/Caddyfile`). Only Caddy's ports 80 and 443 are public; it serves the pages and passes `/api` on
to the backend and `/grafana` to Grafana. The backend's traces stay on the server (Tempo); nothing else is sent. A release builds
the images (below), for ARM and x86, as `ghcr.io/twardzikfilip/transit-{backend,frontend,recorder,grafana}:<version>`. How the server
was set up: [docs/server-setup.md](docs/server-setup.md).

With `ENVIRONMENT=production` (set there) the backend doesn't start with a secret or password from the repository, and
gives `admin` and `guest` the passwords in `.env` (`ProductionSecrets`). Ten failed logins from one address within 15
minutes make it wait (429, `LoginAttempts`). The recorder's health is DOWN when nothing was stored *or archived* for
a minute.

On the server: clone the repository, make `.env` with `tools/server-env.sh <domain>`, create `backend/data/raw` and
`backend/data/spool` (owned by `RECORDER_UID`), then `docker compose -f docker-compose.prod.yml up -d postgres` and restore
the data **before** starting the recorder. Later:

- a new version: the Release workflow (below), or on the server `tools/deploy.sh app 1.1.0` / `recorder 1.0.1` / `grafana 1.0.1`;
- never a bare `docker compose up`, which could recreate the recorder or the database.

## Releases

From a change to the server:

1. A branch, a pull request (CI tests it), merge into `main`.
2. **Actions → Release → Run workflow**, or `gh workflow run release.yml -f bump=minor` (patch, minor or major).

`main` takes changes only through pull requests (a GitHub rule set); the Release workflow alone pushes to it, its
version commit and tags, with a deploy key the rule lets through (secret `RELEASE_DEPLOY_KEY`). The release tests `main` again, raises the version of what changed since its last release (`tools/release.sh`: the app,
the recorder, Grafana, or several; documents and tests don't count), commits and tags it, builds the images, puts them on the server
and writes release notes. With `-f deploy=false` it stops before the server.

**Back to an older version:** Actions → Deploy, or `gh workflow run deploy.yml -f what=app -f version=1.0.0`.

On the server `tools/deploy.sh` backs the database up (the last 3 are kept in `~/backups`), starts the new version and
goes back by itself when it isn't healthy. The database isn't taken back: a migration that older code can't live with
needs the backup. GitHub's key may run only that script; it, the address and the host key are secrets of the environment
`production`.

## Grafana

On the server Grafana runs at `https://<domain>/grafana/`, from the image `transit-grafana` (`grafana/Dockerfile`): the
dashboards of `grafana/dashboards`, the read-only database source, and Tempo with the backend's traces of the last
week. It has its own login, `admin` with `GRAFANA_ADMIN_PASSWORD` of the server's `.env` (read at Grafana's first start
only), and no sign-up. The Transit Logins dashboard stays empty there: browsers send no telemetry to the server.

Dashboards there can't be saved from the pages, so the repository is always what runs. To change or add one:

1. Edit it at home (http://localhost:3000), in the folder **Transit Analytics**, and save.
2. `grafana/export.sh` writes it to `grafana/dashboards`; look at `git diff`. Editing the JSON by hand works too.
3. Branch, pull request, merge, **Release**: it notices the change and releases Grafana alone, without touching the app.

`grafana/check.sh` (in CI and before a release's image is published) starts the image and checks that every dashboard
is loaded, the data sources they use exist, and nobody gets in without a login. Back to an older version:
`gh workflow run deploy.yml -f what=grafana -f version=1.0.0`. Its data (users, preferences) is in the volume
`grafanadata`, not in backups.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`:

- **Backend:** `./gradlew check` with the database tests, against a TimescaleDB service container (the same image as
  `docker-compose.yml`; Flyway builds the schema on the empty database). Fails on a failing test or line coverage
  below 90%.
- **Grafana:** builds the image and checks it (`grafana/check.sh`).
- **Frontend:** `npm ci`, `npx prettier --check src` (fails on unformatted code), `npm run check:design` (fails on a look outside the standards), `npm run test:coverage` (fails below the thresholds in `angular.json`) and the production
  build (fails over the bundle budget).
- **Stories:** in the pinned Playwright image, builds Storybook and runs every story in both themes (errors, accessibility); once
  reference images are committed (`npm run test:visual -- --update`), compares their pictures too, uploading the
  differing ones.

Test and coverage reports are kept as artifacts of each run for 14 days.

## Observability

Both apps send OpenTelemetry data over OTLP/HTTP. Locally, the `otel-lgtm` container receives it and shows it
in Grafana at http://localhost:3000: Tempo for traces, Prometheus for metrics, Loki for logs.

| | Backend (`transit-backend`) | Frontend (`transit-frontend`) |
|---|---|---|
| Traces | every HTTP request, with JDBC connection and query spans (result-set reads aren't traced: that made large reads 8× slower) | page load, every fetch/XHR, route changes, login attempts (`auth.login`), uncaught errors (`ui.error`) |
| Metrics | HTTP server, JVM, Hikari pool, `transit.auth.logins{outcome,role}` | Core Web Vitals `web_vitals.{lcp,inp,cls,fcp,ttfb}` by route |
| Logs | exported over OTLP with `trace_id`; console lines show `[traceId-spanId]` | — |

Telemetry is kept in the `lgtmdata` Docker volume, so it survives restarts and recreating the container. To clear
only the telemetry, run `docker compose rm -sf otel-lgtm` and then `docker volume rm transit-analytics_lgtmdata`.
Don't use `docker compose down -v`: it also deletes the Postgres volume.

Dashboards in `grafana/dashboards/` are loaded into Grafana automatically, in the **Transit Analytics** folder.
- **Transit Backend** lists every backend request (time, method, endpoint, status, duration, who started it).
- **Transit Logins** counts successful and failed logins in the frontend and lists each attempt (time, user, role,
  outcome).

Each row links to its trace. To add a dashboard, drop its JSON into that folder; Grafana picks it up within about
10 seconds.

A browser API call and the backend request it triggers share one trace: the frontend sends a W3C `traceparent` header.
No headers, tokens, passwords or request bodies are recorded. The one exception for personal data: each `auth.login`
span carries the username (`user.name`), so stored traces show who logged in and when. Usernames never appear in
metric labels.

Backend settings:

| Setting | Env var | Default |
|---|---|---|
| OTLP/HTTP base URL | `OTLP_ENDPOINT` | `http://localhost:4318` |
| Trace sampling ratio | `TRACING_SAMPLING` | `1.0` |
| `deployment.environment` | `ENVIRONMENT` | `local` |

The frontend's settings are in `frontend/src/app/core/telemetry/telemetry.config.ts`. In development, `/otlp` is
proxied to the collector (`proxy.conf.json`). In production:
- serve `/otlp` through your reverse proxy to a collector, or point `endpoint` at a collector that allows CORS
- set `propagateTraceHeaderCorsUrls` if the API is on another origin
- lower `sampleRatio` and `TRACING_SAMPLING`
