package com.transitanalytics.trips;

import com.transitanalytics.brigades.BrigadeDayService;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.data.StopPasses;
import com.transitanalytics.dto.BrigadeDto;
import com.transitanalytics.dto.TripRunDto;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.trips.TripRunService.Segment;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * How a trip ran, from its matched reports: the one place its figures are worked out, for trips running now (live)
 * and for trips kept in {@code recorded_trip} alike.
 */
public final class TripBuilder {

    /** The version of these rules: raise it whenever one changes, and stored trips are built again. */
    public static final int LOGIC = 3;

    private TripBuilder() {
    }

    /** A service day's trips (or some brigades' of it) with their reports matched to them, and their outcomes. */
    static final class Day {
        private final LocalDate day;
        private final Map<String, List<ScheduledTrip>> byBrigade;
        private final Map<ScheduledTrip, List<Report>> matched;
        private final Map<String, Outcome> outcomes = new HashMap<>();

        /**
         * @param trips    the trips, all of each brigade's that day (what it did before and after tells an outcome)
         * @param reports  the reports of the buses that ran them, in vehicle and time order
         * @param outcomes their outcomes, as Abnormal trips has them
         */
        Day(LocalDate day, List<ScheduledTrip> trips, List<Report> reports, List<Outcome> outcomes) {
            this.day = day;
            this.byBrigade = TripMatching.byBrigade(trips);
            this.matched = TripMatching.matchReports(byBrigade, TripMatching.withBrigades(reports));
            outcomes.forEach(o -> this.outcomes.put(TripAnomalies.key(o), o));
        }

        /** The trip's reports, in time order. */
        List<Report> on(ScheduledTrip trip) {
            return matched.getOrDefault(trip, List.of()).stream().sorted(Comparator.comparing(Report::time)).toList();
        }

        Outcome outcome(ScheduledTrip trip) {
            return outcomes.get(TripAnomalies.key(trip));
        }

        /** The trip as Trips lists it. */
        TripRunDto.Trip run(ScheduledTrip trip) {
            return TripBuilder.run(day, trip, outcome(trip), on(trip), first(trip));
        }

        /** The trip as it is kept. */
        RecordedTrip record(ScheduledTrip trip, List<double[]> shape) {
            return TripBuilder.record(day, trip, outcome(trip), on(trip), first(trip), shape);
        }

        private ScheduledTrip first(ScheduledTrip trip) {
            return byBrigade.get(trip.brigade()).get(0);
        }
    }

    /**
     * The trip as Trips lists it: its outcome (null: not judged), what ran, and samples, stands and average speed.
     *
     * @param first the brigade's first trip that day (it sets the directions)
     */
    static TripRunDto.Trip run(LocalDate day, ScheduledTrip trip, Outcome outcome, List<Report> on,
                               ScheduledTrip first) {
        BrigadeDto.Trip run = BrigadeDayService.trip(trip, outcome, on, first);
        List<Report> running = TripRunService.running(on, run.runs());
        return new TripRunDto.Trip(day, trip.brigade(), run, TripRunService.samples(trip, running),
                TripRunService.stands(trip, running), TripRunService.averageKmh(running));
    }

    /** The trip as it is kept: {@link #run} with its stops, figures and every report. */
    static RecordedTrip record(LocalDate day, ScheduledTrip trip, Outcome outcome, List<Report> on,
                               ScheduledTrip first, List<double[]> shape) {
        TripRunDto.Trip run = run(day, trip, outcome, on, first);
        List<BrigadeDto.ActualRun> runs = run.trip().runs();
        List<Report> running = TripRunService.running(on, runs);
        List<Segment> segments = TripRunService.segments(running);
        double metres = segments.stream().filter(Segment::valid).mapToDouble(Segment::metres).sum();
        Integer maxDelay = running.stream().map(Report::usableDelay).filter(Objects::nonNull)
                .max(Integer::compare).orElse(null);
        List<TripRunDto.DetailStop> stops = stops(trip, on, running, segments);
        return new RecordedTrip(day, trip.route(), trip.tripId(), trip.feed(), trip.brigade(), trip.headsign(),
                trip.departure(), trip.arrival(), run.trip().kind(),
                runs.stream().map(BrigadeDto.ActualRun::bus).distinct().toList(),
                on.isEmpty() ? null : on.get(0).time(), on.isEmpty() ? null : on.get(on.size() - 1).time(),
                runs.isEmpty() ? null : runs.get(0).startDelay(),
                runs.isEmpty() ? null : runs.get(runs.size() - 1).endDelay(), maxDelay, run.averageKmh(),
                running.isEmpty() ? null : (int) Math.round(metres),
                TripStats.of(trip, outcome, runs, running, segments, stops, shape != null && !shape.isEmpty()), run,
                outcome, stops, shape == null ? List.of() : shape, on);
    }

    /**
     * Each stop of the trip: where it is, when due, when a bus passed it ({@link StopPasses}; the last stop: when
     * one was seen arriving there, {@link TripMatching#arrived}) with its delay then, and how long a bus halted there.
     *
     * @param on      the trip's reports: a bus leaves its first stop between its reports there and the next ones
     * @param running the buses' reports while they ran it ({@link TripRunService#running}), with their segments
     */
    static List<TripRunDto.DetailStop> stops(ScheduledTrip trip, List<Report> on, List<Report> running,
                                             List<Segment> segments) {
        double[][] places = trip.places();
        StopPasses.Pass[] passes = StopPasses.of(trip, on,
                places == null ? null : StopPasses.metres(Arrays.asList(places)));
        Report arrival = on.stream().filter(r -> TripMatching.arrived(trip, r)).findFirst().orElse(null);
        Integer[] dwells = TripRunService.dwells(trip, running, segments);
        TripRunDto.DetailStop[] stops = new TripRunDto.DetailStop[trip.size()];
        for (int i = 0; i < trip.size(); i++) {
            StopPasses.Pass pass = passes[i];
            if (pass == null && i == trip.size() - 1 && arrival != null) {
                pass = new StopPasses.Pass(arrival.time(), arrival.usableDelay());
            }
            double[] at = places == null ? null : places[i];
            Instant scheduled = trip.departure().plusSeconds(trip.offsets()[i]);
            stops[i] = new TripRunDto.DetailStop(i + 1, trip.stops()[i], at == null ? 0 : at[0],
                    at == null ? 0 : at[1], scheduled, pass == null ? null : pass.at(),
                    pass == null ? null : pass.delay(), dwells[i]);
        }
        return List.of(stops);
    }

    /** Each report the buses made while running the trip, with how late and how fast they were. */
    static List<TripRunDto.DetailPoint> points(List<Report> running) {
        Integer[] kmh = TripRunService.speeds(running, TripRunService.segments(running));
        TripRunDto.DetailPoint[] points = new TripRunDto.DetailPoint[running.size()];
        for (int i = 0; i < points.length; i++) {
            Report r = running.get(i);
            points[i] = new TripRunDto.DetailPoint(r.time(), r.vehicle(), r.lat(), r.lon(), r.usableDelay(), kmh[i]);
        }
        return List.of(points);
    }
}
