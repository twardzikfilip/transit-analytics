package com.transitanalytics.trips;

import com.transitanalytics.data.Report;
import com.transitanalytics.delays.DelayGeneration;
import com.transitanalytics.geo.Geo;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Where along a route shape its buses gain or lose delay. The shape is cut into segments of about
 * {@link #SEGMENT_METERS}; the change in the feed's delay between two reports of a bus belongs to the segments it drove
 * between them, by distance (a halt: to the segment it stood in). The feed's delay changes between stops too, about
 * every 10 s, so a segment is far shorter than the way between two stops.
 */
final class DelayProfile {

    /** The version of these rules: raise it whenever one changes, and stored days are worked out again. */
    static final int LOGIC = 2;

    /** How long a segment is; about as far as a bus drives between two reports. */
    static final double SEGMENT_METERS = 50;
    /** A report further from the route isn't placed on it. */
    static final double MAX_OFF_METERS = 50;
    /** Two reports further apart in time tell too little of where the delay changed. */
    static final Duration MAX_GAP = Duration.ofSeconds(60);
    /** How far back a report may seem to be for the bus to have stood still (GPS scatter). */
    private static final double BACK_METERS = 60;
    /** A bus gets at most this far between reports: this margin, and this speed (90 km/h). */
    private static final double AHEAD_METERS = 300;
    private static final double MAX_METERS_PER_SECOND = 25;
    /** Under this a bus hasn't moved. */
    private static final double STILL_METERS = 1;
    /** This far from where it was first seen, a bus has set off: more than a standing one's position wanders. */
    private static final double SET_OFF_METERS = 30;
    /**
     * A place on the shape counts as this much further off per metre from where the bus is expected: of two passes of
     * the same street, the one it is on is taken.
     */
    private static final double PER_METER_AWAY = 0.05;

    private DelayProfile() {
    }

    /** A route shape measured along its way, and cut into segments. */
    static final class Line {
        private final double[] x;
        private final double[] y;
        /** How far along each point is, in metres. */
        private final double[] along;
        private final int segments;

        /** @param points {lat, lon} in order, at least two */
        Line(List<double[]> points) {
            int n = points.size();
            x = new double[n];
            y = new double[n];
            along = new double[n];
            for (int i = 0; i < n; i++) {
                double[] xy = Geo.xy(points.get(i)[0], points.get(i)[1]);
                x[i] = xy[0];
                y[i] = xy[1];
                along[i] = i == 0 ? 0 : along[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
            }
            // The last one takes what is left over: half a segment more or less.
            segments = Math.max(1, (int) Math.round(length() / SEGMENT_METERS));
        }

        double length() {
            return along[along.length - 1];
        }

        int segments() {
            return segments;
        }

        /** The segment a place on the way is in. */
        int segment(double place) {
            return Math.max(0, Math.min(segments - 1, (int) (place / SEGMENT_METERS)));
        }

        private double end(int segment) {
            return segment == segments - 1 ? length() : (segment + 1) * SEGMENT_METERS;
        }

        /**
         * How far along the shape a position is, looking between {@code from} and {@code to}; -1 when it is over
         * {@code maxOff} metres from the route there.
         *
         * @param expected where it should be about ({@link #PER_METER_AWAY})
         */
        double place(double lat, double lon, double from, double to, double expected, double maxOff) {
            double[] p = Geo.xy(lat, lon);
            double best = Double.MAX_VALUE;
            double place = -1;
            int first = Arrays.binarySearch(along, from);
            for (int i = Math.max(0, first < 0 ? -first - 2 : first - 1); i + 1 < x.length && along[i] <= to; i++) {
                double dx = x[i + 1] - x[i];
                double dy = y[i + 1] - y[i];
                double len2 = dx * dx + dy * dy;
                double k = len2 == 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - x[i]) * dx + (p[1] - y[i]) * dy) / len2));
                double off = Math.hypot(p[0] - x[i] - k * dx, p[1] - y[i] - k * dy);
                double at = along[i] + k * (along[i + 1] - along[i]);
                double cost = off + PER_METER_AWAY * Math.abs(at - expected);
                if (off <= maxOff && at >= from && at <= to && cost < best) {
                    best = cost;
                    place = at;
                }
            }
            return place;
        }

        /** Each segment's points, {lat, lon}: its ends, and the shape's points between them. */
        List<List<double[]>> parts() {
            List<List<double[]>> parts = new ArrayList<>();
            int i = 0;
            for (int s = 0; s < segments; s++) {
                double start = s * SEGMENT_METERS;
                double end = end(s);
                List<double[]> part = new ArrayList<>();
                part.add(at(start));
                while (i < along.length && along[i] <= start) {
                    i++;
                }
                for (; i < along.length && along[i] < end; i++) {
                    part.add(rounded(x[i], y[i]));
                }
                part.add(at(end));
                parts.add(part);
            }
            return parts;
        }

        private double[] at(double place) {
            int i = Arrays.binarySearch(along, place);
            if (i < 0) {
                i = -i - 2;
            }
            if (i >= x.length - 1) {
                return rounded(x[x.length - 1], y[y.length - 1]);
            }
            double k = (place - along[i]) / (along[i + 1] - along[i]);
            return rounded(x[i] + k * (x[i + 1] - x[i]), y[i] + k * (y[i + 1] - y[i]));
        }

        /** Five decimals of a degree: about a metre. */
        private static double[] rounded(double x, double y) {
            double[] p = Geo.latLon(x, y);
            return new double[] {Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5};
        }
    }

    /** A former shape's way counts as a shape's own while it is this close: the same side of the same street. */
    private static final double SAME_WAY_METERS = 25;

    /**
     * Where a line's segments lie on another shape: per segment the start and end along the other one, or null where it
     * goes another way.
     */
    static double[][] on(Line other, Line line) {
        double[][] on = new double[line.segments()][];
        double lastPlace = 0;
        double lastAlong = 0;
        double before = -1;
        for (int i = 0; i <= line.segments(); i++) {
            double along = i == line.segments() ? line.length() : i * SEGMENT_METERS;
            double[] p = line.at(along);
            double place = other.place(p[0], p[1], lastPlace, other.length(), lastPlace + along - lastAlong,
                    SAME_WAY_METERS);
            // About as long there as here: else there is a loop or a shortcut between.
            if (i > 0 && before >= 0 && place - before > SEGMENT_METERS / 4 && place - before < SEGMENT_METERS * 2) {
                on[i - 1] = new double[] {before, place};
            }
            if (place >= 0) {
                lastPlace = place;
                lastAlong = along;
            }
            before = place;
        }
        return on;
    }

    /** Runs of one shape added up: per part of the day (1 to 6; 0 stays empty) and segment. */
    static final class Sums {
        final Line line;
        final int[][] runs;
        /** Changes in delay, in seconds. */
        final double[][] gain;

        Sums(Line line) {
            this.line = line;
            this.runs = new int[DelayGeneration.BANDS.size()][line.segments()];
            this.gain = new double[DelayGeneration.BANDS.size()][line.segments()];
        }

        /**
         * Adds a run. Waiting at the first stop and the break after the last aren't part of it.
         *
         * @param reports  its buses' reports, in time order
         * @param departed when a bus left the first stop; null when not known: then once it moves on from where it was
         *                 first seen
         * @param arrived  when one was first seen near the last stop; null when none was
         */
        void add(List<Report> reports, Instant departed, Instant arrived) {
            double[] change = new double[line.segments()];
            int[] band = new int[line.segments()];
            Report last = null;
            double lastPlace = 0;
            // Where the bus is looked for: from the last place it was at, as far as it can have got since.
            Instant since = departed;
            double from = 0;
            boolean paired = false;
            boolean setOff = departed != null;
            double firstPlace = -1;
            for (Report r : reports) {
                if (departed != null && r.time().isBefore(departed)) {
                    continue;
                }
                if (r.usableDelay() == null || r.nextSeq() == null) {
                    paired = false;
                    continue;
                }
                double to = since == null ? line.length()
                        : from + AHEAD_METERS + MAX_METERS_PER_SECOND * seconds(since, r.time());
                double expected = since == null ? 0 : from;
                double place = line.place(r.lat(), r.lon(), Math.max(0, from - BACK_METERS), to, expected,
                        MAX_OFF_METERS);
                if (place < 0) {
                    paired = false;
                    continue;
                }
                place = Math.max(place, from);
                firstPlace = firstPlace < 0 ? place : firstPlace;
                setOff = setOff || place - firstPlace >= SET_OFF_METERS;
                if (arrived != null && last != null && r.time().isAfter(arrived)
                        && place - lastPlace < STILL_METERS) {
                    // Standing at its last stop: the break.
                    break;
                }
                if (setOff && paired && last.vehicleId() == r.vehicleId() && seconds(last.time(), r.time()) > 0
                        && Duration.between(last.time(), r.time()).compareTo(MAX_GAP) <= 0) {
                    spread(change, band, lastPlace, place, r.delay() - last.delay(),
                            DelayGeneration.band(last.time().getEpochSecond()));
                }
                last = r;
                lastPlace = place;
                since = r.time();
                from = place;
                paired = true;
            }
            for (int s = 0; s < change.length; s++) {
                if (band[s] > 0) {
                    runs[band[s]][s]++;
                    gain[band[s]][s] += change[s];
                }
            }
        }

        /**
         * Adds what was measured on another shape, where this one runs the same way ({@link DelayProfile#on}): a segment
         * gets the changes in delay on its stretch of the other, and that stretch's runs.
         */
        void addFrom(Sums other, double[][] on) {
            for (int s = 0; s < on.length; s++) {
                if (on[s] == null) {
                    continue;
                }
                double from = on[s][0];
                double to = on[s][1];
                for (int b = 0; b < runs.length; b++) {
                    double driven = 0;
                    for (int o = other.line.segment(from); o <= other.line.segment(to); o++) {
                        double start = o * SEGMENT_METERS;
                        double metres = Math.min(to, other.line.end(o)) - Math.max(from, start);
                        if (metres > 0) {
                            driven += other.runs[b][o] * metres / (to - from);
                            gain[b][s] += other.gain[b][o] * metres / (other.line.end(o) - start);
                        }
                    }
                    runs[b][s] += (int) Math.round(driven);
                }
            }
        }

        /** Gives a change in delay to the segments between two places; a segment keeps the part of the day it got first. */
        private void spread(double[] change, int[] band, double from, double to, int delta, int part) {
            int first = line.segment(from);
            if (to - from < STILL_METERS) {
                change[first] += delta;
                band[first] = band[first] == 0 ? part : band[first];
                return;
            }
            for (int s = first; s <= line.segment(to); s++) {
                double metres = Math.min(to, line.end(s)) - Math.max(from, s * SEGMENT_METERS);
                if (metres > 0) {
                    change[s] += delta * metres / (to - from);
                    band[s] = band[s] == 0 ? part : band[s];
                }
            }
        }

        private static double seconds(Instant from, Instant to) {
            return Duration.between(from, to).toMillis() / 1000.0;
        }
    }
}
