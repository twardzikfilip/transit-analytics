package com.transitanalytics.trips;

import com.transitanalytics.common.ServiceDayCache;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.dto.TripRunDto;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Array;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/** Recorded trips ({@code recorded_trip}, {@code recorded_trip_shape}, {@code recorded_trip_day}): read and written. */
@Repository
public class RecordedTripStore {

    /** A day's row of trips worked out while it ran: only its settled trips, built again once it is over. */
    static final long RUNNING = -1;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final boolean enabled;
    private final JsonMapper json = JsonMapper.builder().build();

    public RecordedTripStore(JdbcTemplate jdbc, PlatformTransactionManager transactions,
                             @Value("${app.recorded-trips.enabled:true}") boolean enabled) {
        this.jdbc = jdbc;
        this.transaction = transactions == null ? null : new TransactionTemplate(transactions);
        this.enabled = enabled;
    }

    /** Keeps nothing: every trip is worked out live. */
    public static RecordedTripStore none() {
        return new RecordedTripStore(null, null, false);
    }

    /** Whether trips are kept at all ({@code app.recorded-trips.enabled}); when not, every trip is worked out live. */
    public boolean enabled() {
        return enabled;
    }

    /** A kept trip's key in SQL, spelt as {@link TripAnomalies#key}. */
    private static final String KEY = "route || '|' || trip_id";
    private static final String DAY_COLUMNS = "service_day, logic, positions, trips, complete";
    private static final RowMapper<DayState> DAY = (rs, i) -> new DayState(rs.getObject(1, LocalDate.class),
            rs.getInt(2), rs.getLong(3), rs.getInt(4), rs.getBoolean(5));

    /**
     * A built day.
     *
     * @param positions the positions it was built from; {@link #RUNNING} while it ran
     * @param complete  whether its trips are all the day's: false while it ran, or when an import dropped trips judged
     *                  before (their outcomes stay in {@code day_summary})
     */
    public record DayState(LocalDate day, int logic, long positions, int trips, boolean complete) {

        /** Built over, with the current rules, from all its positions. */
        public boolean built() {
            return logic == TripBuilder.LOGIC && positions != RUNNING;
        }
    }

    /** Every built day, by day. */
    public Map<LocalDate, DayState> days() {
        if (!enabled) {
            return Map.of();
        }
        Map<LocalDate, DayState> days = new LinkedHashMap<>();
        jdbc.query("SELECT " + DAY_COLUMNS + " FROM recorded_trip_day ORDER BY service_day", DAY)
                .forEach(d -> days.put(d.day(), d));
        return days;
    }

    public Optional<DayState> day(LocalDate day) {
        if (!enabled) {
            return Optional.empty();
        }
        return jdbc.query("SELECT " + DAY_COLUMNS + " FROM recorded_trip_day WHERE service_day = ?", DAY,
                Date.valueOf(day)).stream().findFirst();
    }

    /** The keys ({@link TripAnomalies#key}) of a day's trips kept with the current rules. */
    public Set<String> keys(LocalDate day) {
        if (!enabled) {
            return Set.of();
        }
        return Set.copyOf(jdbc.queryForList("SELECT " + KEY + " FROM recorded_trip WHERE service_day = ? AND logic = ?",
                String.class, Date.valueOf(day), TripBuilder.LOGIC));
    }

    /** The keys of all a day's kept trips, whatever rules they were kept with. */
    public Set<String> allKeys(LocalDate day) {
        if (!enabled) {
            return Set.of();
        }
        return Set.copyOf(jdbc.queryForList("SELECT " + KEY + " FROM recorded_trip WHERE service_day = ?",
                String.class, Date.valueOf(day)));
    }

    /** The feeds a day's kept trips are from. */
    public Set<String> feeds(LocalDate day) {
        if (!enabled) {
            return Set.of();
        }
        return Set.copyOf(jdbc.queryForList(
                "SELECT DISTINCT feed FROM recorded_trip WHERE service_day = ? AND feed IS NOT NULL", String.class,
                Date.valueOf(day)));
    }

    /** A feed's kept trips of a day as they were scheduled ({@link #schedule(ScheduledTrip)}), by key. */
    public Map<String, String> schedules(LocalDate day, String feed) {
        Map<String, String> schedules = new HashMap<>();
        if (enabled) {
            jdbc.query("SELECT " + KEY + """
                    , arrival, (SELECT string_agg(concat_ws(' ', s->>'scheduled', round((s->>'lat')::numeric, 4),
                                                  round((s->>'lon')::numeric, 4)), ',' ORDER BY i)
                                FROM jsonb_array_elements(stops) WITH ORDINALITY AS e(s, i))
                    FROM recorded_trip WHERE service_day = ? AND feed = ?""",
                    rs -> {
                        schedules.put(rs.getString(1), rs.getTimestamp(2).toInstant() + "|" + rs.getString(3));
                    }, Date.valueOf(day), feed);
        }
        return schedules;
    }

    /**
     * A trip's arrival and its stops' times and places (to about 10 m): the same text for the same schedule. Without the
     * stops' names: a feed may rename a stop that other feeds' trips share.
     */
    static String schedule(ScheduledTrip trip) {
        return trip.arrival() + "|" + IntStream.range(0, trip.size())
                .mapToObj(i -> trip.departure().plusSeconds(trip.offsets()[i]) + " " + degrees(trip, i, 0) + " "
                        + degrees(trip, i, 1))
                .collect(Collectors.joining(","));
    }

    private static String degrees(ScheduledTrip trip, int stop, int axis) {
        double value = trip.places() == null ? 0 : trip.places()[stop][axis];
        return BigDecimal.valueOf(value).setScale(4, RoundingMode.HALF_UP).toPlainString();
    }

    /** The feeds whose last import the kept trips weren't compared with yet, with when that import was. */
    public Map<String, Timestamp> notCompared() {
        Map<String, Timestamp> feeds = new HashMap<>();
        if (enabled) {
            jdbc.query("""
                    SELECT feed, imported_at FROM gtfs_feed_import
                    WHERE trips_compared_at IS DISTINCT FROM imported_at""",
                    rs -> {
                        feeds.put(rs.getString(1), rs.getTimestamp(2));
                    });
        }
        return feeds;
    }

    /** Remembers that the kept trips were compared with a feed's import. */
    public void compared(String feed, Timestamp importedAt) {
        jdbc.update("UPDATE gtfs_feed_import SET trips_compared_at = ? WHERE feed = ?", importedAt, feed);
    }

    /** Some feeds' kept trips of a day as they were scheduled, with only their last stop; of one brigade (null: all). */
    List<ScheduledTrip> scheduled(LocalDate day, String brigade, Set<String> feeds) {
        return jdbc.query("""
                        SELECT trip_id, route, brigade, headsign, departure, arrival, feed, run->'trip'->>'to' AS last
                        FROM recorded_trip
                        WHERE service_day = ? AND feed = ANY (?) AND (?::text IS NULL OR brigade = ?)""",
                (rs, i) -> new ScheduledTrip(rs.getString("trip_id"), rs.getString("route"), rs.getString("brigade"),
                        rs.getString("headsign"), instant(rs, "departure"), instant(rs, "arrival"), new int[] {1},
                        new String[] {rs.getString("last")}, new int[] {0}, null, null, null, null,
                        rs.getString("feed")),
                Date.valueOf(day), feeds.toArray(String[]::new), brigade, brigade);
    }

    /** Some of a day's kept trips (by key) as Trips lists them; those not kept are left out. */
    public Map<String, TripRunDto.Trip> runs(LocalDate day, Collection<String> keys) {
        return runs(day, keys, " AND logic = " + TripBuilder.LOGIC);
    }

    /** As {@link #runs}, whatever rules they were kept with: for trips the timetable lacks now ({@link DayTrips}). */
    public Map<String, TripRunDto.Trip> runsOfAnyRules(LocalDate day, Collection<String> keys) {
        return runs(day, keys, "");
    }

    private Map<String, TripRunDto.Trip> runs(LocalDate day, Collection<String> keys, String rules) {
        if (!enabled || keys.isEmpty()) {
            return Map.of();
        }
        Map<String, TripRunDto.Trip> runs = new HashMap<>();
        jdbc.query("""
                        SELECT %1$s AS key, run FROM recorded_trip
                        WHERE service_day = ? AND %1$s = ANY (?)""".formatted(KEY) + rules,
                rs -> {
                    runs.put(rs.getString(1), json.readValue(rs.getString(2), TripRunDto.Trip.class));
                }, Date.valueOf(day), keys.toArray(String[]::new));
        return runs;
    }

    /** A brigade's trip of a day kept with the current rules, whole. */
    public Optional<RecordedTrip> trip(LocalDate day, String brigade, String tripId) {
        return readTrip(day, brigade, tripId, " AND t.logic = " + TripBuilder.LOGIC);
    }

    /**
     * As {@link #trip}, whatever rules it was kept with: for a trip an import dropped from the timetable, which can't
     * be built again.
     */
    public Optional<RecordedTrip> tripOfAnyRules(LocalDate day, String brigade, String tripId) {
        return readTrip(day, brigade, tripId, "");
    }

    private Optional<RecordedTrip> readTrip(LocalDate day, String brigade, String tripId, String rules) {
        if (!enabled) {
            return Optional.empty();
        }
        return jdbc.query("""
                        SELECT t.*, s.points FROM recorded_trip t LEFT JOIN recorded_trip_shape s ON s.hash = t.shape_hash
                        WHERE t.service_day = ? AND t.brigade = ? AND t.trip_id = ?""" + rules,
                (rs, i) -> read(rs), Date.valueOf(day), brigade, tripId).stream().findFirst();
    }

    /**
     * A day's outcomes, when the day is built over with the current rules and has all its trips; else empty (the
     * outcomes come from elsewhere then).
     */
    public Optional<List<Outcome>> outcomes(LocalDate day) {
        if (!enabled || day(day).filter(d -> d.built() && d.complete()).isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(jdbc.query(
                "SELECT outcome FROM recorded_trip WHERE service_day = ? AND outcome IS NOT NULL ORDER BY departure",
                (rs, i) -> json.readValue(rs.getString(1), Outcome.class), Date.valueOf(day)));
    }

    /**
     * Replaces a day's trips with these, built from {@code positions} positions. Others kept before stay as they were
     * kept (an import dropped them), but those {@code superseded}: their feed has other trips in their place now.
     */
    public void replace(LocalDate day, List<RecordedTrip> trips, Set<String> superseded, long positions,
                        boolean complete) {
        if (!enabled) {
            return;
        }
        transaction.executeWithoutResult(status -> {
            delete(day, trips);
            drop(day, superseded);
            insert(trips);
            jdbc.update("""
                    INSERT INTO recorded_trip_day (service_day, logic, positions, trips, complete, built_at)
                    VALUES (?, ?, ?, (SELECT count(*) FROM recorded_trip WHERE service_day = ?), ?, now())
                    ON CONFLICT (service_day) DO UPDATE SET logic = excluded.logic, positions = excluded.positions,
                        trips = excluded.trips, complete = excluded.complete, built_at = excluded.built_at""",
                    Date.valueOf(day), TripBuilder.LOGIC, positions, Date.valueOf(day), complete);
        });
    }

    /** Drops some of a day's kept trips, by key. */
    public void drop(LocalDate day, Set<String> keys) {
        if (enabled && !keys.isEmpty()) {
            jdbc.update("DELETE FROM recorded_trip WHERE service_day = ? AND " + KEY + " = ANY (?)", Date.valueOf(day),
                    keys.toArray(String[]::new));
        }
    }

    private void delete(LocalDate day, List<RecordedTrip> trips) {
        jdbc.batchUpdate("DELETE FROM recorded_trip WHERE service_day = ? AND route = ? AND trip_id = ?",
                trips.stream().map(t -> new Object[] {Date.valueOf(day), t.route(), t.tripId()}).toList());
    }

    /** Adds (or replaces) some settled trips of a day that still runs. */
    public void add(LocalDate day, List<RecordedTrip> trips) {
        if (!enabled || trips.isEmpty()) {
            return;
        }
        transaction.executeWithoutResult(status -> {
            jdbc.update("""
                    INSERT INTO recorded_trip_day (service_day, logic, positions, trips, complete, built_at)
                    VALUES (?, ?, ?, 0, false, now())
                    ON CONFLICT (service_day) DO NOTHING""", Date.valueOf(day), TripBuilder.LOGIC, RUNNING);
            delete(day, trips);
            insert(trips);
            jdbc.update("""
                    UPDATE recorded_trip_day SET trips = (SELECT count(*) FROM recorded_trip WHERE service_day = ?)
                    WHERE service_day = ?""", Date.valueOf(day), Date.valueOf(day));
        });
    }

    /** The positions recorded on a service day now. */
    public long positions(LocalDate day) {
        return ServiceDayCache.positionCount(jdbc).apply(ServiceDay.start(day), ServiceDay.start(day.plusDays(1)));
    }

    /** Forgets that a day is built, so it is built again; its trips stay until then. */
    public void forget(LocalDate day) {
        if (enabled) {
            jdbc.update("DELETE FROM recorded_trip_day WHERE service_day = ?", Date.valueOf(day));
        }
    }

    private void insert(List<RecordedTrip> trips) {
        Map<String, List<double[]>> shapes = new LinkedHashMap<>();
        List<String> hashes = trips.stream().map(t -> {
            if (t.shape().isEmpty()) {
                return null;
            }
            String hash = hash(t.shape());
            shapes.putIfAbsent(hash, t.shape());
            return hash;
        }).toList();
        jdbc.batchUpdate("INSERT INTO recorded_trip_shape (hash, points) VALUES (?, ?::jsonb) ON CONFLICT DO NOTHING",
                shapes.entrySet().stream()
                        .map(e -> new Object[] {e.getKey(), json.writeValueAsString(e.getValue())}).toList());
        jdbc.batchUpdate("""
                INSERT INTO recorded_trip (service_day, route, trip_id, brigade, headsign, departure, arrival, kind,
                    vehicles, first_seen, last_seen, start_delay, end_delay, max_delay, average_kmh, distance_m,
                    reports, run, outcome, stops, shape_hash, path, logic, direction, scheduled_seconds, from_stop,
                    to_stop, actual_departure, actual_arrival, actual_seconds, min_delay, standing_seconds,
                    standing_away_seconds, dwell_seconds, dwell_stops, max_gap_s, stop_delay, stop_dwell, stop_passed,
                    vehicle_changed, detoured, feed)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?::jsonb, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                new BatchPreparedStatementSetter() {
                    @Override
                    public void setValues(PreparedStatement ps, int i) throws SQLException {
                        RecordedTrip t = trips.get(i);
                        ps.setDate(1, Date.valueOf(t.day()));
                        ps.setString(2, t.route());
                        ps.setString(3, t.tripId());
                        ps.setString(4, t.brigade());
                        ps.setString(5, t.headsign());
                        ps.setTimestamp(6, Timestamp.from(t.departure()));
                        ps.setTimestamp(7, Timestamp.from(t.arrival()));
                        ps.setString(8, t.kind());
                        ps.setArray(9, ps.getConnection().createArrayOf("text", t.vehicles().toArray()));
                        ps.setTimestamp(10, timestamp(t.firstSeen()));
                        ps.setTimestamp(11, timestamp(t.lastSeen()));
                        ps.setObject(12, t.startDelay(), Types.INTEGER);
                        ps.setObject(13, t.endDelay(), Types.INTEGER);
                        ps.setObject(14, t.maxDelay(), Types.INTEGER);
                        ps.setObject(15, t.averageKmh(), Types.INTEGER);
                        ps.setObject(16, t.distanceM(), Types.INTEGER);
                        ps.setInt(17, t.reports().size());
                        ps.setString(18, json.writeValueAsString(t.run()));
                        ps.setString(19, t.outcome() == null ? null : json.writeValueAsString(t.outcome()));
                        ps.setString(20, json.writeValueAsString(t.stops()));
                        ps.setString(21, hashes.get(i));
                        ps.setBytes(22, TripPath.encode(t.reports()));
                        ps.setInt(23, TripBuilder.LOGIC);
                        ps.setString(setStats(ps, 24, t.stats()), t.feed());
                    }

                    @Override
                    public int getBatchSize() {
                        return trips.size();
                    }
                });
    }

    private RecordedTrip read(ResultSet rs) throws SQLException {
        String outcome = rs.getString("outcome");
        String points = rs.getString("points");
        String[] vehicles = (String[]) rs.getArray("vehicles").getArray();
        return new RecordedTrip(rs.getObject("service_day", LocalDate.class), rs.getString("route"),
                rs.getString("trip_id"), rs.getString("feed"), rs.getString("brigade"), rs.getString("headsign"),
                instant(rs, "departure"), instant(rs, "arrival"), rs.getString("kind"), List.of(vehicles),
                instant(rs, "first_seen"), instant(rs, "last_seen"), integer(rs, "start_delay"),
                integer(rs, "end_delay"), integer(rs, "max_delay"), integer(rs, "average_kmh"),
                integer(rs, "distance_m"), stats(rs), json.readValue(rs.getString("run"), TripRunDto.Trip.class),
                outcome == null ? null : json.readValue(outcome, Outcome.class),
                json.readValue(rs.getString("stops"), new TypeReference<List<TripRunDto.DetailStop>>() { }),
                points == null ? List.of() : json.readValue(points, new TypeReference<List<double[]>>() { }),
                TripPath.decode(rs.getBytes("path")));
    }

    /** Sets the figures' parameters from the {@code first} on; the number of the next one. */
    private static int setStats(PreparedStatement ps, int first, TripStats s) throws SQLException {
        int i = first;
        for (Integer value : new Integer[] {s.direction(), s.scheduledSeconds(), s.fromStop(), s.toStop()}) {
            ps.setObject(i++, value, Types.INTEGER);
        }
        ps.setTimestamp(i++, timestamp(s.actualDeparture()));
        ps.setTimestamp(i++, timestamp(s.actualArrival()));
        for (Integer value : new Integer[] {s.actualSeconds(), s.minDelay(), s.standingSeconds(),
                s.standingAwaySeconds(), s.dwellSeconds(), s.dwellStops(), s.maxGapSeconds()}) {
            ps.setObject(i++, value, Types.INTEGER);
        }
        ps.setArray(i++, array(ps, "int4", s.stopDelays()));
        ps.setArray(i++, array(ps, "int2", s.stopDwells()));
        ps.setArray(i++, array(ps, "int4", s.stopPassed()));
        ps.setObject(i++, s.vehicleChanged(), Types.BOOLEAN);
        ps.setObject(i++, s.detoured(), Types.BOOLEAN);
        return i;
    }

    private static TripStats stats(ResultSet rs) throws SQLException {
        return new TripStats(integer(rs, "direction"), integer(rs, "scheduled_seconds"), integer(rs, "from_stop"),
                integer(rs, "to_stop"), instant(rs, "actual_departure"), instant(rs, "actual_arrival"),
                integer(rs, "actual_seconds"), integer(rs, "min_delay"), integer(rs, "standing_seconds"),
                integer(rs, "standing_away_seconds"), integer(rs, "dwell_seconds"),
                integer(rs, "dwell_stops"), integer(rs, "max_gap_s"),
                integers(rs, "stop_delay"), integers(rs, "stop_dwell"), integers(rs, "stop_passed"),
                rs.getObject("vehicle_changed", Boolean.class),
                rs.getObject("detoured", Boolean.class));
    }

    private static Array array(PreparedStatement ps, String type, List<Integer> values) throws SQLException {
        return values == null ? null : ps.getConnection().createArrayOf(type, values.toArray());
    }

    /** An array column's numbers (some may be null); null when the column is. */
    private static List<Integer> integers(ResultSet rs, String column) throws SQLException {
        Array array = rs.getArray(column);
        return array == null ? null : Arrays.stream((Object[]) array.getArray())
                .map(v -> v == null ? null : ((Number) v).intValue()).toList();
    }

    /** A shape's key: the SHA-1 of its points. */
    static String hash(List<double[]> points) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-1");
            sha.update(points.stream().map(p -> p[0] + "," + p[1]).collect(Collectors.joining(";"))
                    .getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(sha.digest());
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static Timestamp timestamp(Instant at) {
        return at == null ? null : Timestamp.from(at);
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp at = rs.getTimestamp(column);
        return at == null ? null : at.toInstant();
    }

    private static Integer integer(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }
}
