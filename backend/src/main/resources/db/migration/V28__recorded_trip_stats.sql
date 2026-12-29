-- What statistics over many trips filter, group and average by, as columns of their own (TripStats); what only one
-- trip's page shows stays in the JSON. Empty until a trip is built with the rules that fill them (TripBuilder.LOGIC 2:
-- the days are built again by themselves), and where a value can't be told.

ALTER TABLE recorded_trip
    -- The timetable's direction (0 or 1); null when its feed gives none. Not the direction in run, which is relative
    -- to the brigade's first trip.
    ADD COLUMN direction         SMALLINT,
    -- The first and last stop (1-based) its buses were seen heading to.
    ADD COLUMN from_stop         SMALLINT,
    ADD COLUMN to_stop           SMALLINT,
    -- When a bus left the trip's first stop and reached its last; null when not seen.
    ADD COLUMN actual_departure  TIMESTAMPTZ,
    ADD COLUMN actual_arrival    TIMESTAMPTZ,
    -- From one to the other: only for a trip seen at both ends.
    ADD COLUMN actual_seconds    INTEGER,
    ADD COLUMN scheduled_seconds INTEGER,
    ADD COLUMN delay_gain        INTEGER GENERATED ALWAYS AS (end_delay - start_delay) STORED,
    -- The least late (negative: the most early) it was while running.
    ADD COLUMN min_delay         INTEGER,
    -- Time at 0 km/h while running, at stops and elsewhere.
    ADD COLUMN standing_seconds  INTEGER,
    -- Time halted at its stops, and at how many of them.
    ADD COLUMN dwell_seconds     INTEGER,
    ADD COLUMN dwell_stops       SMALLINT,
    -- The longest time without a report while running: long ones make the other figures unreliable.
    ADD COLUMN max_gap_s         INTEGER,
    -- Per stop, in order: the delay when passed, and how long a bus halted there (null: not known).
    ADD COLUMN stop_delay        INTEGER[],
    ADD COLUMN stop_dwell        SMALLINT[],
    -- Also when kind names another problem of the trip; null when it wasn't judged.
    ADD COLUMN vehicle_changed   BOOLEAN,
    ADD COLUMN detoured          BOOLEAN;
