package com.transitanalytics.trips;

import com.transitanalytics.common.DaySummaries;
import com.transitanalytics.common.RecentCache;
import com.transitanalytics.common.WarmUp;
import com.transitanalytics.data.Shapes;
import com.transitanalytics.delays.DelayGeneration;
import com.transitanalytics.domain.CityTime;
import com.transitanalytics.dto.DelayProfileDto;
import com.transitanalytics.dto.RouteDetailDto;
import com.transitanalytics.routes.RouteDetailService;
import com.transitanalytics.trips.DelayProfile.Line;
import com.transitanalytics.trips.DelayProfile.Sums;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeSet;
import java.util.concurrent.locks.ReentrantLock;

import static com.transitanalytics.timetable.TimetableMath.round;

/**
 * Every route's {@link DelayProfile}, kept per service day in {@code route_delay_profile}. A day is worked out from its
 * recorded trips once they are built ({@link RecordedTrips}), and again when they are built again or the rules change:
 * so new days, days with late positions and days from before this existed are all filled the same way.
 */
@Service
public class DelayProfiles {

    private static final Logger log = LoggerFactory.getLogger(DelayProfiles.class);
    /** Kept until a day is added or a timetable imported (both are in the key), at most this long. */
    private static final Duration CACHE_FOR = Duration.ofHours(1);
    /** How far a stop may be from its route. */
    private static final double STOP_OFF_METERS = 200;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final RecordedTripStore trips;
    private final DaySummaries summaries;
    private final RouteDetailService routes;
    private final Shapes shapes;
    private final boolean readOnly;
    private final RecentCache<String, DelayProfileDto.Profile> profiles;
    private final ReentrantLock updating = new ReentrantLock();
    private final JsonMapper json = JsonMapper.builder().build();

    /** A day to be worked out, and when its recorded trips were built. */
    private record Pending(LocalDate day, Timestamp builtAt) {
    }

    private record Key(String route, String hash) {
    }

    public DelayProfiles(JdbcTemplate jdbc, PlatformTransactionManager transactions, RecordedTripStore trips,
                         DaySummaries summaries, RouteDetailService routes, Shapes shapes, Clock clock,
                         @Value("${app.read-only:false}") boolean readOnly) {
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(transactions);
        this.trips = trips;
        this.summaries = summaries;
        this.routes = routes;
        this.shapes = shapes;
        this.readOnly = readOnly;
        this.profiles = new RecentCache<>(clock, CACHE_FOR, 32);
    }

    // ---- Keeping them up to date ----------------------------------------------------------------------------

    /** At startup, in the background: the days not worked out yet (all of them, the first time). */
    @EventListener(value = ApplicationReadyEvent.class, condition = WarmUp.ENABLED)
    public void updateAtStartup() {
        WarmUp.inBackground("delay-profiles", DelayProfiles.class, this::update);
    }

    /**
     * Every hour, half an hour after the recorded trips' build: works out each day whose trips were built since, newest
     * first.
     *
     * @return how many days were worked out
     */
    @Scheduled(cron = "${app.delay-profiles.cron:0 50 * * * *}", zone = CityTime.ZONE_ID)
    public int update() {
        if (!trips.enabled() || readOnly || !updating.tryLock()) {
            return 0;
        }
        try {
            int count = 0;
            for (Pending p : pending()) {
                try {
                    workOut(p);
                    count++;
                } catch (RuntimeException ex) {
                    // The other days are worked out all the same; the next run tries this one again.
                    log.warn("Delay profiles of {} not worked out", p.day(), ex);
                }
            }
            return count;
        } finally {
            updating.unlock();
        }
    }

    private List<Pending> pending() {
        return jdbc.query("""
                SELECT d.service_day, d.built_at
                FROM recorded_trip_day d LEFT JOIN route_delay_profile_day p ON p.service_day = d.service_day
                WHERE d.positions <> ? AND d.logic = ?
                  AND (p.service_day IS NULL OR p.logic <> ? OR p.source_built_at <> d.built_at)
                ORDER BY d.service_day DESC""",
                (rs, i) -> new Pending(rs.getObject(1, LocalDate.class), rs.getTimestamp(2)),
                RecordedTripStore.RUNNING, TripBuilder.LOGIC, DelayProfile.LOGIC);
    }

    private void workOut(Pending pending) {
        long started = System.nanoTime();
        Date day = Date.valueOf(pending.day());
        Map<String, Line> lines = new HashMap<>();
        jdbc.query("""
                SELECT hash, points FROM recorded_trip_shape
                WHERE hash IN (SELECT shape_hash FROM recorded_trip WHERE service_day = ?)""", rs -> {
            double[][] points = json.readValue(rs.getString(2), double[][].class);
            if (points.length >= 2) {
                lines.put(rs.getString(1), new Line(List.of(points)));
            }
        }, day);
        Map<Key, Sums> sums = new LinkedHashMap<>();
        // One line at a time: a whole day's reports at once would take a lot of memory.
        for (String route : jdbc.queryForList("SELECT DISTINCT route FROM recorded_trip WHERE service_day = ?",
                String.class, day)) {
            // Alone, as other reports are, but not for the whole day: a page may be waiting for its turn.
            summaries.compute(() -> {
                addRuns(sums, lines, day, route);
                return null;
            });
            WarmUp.pauseNow();
        }
        List<Object[]> rows = new ArrayList<>();
        sums.forEach((key, s) -> {
            for (int band = 1; band < s.runs.length; band++) {
                if (Arrays.stream(s.runs[band]).anyMatch(n -> n > 0)) {
                    rows.add(new Object[] {day, key.route(), key.hash(), band,
                            Arrays.stream(s.runs[band]).boxed().toArray(Integer[]::new),
                            Arrays.stream(s.gain[band]).mapToObj(g -> (int) Math.round(g * 10)).toArray(Integer[]::new)});
                }
            }
        });
        transaction.executeWithoutResult(status -> {
            jdbc.update("DELETE FROM route_delay_profile WHERE service_day = ?", day);
            jdbc.batchUpdate("""
                    INSERT INTO route_delay_profile (service_day, route, shape_hash, band, runs, gain)
                    VALUES (?, ?, ?, ?, ?::smallint[], ?)""", rows);
            jdbc.update("""
                    INSERT INTO route_delay_profile_day (service_day, logic, source_built_at) VALUES (?, ?, ?)
                    ON CONFLICT (service_day) DO UPDATE SET logic = excluded.logic,
                        source_built_at = excluded.source_built_at, computed_at = clock_timestamp()""",
                    day, DelayProfile.LOGIC, pending.builtAt());
        });
        log.info("Delay profiles of {} worked out: {} rows in {} ms", pending.day(), rows.size(),
                (System.nanoTime() - started) / 1_000_000);
    }

    /** Adds a route's runs of a day to the sums of their shapes. */
    private void addRuns(Map<Key, Sums> sums, Map<String, Line> lines, Date day, String route) {
        jdbc.query("""
                SELECT shape_hash, path, actual_departure, actual_arrival FROM recorded_trip
                WHERE service_day = ? AND route = ? AND shape_hash IS NOT NULL AND reports > 0
                  AND kind <> 'not-recorded' AND detoured IS NOT TRUE""", rs -> {
            Line line = lines.get(rs.getString(1));
            if (line != null) {
                sums.computeIfAbsent(new Key(route, rs.getString(1)), k -> new Sums(line))
                        .add(TripPath.decode(rs.getBytes(2)), instant(rs.getTimestamp(3)),
                                instant(rs.getTimestamp(4)));
            }
        }, day, route);
    }

    private static Instant instant(Timestamp at) {
        return at == null ? null : at.toInstant();
    }

    // ---- One route ------------------------------------------------------------------------------------------

    /**
     * A route's variants of today's timetable with what was measured on them, all days added up. An import can redraw a
     * route, often by a metre: runs on a shape the timetable no longer has count too, where it went the same way.
     */
    public DelayProfileDto.Profile profile(String route) {
        String days = jdbc.queryForObject("SELECT count(*) || ':' || max(computed_at) FROM route_delay_profile_day",
                String.class);
        return profiles.get(route + "|" + days + "|" + shapes.busesVersion(), () -> read(route));
    }

    private DelayProfileDto.Profile read(String route) {
        RouteDetailService.Variants timetable = routes.variants(route);
        // The stored shapes are known by the hash of the feed's own points; the variants' are rounded.
        Map<String, List<double[]>> points = timetable.variants().isEmpty() ? Map.of()
                : shapes.of(timetable.feed(), timetable.variants().stream().map(RouteDetailDto.Variant::shapeId)
                        .filter(Objects::nonNull).toList());
        Map<RouteDetailDto.Variant, String> hashes = new LinkedHashMap<>();
        Map<String, Sums> current = new LinkedHashMap<>();
        for (RouteDetailDto.Variant v : timetable.variants()) {
            List<double[]> shape = v.shapeId() == null ? null : points.get(v.shapeId());
            if (shape != null && shape.size() >= 2) {
                String hash = RecordedTripStore.hash(shape);
                hashes.put(v, hash);
                current.computeIfAbsent(hash, h -> new Sums(new Line(shape)));
            }
        }
        TreeSet<LocalDate> days = new TreeSet<>();
        if (!current.isEmpty()) {
            Map<String, Sums> former = new HashMap<>();
            jdbc.query("""
                    SELECT hash, points FROM recorded_trip_shape
                    WHERE hash IN (SELECT shape_hash FROM route_delay_profile WHERE route = ?)""", rs -> {
                String hash = rs.getString(1);
                double[][] shape = json.readValue(rs.getString(2), double[][].class);
                if (!current.containsKey(hash) && shape.length >= 2) {
                    former.put(hash, new Sums(new Line(List.of(shape))));
                }
            }, route);
            Map<String, TreeSet<LocalDate>> daysOf = new HashMap<>();
            current.forEach((hash, sums) -> days.addAll(addStored(sums, route, hash)));
            former.forEach((hash, sums) -> daysOf.put(hash, addStored(sums, route, hash)));
            former.forEach((hash, sums) -> {
                if (carryOver(sums, current.values())) {
                    days.addAll(daysOf.get(hash));
                }
            });
        }
        List<DelayProfileDto.Variant> variants = new ArrayList<>();
        hashes.forEach((v, hash) -> {
            Sums sums = current.get(hash);
            if (Arrays.stream(sums.runs[0]).anyMatch(n -> n > 0)) {
                variants.add(variant(v, sums));
            }
        });
        return new DelayProfileDto.Profile(route, days.size(), days.isEmpty() ? null : days.first(),
                days.isEmpty() ? null : days.last(), (int) DelayProfile.SEGMENT_METERS, DelayGeneration.BANDS,
                variants);
    }

    /** At least this share of the longer of two shapes must be the same way for one to be the other, redrawn. */
    private static final double SAME_ROUTE_SHARE = 0.5;

    /** Adds a former shape's runs to the variant most like it; false when none is ({@link #SAME_ROUTE_SHARE}). */
    static boolean carryOver(Sums former, Iterable<Sums> variants) {
        Sums best = null;
        double[][] bestOn = null;
        double bestShare = SAME_ROUTE_SHARE;
        for (Sums v : variants) {
            double[][] on = DelayProfile.on(former.line, v.line);
            double share = (double) Arrays.stream(on).filter(Objects::nonNull).count()
                    / Math.max(v.line.segments(), former.line.segments());
            if (share >= bestShare) {
                best = v;
                bestOn = on;
                bestShare = share;
            }
        }
        if (best != null) {
            best.addFrom(former, bestOn);
        }
        return best != null;
    }

    /** Adds up the stored days of a shape, the whole day at 0, and tells which they are. */
    private TreeSet<LocalDate> addStored(Sums sums, String route, String hash) {
        TreeSet<LocalDate> days = new TreeSet<>();
        jdbc.query("SELECT service_day, band, runs, gain FROM route_delay_profile WHERE route = ? AND shape_hash = ?",
                rs -> {
                    int band = rs.getInt(2);
                    Number[] runs = (Number[]) rs.getArray(3).getArray();
                    Number[] gain = (Number[]) rs.getArray(4).getArray();
                    if (runs.length != sums.line.segments()) {
                        // Cut with older rules: the day is about to be worked out again.
                        return;
                    }
                    days.add(rs.getObject(1, LocalDate.class));
                    for (int s = 0; s < runs.length; s++) {
                        for (int b : new int[] {0, band}) {
                            sums.runs[b][s] += runs[s].intValue();
                            sums.gain[b][s] += gain[s].intValue() / 10.0;
                        }
                    }
                }, route, hash);
        return days;
    }

    private static DelayProfileDto.Variant variant(RouteDetailDto.Variant v, Sums sums) {
        List<List<Double>> means = new ArrayList<>();
        for (int b = 0; b < sums.runs.length; b++) {
            List<Double> mean = new ArrayList<>();
            for (int s = 0; s < sums.line.segments(); s++) {
                mean.add(sums.runs[b][s] == 0 ? null : (Double) round(sums.gain[b][s] / sums.runs[b][s], 1));
            }
            means.add(Collections.unmodifiableList(mean));
        }
        return new DelayProfileDto.Variant(v.direction(), v.shapeId(), v.headsign(), v.kind(), v.firstStop(),
                v.lastStop(), v.km(), sums.line.parts(), List.of(sums.runs), means, stops(v.stops(), sums.line));
    }

    /** The stops placed on the route, in order: each about as far along as the timetable has it. */
    static List<DelayProfileDto.Stop> stops(List<RouteDetailDto.StopPoint> stops, Line line) {
        double km = stops.isEmpty() ? 0 : stops.get(stops.size() - 1).km();
        List<DelayProfileDto.Stop> placed = new ArrayList<>();
        double last = 0;
        for (RouteDetailDto.StopPoint s : stops) {
            if (s.lat() == null || s.lon() == null) {
                continue;
            }
            double expected = km > 0 ? s.km() / km * line.length() : last;
            double place = line.place(s.lat(), s.lon(), last, line.length(), expected, STOP_OFF_METERS);
            if (place >= 0) {
                last = place;
                placed.add(new DelayProfileDto.Stop(s.name(), s.lat(), s.lon(), line.segment(place)));
            }
        }
        return placed;
    }
}
