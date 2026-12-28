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
 * @param fromStop         the first stop (1-based) its buses were seen heading to
 * @param toStop           the last stop one passed or reached; null when none did
 * @param actualDeparture  when a bus left the trip's first stop
 * @param actualArrival    when one was seen reaching its last ({@link TripMatching#arrived}); never an estimate
 * @param actualSeconds    from one to the other: only for a trip seen at both ends
 * @param minDelay         the least late (negative: the most early) it was while running
 * @param standingSeconds  time at 0 km/h while running, at stops and elsewhere
 * @param standingAwaySeconds the part of it over {@link Dwell#AT_STOP_METRES} from every stop; not {@code
 *                         standingSeconds} less {@code dwellSeconds}, which also counts pulling in and out
 * @param dwellSeconds     time halted at its stops, {@code dwellStops} at how many of them: of those where it is known
 * @param maxGapSeconds    the longest time without a report while running
 * @param stopDelays       the delay at each stop, in order; {@code stopDwells} how long a bus halted there
 * @param stopPassed       seconds from the scheduled departure to when a bus passed each stop
 * @param vehicleChanged   whether a bus took over from another, also when {@code kind} names another problem
 * @param detoured         whether it left its route, also when {@code kind} names another problem; null without a
 *                         route shape to tell by
 */
public record TripStats(Integer direction, Integer scheduledSeconds, Integer fromStop, Integer toStop,
                        Instant actualDeparture, Instant actualArrival, Integer actualSeconds, Integer minDelay,
                        Integer standingSeconds, Integer standingAwaySeconds, Integer dwellSeconds,
                        Integer dwellStops, Integer maxGapSeconds, List<Integer> stopDelays, List<Integer> stopDwells,
                        List<Integer> stopPassed, Boolean vehicleChanged, Boolean detoured) {

    /**
     * @param running  the buses' reports while they ran the trip, in time order, with their {@code segments}
     * @param stops    its stops, as {@link TripBuilder#stops} has them
     * @param hasShape whether the timetable has its route
     */
    static TripStats of(ScheduledTrip trip, Outcome outcome, List<BrigadeDto.ActualRun> runs, List<Report> running,
                        List<Segment> segments, List<TripRunDto.DetailStop> stops, boolean hasShape) {
        int scheduled = seconds(trip.departure(), trip.arrival());
        boolean judged = outcome != null && outcome.kind().judged();
        Boolean changed = judged ? outcome.trip() != null && outcome.trip().changeFate() != null : null;
        boolean left = judged && outcome.trip() != null && outcome.trip().detourMeters() != null;
        Boolean detoured = left ? Boolean.TRUE : judged && hasShape ? Boolean.FALSE : null;
        if (running.isEmpty()) {
            return new TripStats(trip.direction(), scheduled, null, null, null, null, null, null, null, null, null,
                    null, null, null, null, null, changed, detoured);
        }
        Instant departed = stops.get(0).passed();
        Instant reached = stops.get(stops.size() - 1).passed();
        Integer took = departed == null || reached == null || !reached.isAfter(departed) ? null
                : seconds(departed, reached);
        boolean moves = segments.stream().anyMatch(Segment::valid);
        List<Segment> standing = segments.stream().filter(s -> s.valid() && s.standing()).toList();
        List<Segment> away = standing.stream()
                .filter(s -> TripRunService.stopAt(trip, running.get(s.from()), running.get(s.to())) < 0).toList();
        List<Integer> dwells = new ArrayList<>();
        List<Integer> delays = new ArrayList<>();
        List<Integer> passed = new ArrayList<>();
        for (TripRunDto.DetailStop s : stops) {
            dwells.add(s.dwellSeconds());
            delays.add(s.delay());
            passed.add(s.passed() == null ? null : seconds(trip.departure(), s.passed()));
        }
        List<Integer> known = dwells.stream().filter(Objects::nonNull).toList();
        int from = runs.stream().mapToInt(BrigadeDto.ActualRun::fromStop).min().orElseThrow();
        // Heading to a stop, it has passed the one before.
        int to = reached != null ? trip.size()
                : runs.stream().mapToInt(BrigadeDto.ActualRun::toStop).max().orElseThrow() - 1;
        return new TripStats(trip.direction(), scheduled,
                from, to < from ? null : to, departed, reached, took,
                running.stream().map(Report::usableDelay).filter(Objects::nonNull).min(Integer::compare).orElse(null),
                moves ? seconds(standing) : null, moves && trip.places() != null ? seconds(away) : null,
                known.isEmpty() ? null : known.stream().mapToInt(Integer::intValue).sum(),
                known.isEmpty() ? null : (int) known.stream().filter(d -> d > 0).count(),
                longestGap(running), delays, dwells, passed, changed, detoured);
    }

    private static int seconds(List<Segment> segments) {
        return (int) Math.round(segments.stream().mapToDouble(Segment::seconds).sum());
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
