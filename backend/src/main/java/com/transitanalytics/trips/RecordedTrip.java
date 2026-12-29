package com.transitanalytics.trips;

import com.transitanalytics.data.Report;
import com.transitanalytics.dto.TripRunDto;
import com.transitanalytics.trips.TripAnomalies.Outcome;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * A scheduled trip of a service day as it ran, worked out once from the positions ({@link TripBuilder}) and kept in
 * {@code recorded_trip}.
 *
 * @param feed       whose timetable it is from; null when unknown
 * @param kind       its outcome's key, as on Abnormal trips
 * @param vehicles   the buses that ran it (their numbers), in order
 * @param startDelay seconds late setting off (the first bus), {@code endDelay} at the end (the last bus)
 * @param maxDelay   the most it was late while running
 * @param distanceM  how far its buses drove while running it (between reports at most 2 min apart)
 * @param stats      its figures for statistics over many trips
 * @param run        the trip as Trips lists it
 * @param outcome    its judged outcome; null when not judged
 * @param stops      its stops: where, when due and passed, delay, dwell
 * @param shape      its route's shape ({lat, lon}); empty when the timetable has none
 * @param reports    every report matched to it, in time order
 */
public record RecordedTrip(LocalDate day, String route, String tripId, String feed, String brigade, String headsign,
                           Instant departure, Instant arrival, String kind, List<String> vehicles, Instant firstSeen,
                           Instant lastSeen, Integer startDelay, Integer endDelay, Integer maxDelay,
                           Integer averageKmh, Integer distanceM, TripStats stats, TripRunDto.Trip run,
                           Outcome outcome,
                           List<TripRunDto.DetailStop> stops, List<double[]> shape, List<Report> reports) {

    /** Its key among the day's trips ({@link TripAnomalies#key}). */
    public String key() {
        return route + "|" + tripId;
    }
}
