-- Where along each route buses gain or lose delay (DelayProfile): the changes in delay of a service day's runs, added up
-- per 50 m of the route shape and part of the day. Sums and counts, so any days and parts of the day add up exactly.
-- Worked out from recorded_trip and its shapes, and can be again.

CREATE TABLE route_delay_profile (
    service_day DATE       NOT NULL,
    route       TEXT       NOT NULL,
    -- The route shape driven (recorded_trip_shape).
    shape_hash  TEXT       NOT NULL,
    -- The part of the day (DelayGeneration.BANDS, 1 to 6).
    band        SMALLINT   NOT NULL,
    -- Per segment of the shape, in order: how many runs were measured there…
    runs        SMALLINT[] NOT NULL,
    -- …and their changes in delay added up, in tenths of a second.
    gain        INTEGER[]  NOT NULL,
    PRIMARY KEY (route, shape_hash, service_day, band)
);

CREATE INDEX route_delay_profile_day_idx ON route_delay_profile (service_day);

-- Which service days are in it, and from which build of their recorded trips: another one means out of date.
CREATE TABLE route_delay_profile_day (
    service_day     DATE        PRIMARY KEY,
    -- The version of the rules (DelayProfile.LOGIC).
    logic           SMALLINT    NOT NULL,
    -- recorded_trip_day.built_at then.
    source_built_at TIMESTAMPTZ NOT NULL,
    computed_at     TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

GRANT SELECT ON route_delay_profile, route_delay_profile_day TO grafana_reader;
