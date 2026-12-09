package com.transitanalytics.trips;

import com.transitanalytics.data.Report;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * A trip's reports in a compact binary form, without losing anything a {@link Report} holds: about 7 bytes a report
 * instead of a database row.
 *
 * <p>Layout (every number a varint; signed ones zig-zag encoded): the version; the number of reports; the first
 * report's time (epoch ms); the buses (id and number); the (route, brigade, headsign) combinations; then each report as
 * flags, its time since the report before (ms), latitude and longitude as micro-degrees since the report before
 * (exact: the feed gives 6 decimals), its delay and next stop's sequence since the last ones given, and the bus's and
 * the combination's index when they change. Strings are their UTF-8 bytes after their length plus one (0: null).
 */
public final class TripPath {

    /** The layout's version, the first byte. */
    static final int VERSION = 1;

    private static final int NO_DELAY = 1;
    private static final int NO_SEQ = 2;
    private static final int OTHER_BUS = 4;
    private static final int OTHER_NAMES = 8;

    private TripPath() {
    }

    private record Bus(long id, String number) {
    }

    private record Names(String route, String brigade, String headsign) {
    }

    /** The reports, in time order (as given), encoded. */
    public static byte[] encode(List<Report> reports) {
        List<Bus> buses = new ArrayList<>();
        Map<Bus, Integer> busIndex = new HashMap<>();
        List<Names> names = new ArrayList<>();
        Map<Names, Integer> namesIndex = new HashMap<>();
        // Each report's bus and names, as indexes into the header's lists.
        int[] busOf = new int[reports.size()];
        int[] namesOf = new int[reports.size()];
        for (int i = 0; i < reports.size(); i++) {
            Report r = reports.get(i);
            busOf[i] = busIndex.computeIfAbsent(new Bus(r.vehicleId(), r.vehicle()), b -> {
                buses.add(b);
                return buses.size() - 1;
            });
            namesOf[i] = namesIndex.computeIfAbsent(new Names(r.route(), r.brigade(), r.headsign()), n -> {
                names.add(n);
                return names.size() - 1;
            });
        }
        Out out = new Out();
        out.unsigned(VERSION);
        out.unsigned(reports.size());
        if (reports.isEmpty()) {
            return out.bytes();
        }
        out.signed(reports.get(0).time().toEpochMilli());
        out.unsigned(buses.size());
        for (Bus b : buses) {
            out.signed(b.id());
            out.string(b.number());
        }
        out.unsigned(names.size());
        for (Names n : names) {
            out.string(n.route());
            out.string(n.brigade());
            out.string(n.headsign());
        }
        long time = reports.get(0).time().toEpochMilli();
        long lat = 0;
        long lon = 0;
        long delay = 0;
        long seq = 0;
        int bus = 0;
        int name = 0;
        for (int i = 0; i < reports.size(); i++) {
            Report r = reports.get(i);
            int b = busOf[i];
            int n = namesOf[i];
            int flags = (r.delay() == null ? NO_DELAY : 0) | (r.nextSeq() == null ? NO_SEQ : 0)
                    | (b != bus ? OTHER_BUS : 0) | (n != name ? OTHER_NAMES : 0);
            out.unsigned(flags);
            long t = r.time().toEpochMilli();
            out.signed(t - time);
            time = t;
            long la = micro(r.lat());
            long lo = micro(r.lon());
            out.signed(la - lat);
            out.signed(lo - lon);
            lat = la;
            lon = lo;
            if (r.delay() != null) {
                out.signed(r.delay() - delay);
                delay = r.delay();
            }
            if (r.nextSeq() != null) {
                out.signed(r.nextSeq() - seq);
                seq = r.nextSeq();
            }
            if (b != bus) {
                out.unsigned(b);
                bus = b;
            }
            if (n != name) {
                out.unsigned(n);
                name = n;
            }
        }
        return out.bytes();
    }

    /** The reports encoded by {@link #encode}. */
    public static List<Report> decode(byte[] bytes) {
        In in = new In(bytes);
        int version = (int) in.unsigned();
        if (version != VERSION) {
            throw new IllegalArgumentException("Unknown trip path version " + version);
        }
        int count = (int) in.unsigned();
        List<Report> reports = new ArrayList<>(count);
        if (count == 0) {
            return reports;
        }
        long time = in.signed();
        List<Bus> buses = new ArrayList<>();
        for (int i = (int) in.unsigned(); i > 0; i--) {
            buses.add(new Bus(in.signed(), in.string()));
        }
        List<Names> names = new ArrayList<>();
        for (int i = (int) in.unsigned(); i > 0; i--) {
            names.add(new Names(in.string(), in.string(), in.string()));
        }
        long lat = 0;
        long lon = 0;
        long delay = 0;
        long seq = 0;
        int bus = 0;
        int name = 0;
        for (int i = 0; i < count; i++) {
            int flags = (int) in.unsigned();
            time += in.signed();
            lat += in.signed();
            lon += in.signed();
            Integer d = null;
            if ((flags & NO_DELAY) == 0) {
                delay += in.signed();
                d = (int) delay;
            }
            Integer s = null;
            if ((flags & NO_SEQ) == 0) {
                seq += in.signed();
                s = (int) seq;
            }
            if ((flags & OTHER_BUS) != 0) {
                bus = (int) in.unsigned();
            }
            if ((flags & OTHER_NAMES) != 0) {
                name = (int) in.unsigned();
            }
            Bus b = buses.get(bus);
            Names n = names.get(name);
            reports.add(new Report(b.id(), b.number(), Instant.ofEpochMilli(time), n.route(), n.brigade(),
                    n.headsign(), d, s, lat / 1e6, lon / 1e6));
        }
        return reports;
    }

    /** Whether the reports survive encoding unchanged: coordinates with more than 6 decimals don't, exactly. */
    static boolean exact(List<Report> reports) {
        return Objects.equals(decode(encode(reports)), reports);
    }

    private static long micro(double degrees) {
        return Math.round(degrees * 1e6);
    }

    private static final class Out {
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();

        void unsigned(long value) {
            while ((value & ~0x7FL) != 0) {
                bytes.write((int) ((value & 0x7F) | 0x80));
                value >>>= 7;
            }
            bytes.write((int) value);
        }

        void signed(long value) {
            unsigned((value << 1) ^ (value >> 63));
        }

        void string(String s) {
            if (s == null) {
                unsigned(0);
                return;
            }
            byte[] utf8 = s.getBytes(StandardCharsets.UTF_8);
            unsigned(utf8.length + 1L);
            bytes.writeBytes(utf8);
        }

        byte[] bytes() {
            return bytes.toByteArray();
        }
    }

    private static final class In {
        private final byte[] bytes;
        private int at;

        In(byte[] bytes) {
            this.bytes = bytes;
        }

        long unsigned() {
            long value = 0;
            int shift = 0;
            while (true) {
                byte b = bytes[at++];
                value |= (long) (b & 0x7F) << shift;
                if ((b & 0x80) == 0) {
                    return value;
                }
                shift += 7;
            }
        }

        long signed() {
            long raw = unsigned();
            return (raw >>> 1) ^ -(raw & 1);
        }

        String string() {
            int length = (int) unsigned();
            if (length == 0) {
                return null;
            }
            String s = new String(bytes, at, length - 1, StandardCharsets.UTF_8);
            at += length - 1;
            return s;
        }
    }
}
