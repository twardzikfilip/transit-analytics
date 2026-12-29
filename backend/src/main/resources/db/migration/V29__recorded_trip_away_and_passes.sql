-- Two more figures of TripStats, and what V28's columns mean with the rules that fill these (TripBuilder.LOGIC 3):
-- * to_stop is the last stop a bus passed or reached, not the one it was heading to when last seen;
-- * actual_arrival is when a bus heading to the last stop was first seen within 150 m of it, null when none was;
-- * standing_seconds, dwell_seconds and dwell_stops are null, not 0, when nothing is known; dwell_seconds adds up only
--   the stops whose dwell is known, and a halt near two stops counts at the nearest one;
-- * detoured is null also for a trip without a route shape.
-- Trips an import dropped from the timetable are never built again: their columns of V28 and these stay null, but
-- delay_gain, generated from older ones, is there.

ALTER TABLE recorded_trip
    -- The part of standing_seconds over 50 m from every stop of the trip: lights, queues, level crossings.
    ADD COLUMN standing_away_seconds INTEGER,
    -- Per stop, in order: seconds from the scheduled departure to when a bus passed it (null: not seen).
    ADD COLUMN stop_passed           INTEGER[];
