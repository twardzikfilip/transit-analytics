-- Which import (its imported_at) the recorded trips were last compared with. Another one than the feed's last import, or
-- none: still to be compared, also after a restart.
ALTER TABLE gtfs_feed_import ADD COLUMN trips_compared_at TIMESTAMPTZ;
