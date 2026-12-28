package com.transitanalytics.trips;

import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.data.Timetables;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * A service day's trips: the timetable's, and the recorded ones of feeds whose timetable doesn't reach back to the day
 * any more (an import drops past trips).
 */
final class DayTrips {

    private final Timetables timetables;
    private final RecordedTripStore store;

    DayTrips(Timetables timetables, RecordedTripStore store) {
        this.timetables = timetables;
        this.store = store;
    }

    /**
     * @param current the timetable's trips, which can be worked out
     * @param dropped recorded trips the timetable lacks: only shown as kept. They know their last stop's name, not
     *                their other stops
     */
    record Trips(List<ScheduledTrip> current, List<ScheduledTrip> dropped) {
    }

    /** The day's trips, of one brigade only (null: all). */
    Trips of(LocalDate day, String brigade) {
        List<ScheduledTrip> listed = timetables.trips(day, brigade);
        if (!store.enabled()) {
            return new Trips(listed, List.of());
        }
        Set<String> covering = timetables.feedsOn(day);
        Set<String> kept = new HashSet<>(store.feeds(day));
        kept.removeAll(covering);
        if (kept.isEmpty()) {
            return new Trips(listed, List.of());
        }
        List<ScheduledTrip> recorded = store.scheduled(day, brigade, kept);
        Set<String> recordedKeys = keys(recorded);
        // A timetable starting the day after still has this day's trips after midnight: the kept ones are the day's.
        List<ScheduledTrip> current = listed.stream()
                .filter(t -> !kept.contains(t.feed()) || recordedKeys.contains(TripAnomalies.key(t))).toList();
        Set<String> currentKeys = keys(current);
        return new Trips(current, recorded.stream().filter(t -> !currentKeys.contains(TripAnomalies.key(t))).toList());
    }

    private static Set<String> keys(List<ScheduledTrip> trips) {
        return trips.stream().map(TripAnomalies::key).collect(Collectors.toSet());
    }
}
