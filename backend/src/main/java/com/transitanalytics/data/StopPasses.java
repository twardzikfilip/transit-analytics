package com.transitanalytics.data;

import com.transitanalytics.geo.Geo;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * When a bus passed the stops of a trip. A report names the stop the bus is heading to, so the stops it passed between
 * two of its reports were passed somewhere in between: one stop at the midpoint, several spread by their distance
 * along the way. The delay then is the reports' delays in proportion.
 */
public final class StopPasses {

    private StopPasses() {
    }

    /**
     * A stop passed.
     *
     * @param delay seconds late then (negative: early), null when the reports either side give none
     */
    public record Pass(Instant at, Integer delay) {
    }

    /**
     * Each stop's pass (null when no bus was seen passing it), in the trip's order: the first bus to pass it.
     *
     * @param reports the buses' reports while they ran the trip, in time order
     * @param km      each stop's distance along the trip (any unit); null: spread evenly
     */
    public static Pass[] of(ScheduledTrip trip, List<Report> reports, double[] km) {
        int n = trip.size();
        Pass[] passes = new Pass[n];
        double[] along = km != null && km.length == n ? km : evenly(n);
        Map<Long, List<Report>> byBus = new LinkedHashMap<>();
        reports.stream().filter(r -> r.nextSeq() != null)
                .forEach(r -> byBus.computeIfAbsent(r.vehicleId(), k -> new ArrayList<>()).add(r));
        for (List<Report> own : byBus.values()) {
            for (int i = 1; i < own.size(); i++) {
                Report a = own.get(i - 1);
                Report b = own.get(i);
                int from = trip.index(a.nextSeq());
                int to = trip.index(b.nextSeq());
                if (to <= from || !Reports.paired(a, b)) {
                    continue;
                }
                double t0 = a.time().toEpochMilli();
                double t1 = b.time().toEpochMilli();
                double[] times = new double[n];
                spread(times, along, from, to, t0, t1);
                for (int s = from; s < to; s++) {
                    Instant at = Instant.ofEpochMilli(Math.round(times[s]));
                    if (passes[s] == null || at.isBefore(passes[s].at())) {
                        double share = t1 == t0 ? 0 : (times[s] - t0) / (t1 - t0);
                        passes[s] = new Pass(at, delay(a.usableDelay(), b.usableDelay(), share));
                    }
                }
            }
        }
        return passes;
    }

    /** Each stop's distance along the trip in metres, straight from stop to stop. */
    public static double[] metres(List<double[]> stops) {
        double[] km = new double[stops.size()];
        for (int i = 1; i < km.length; i++) {
            km[i] = km[i - 1] + Geo.meters(stops.get(i - 1), stops.get(i));
        }
        return km;
    }

    /** Places stops [from, to) between t0 and t1: one at the midpoint, several spread by distance. */
    public static void spread(double[] times, double[] km, int from, int to, double t0, double t1) {
        int count = to - from;
        double span = km[to - 1] - km[from];
        if (count == 1 || span <= 0) {
            for (int j = from; j < to; j++) {
                times[j] = t0 + (t1 - t0) * (j - from + 0.5) / count;
            }
            return;
        }
        // Half the average stop spacing before the first and after the last stop, so the stops sit inside the gap.
        double pad = span / (count - 1);
        for (int j = from; j < to; j++) {
            times[j] = t0 + (t1 - t0) * (km[j] - km[from] + pad / 2) / (span + pad);
        }
    }

    private static Integer delay(Integer a, Integer b, double share) {
        if (a == null || b == null) {
            return a != null ? a : b;
        }
        return (int) Math.round(a + (b - a) * share);
    }

    private static double[] evenly(int n) {
        double[] km = new double[n];
        Arrays.setAll(km, i -> i);
        return km;
    }
}
