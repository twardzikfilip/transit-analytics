package com.transitanalytics.trips;

import com.transitanalytics.data.Report;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.dto.BrigadeDto;
import com.transitanalytics.dto.TripRunDto;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.trips.TripRunService.Segment;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * A recorded trip's figures for statistics over many trips: columns of {@code recorded_trip}, so SQL can filter, group
 * and average by them. Null where a value can't be told (e.g. all but the first ones when no bus was seen on it).
 *
 * @param direction        the timetable's direction (0 or 1), null when its feed gives none; not the one in
 *                         {@link BrigadeDto.Trip}, which is relative to the brigade's first trip
 * @param scheduledSeconds how long it takes by the timetable
 * @param fromStop         the first stop (1-based) its buses were seen heading to, {@code toStop} the last
 * @param actualDeparture  when a bus left the trip's first stop, {@code actualArrival} when one reached its last
 * @param actualSeconds    from one to the other: only for a trip seen at both ends
 * @param minDelay         the least late (negative: the most early) it was while running
 * @param standingSeconds  time at 0 km/h while running, at stops and elsewhere
 * @param dwellSeconds     time halted at its stops, {@code dwellStops} at how many of them
 * @param maxGapSeconds    the longest time without a report while running
 * @param stopDelays       the delay at each stop, in order; {@code stopDwells} how long a bus halted there
 * @param vehicleChanged   whether a bus took over from another, also when {@code kind} names another problem
 * @param detoured         whether it left its route, also when {@code kind} names another problem
 */
public record TripStats(Integer direction, Integer scheduledSeconds, Integer fromStop, Integer toStop,
                        Instant actualDeparture, Instant actualArrival, Integer actualSeconds, Integer minDelay,
                        Integer standingSeconds, Integer dwellSeconds, Integer dwellStops, Integer maxGapSeconds,
                        List<Integer> stopDelays, List<Integer> stopDwells, Boolean vehicleChanged, Boolean detoured) {

    /**
     * @param running  the buses' reports while they ran the trip, in time order, with their {@code segments}
     * @param stops    its stops, as {@link TripBuilder#stops} has them
     */
    static TripStats of(ScheduledTrip trip, Outcome outcome, List<BrigadeDto.ActualRun> runs, List<Report> running,
                        List<Segment> segments, List<TripRunDto.DetailStop> stops) {
        int scheduled = seconds(trip.departure(), trip.arrival());
        boolean judged = outcome != null && outcome.kind().judged();
        Boolean changed = judged ? outcome.trip() != null && outcome.trip().changeFate() != null : null;
        Boolean detoured = judged ? outcome.trip() != null && outcome.trip().detourMeters() != null : null;
        if (running.isEmpty()) {
            return new TripStats(trip.direction(), scheduled, null, null, null, null, null, null, null, null, null,
                    null, null, null, changed, detoured);
        }
        Instant left = stops.get(0).passed();
        Instant reached = stops.get(stops.size() - 1).passed();
        Integer took = left == null || reached == null || !reached.isAfter(left) ? null : seconds(left, reached);
        double standing = segments.stream().filter(s -> s.valid() && s.standing()).mapToDouble(Segment::seconds).sum();
        List<Integer> dwells = new ArrayList<>();
        stops.forEach(s -> dwells.add(s.dwellSeconds()));
        List<Integer> halts = dwells.stream().filter(d -> d != null && d > 0).toList();
        List<Integer> delays = new ArrayList<>();
        stops.forEach(s -> delays.add(s.delay()));
        return new TripStats(trip.direction(), scheduled,
                runs.stream().map(BrigadeDto.ActualRun::fromStop).min(Integer::compare).orElse(null),
                runs.stream().map(BrigadeDto.ActualRun::toStop).max(Integer::compare).orElse(null),
                left, reached, took,
                running.stream().map(Report::usableDelay).filter(Objects::nonNull).min(Integer::compare).orElse(null),
                (int) Math.round(standing), halts.stream().mapToInt(Integer::intValue).sum(), halts.size(),
                longestGap(running), delays, dwells, changed, detoured);
    }

    private static Integer longestGap(List<Report> running) {
        Integer longest = null;
        for (int i = 1; i < running.size(); i++) {
            int gap = seconds(running.get(i - 1).time(), running.get(i).time());
            longest = longest == null ? gap : Math.max(longest, gap);
        }
        return longest;
    }

    private static int seconds(Instant from, Instant to) {
        return (int) Duration.between(from, to).toSeconds();
    }
}
