-- Whose timetable a recorded trip is from (its feed's key, as in trip.feed). An import can give a feed's trips new ids:
-- a day built again then has the new ones in place of the kept ones of the same feed, if the feed still covers the day.

ALTER TABLE recorded_trip ADD COLUMN feed TEXT;

UPDATE recorded_trip k SET feed = t.feed
FROM trip t JOIN route r ON r.id = t.route_id
WHERE t.gtfs_id = k.trip_id AND r.gtfs_id = k.route;

-- Trips an import has dropped already: by their route, where only one feed has it.
UPDATE recorded_trip k SET feed = r.feed
FROM (SELECT gtfs_id, min(feed) AS feed FROM route GROUP BY gtfs_id HAVING count(DISTINCT feed) = 1) r
WHERE k.feed IS NULL AND r.gtfs_id = k.route;
