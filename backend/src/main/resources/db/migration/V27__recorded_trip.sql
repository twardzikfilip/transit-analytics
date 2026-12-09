-- Recorded trips: each scheduled trip of a service day as it ran, worked out once from the positions (TripBuilder)
-- and read from here afterwards. A row keeps what it needs of the timetable (stops, shape), so later imports, which
-- drop past trips, change nothing.

CREATE TABLE recorded_trip (
    service_day  DATE        NOT NULL,
    route        TEXT        NOT NULL,
    trip_id      TEXT        NOT NULL,
    brigade      TEXT,
    headsign     TEXT,
    departure    TIMESTAMPTZ NOT NULL,
    arrival      TIMESTAMPTZ NOT NULL,
    -- The outcome, as on Abnormal trips (completed, detour, vehicle-changed, …, not-recorded).
    kind         TEXT        NOT NULL,
    -- The buses that ran it (their numbers), in order.
    vehicles     TEXT[]      NOT NULL,
    first_seen   TIMESTAMPTZ,
    last_seen    TIMESTAMPTZ,
    start_delay  INTEGER,
    end_delay    INTEGER,
    max_delay    INTEGER,
    average_kmh  INTEGER,
    distance_m   INTEGER,
    -- Reports matched to it (all of them are in path).
    reports      INTEGER     NOT NULL,
    -- The trip as Trips lists it (TripRunDto.Trip, JSON).
    run          JSONB       NOT NULL,
    -- Its judged outcome (TripAnomalies.Outcome, JSON); null when not judged.
    outcome      JSONB,
    -- Its stops: name, place, when due and passed, delay, dwell (TripRunDto.DetailStop, JSON).
    stops        JSONB       NOT NULL,
    shape_hash   TEXT,
    -- Every matched report, losslessly (TripPath).
    path         BYTEA       NOT NULL,
    -- The version of the rules it was built with (TripBuilder.LOGIC).
    logic        SMALLINT    NOT NULL,
    built_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (service_day, route, trip_id)
);

CREATE INDEX recorded_trip_brigade ON recorded_trip (service_day, brigade);
CREATE INDEX recorded_trip_departure ON recorded_trip (departure);
CREATE INDEX recorded_trip_route ON recorded_trip (route, departure);
CREATE INDEX recorded_trip_vehicles ON recorded_trip USING gin (vehicles);
CREATE INDEX recorded_trip_abnormal ON recorded_trip (service_day, kind) WHERE kind <> 'completed';

-- Route shapes of recorded trips, once each (by a hash of the points): many trips share one.
CREATE TABLE recorded_trip_shape (
    hash   TEXT  PRIMARY KEY,
    -- [[lat, lon], …]
    points JSONB NOT NULL
);

-- Which service days are built, from how many positions, with which rules.
CREATE TABLE recorded_trip_day (
    service_day DATE        PRIMARY KEY,
    logic       SMALLINT    NOT NULL,
    positions   BIGINT      NOT NULL,
    trips       INTEGER     NOT NULL,
    -- False while the day runs (only its settled trips are stored), or when trips judged earlier are missing from
    -- the timetable now (an import dropped them): then their stored outcomes stay the day's.
    complete    BOOLEAN     NOT NULL,
    built_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON recorded_trip, recorded_trip_shape, recorded_trip_day TO grafana_reader;
