-- From 04:16 to 23:40 on 24 December 2026, and from 04:08 to 04:30 on the 25th, the live feed gave BKM's buses without
-- brigade, headsign and next stop, with a delay of 0. Trips not seen for that were judged missed, cancelled or run in
-- part, without anything telling so: they are not recorded, as such trips are judged now (Reports.silentMinutes: 3
-- minutes or more of it between a trip's departure and 10 minutes after its arrival). Corrected in place: the city's
-- timetable no longer covers these days, so they can't be built again.
UPDATE recorded_trip
SET kind = 'not-recorded', vehicle_changed = NULL, detoured = NULL,
    outcome = outcome || '{"kind": "NOT_RECORDED", "trip": null, "vehicleIds": []}',
    run = jsonb_set(run, '{trip}', (run -> 'trip') || '{"kind": "not-recorded", "note": null, "missing": []}')
WHERE service_day IN ('2026-12-24', '2026-12-25') AND feed = 'bialystok'
  AND kind IN ('cancelled', 'missed', 'no-signal', 'short-turned', 'lost')
  AND (departure <= '2026-12-24 22:38+00' AND arrival >= '2026-12-24 03:08+00'
       OR departure <= '2026-12-25 03:27+00' AND arrival >= '2026-12-25 03:00+00');

-- The outcomes stored beside them are as wrong, and would be kept as ones that can't be worked out again: dropped, as
-- the trips have them. Bus lanes' delays counted the zeros: worked out again. The recorded positions stay as they are.
DELETE FROM day_summary s
WHERE report = 'trip-outcomes' AND day IN ('2026-12-24', '2026-12-25')
  AND EXISTS (SELECT 1 FROM recorded_trip_day d WHERE d.service_day = s.day AND d.complete);
DELETE FROM day_summary WHERE report = 'bus-lanes' AND day IN ('2026-12-24', '2026-12-25');
