package com.transitanalytics.trips;

import com.transitanalytics.DbIntegrationTest;
import com.transitanalytics.TimetableFixture;
import com.transitanalytics.common.DaySummaries;
import com.transitanalytics.common.NotFoundException;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.Shapes;
import com.transitanalytics.dto.DelayProfileDto;
import com.transitanalytics.routes.RouteDetailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

/** Route DP-RT with recorded trips of January 2099, driven along the first kilometre of its shape. Rolled back. */
@DbIntegrationTest
@Transactional
class DelayProfilesIntegrationTest {

    private static final LocalDate MONDAY = LocalDate.of(2099, 1, 5);
    private static final int MORNING_PEAK = 2;
    private static final int MIDDAY = 3;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PlatformTransactionManager transactions;

    @Autowired
    RouteDetailService routes;

    @Autowired
    Shapes shapes;

    private DelayProfiles profiles;
    private String hash;

    @BeforeEach
    void timetable() {
        // What other tests or runs left behind waits too: only this test's days count.
        jdbc.update("DELETE FROM recorded_trip_day");
        jdbc.update("DELETE FROM route_delay_profile_day");
        var timetable = new TimetableFixture(jdbc, "DP");
        long route = timetable.route("DP-RT", "DP-RT");
        timetable.shape("DP-S");
        jdbc.update("""
                INSERT INTO stop (gtfs_id, code, name, latitude, longitude) VALUES
                    ('DP1', 'DP1', 'DP 1', 53.1, 23.1), ('DP2', 'DP2', 'DP 2', 53.2, 23.2)""");
        timetable.trip(route, "DP-1", 0, "DP 2", "DP-S", "07:00", 20, "DP1:0", "DP2:13");
        List<double[]> points = List.of(new double[] {53.1, 23.1}, new double[] {53.2, 23.2});
        hash = RecordedTripStore.hash(points);
        jdbc.update("INSERT INTO recorded_trip_shape (hash, points) VALUES (?, '[[53.1,23.1],[53.2,23.2]]') "
                + "ON CONFLICT DO NOTHING", hash);
        profiles = profiles(false);
    }

    private DelayProfiles profiles(boolean readOnly) {
        return new DelayProfiles(jdbc, transactions, new RecordedTripStore(jdbc, transactions, true),
                DaySummaries.none(), routes, shapes, Clock.systemUTC(), readOnly);
    }

    @Test
    void addsUpTheDaysAndKeepsThePartsOfTheDayApart() {
        trip(MONDAY, "a", "07:00", 10, "completed", false);
        trip(MONDAY, "b", "12:00", -10, "completed", false);
        trip(MONDAY.plusDays(1), "a", "07:00", 40, "completed", false);
        // Not measured: a detour, and a trip the feed told nothing of.
        trip(MONDAY, "c", "07:20", 500, "detour", true);
        trip(MONDAY, "d", "07:40", 500, "not-recorded", null);
        built(MONDAY, 1);
        built(MONDAY.plusDays(1), 1);

        assertThat(profiles.update()).isEqualTo(2);
        assertThat(profiles.update()).as("nothing new").isZero();

        DelayProfileDto.Profile profile = profiles.profile("DP-RT");
        assertThat(profile.days()).isEqualTo(2);
        assertThat(profile.first()).isEqualTo(MONDAY);
        assertThat(profile.last()).isEqualTo(MONDAY.plusDays(1));
        DelayProfileDto.Variant v = profile.variants().get(0);
        assertThat(profile.variants()).hasSize(1);
        assertThat(v.kind()).isEqualTo("main");
        assertThat(v.segments()).hasSameSizeAs(v.gain().get(0));
        assertThat(v.stops()).extracting(DelayProfileDto.Stop::segment)
                .containsExactly(0, v.segments().size() - 1);
        assertThat(sum(v.gain().get(0))).as("(10 - 10 + 40) / 3 runs").isCloseTo(40 / 3.0, within(1.0));
        assertThat(sum(v.gain().get(MORNING_PEAK))).isCloseTo(25, within(1.0));
        assertThat(sum(v.gain().get(MIDDAY))).isCloseTo(-10, within(1.0));
        assertThat(v.runs().get(0)[2]).isEqualTo(3);
        assertThat(v.gain().get(0).get(100)).as("nobody drove there").isNull();
    }

    @Test
    void aDayBuiltAgainIsWorkedOutAgain() {
        trip(MONDAY, "a", "07:00", 10, "completed", false);
        built(MONDAY, 1);
        profiles.update();
        assertThat(sum(profiles.profile("DP-RT").variants().get(0).gain().get(0))).isCloseTo(10, within(1.0));

        jdbc.update("DELETE FROM recorded_trip WHERE service_day = ?", Date.valueOf(MONDAY));
        trip(MONDAY, "a", "07:00", 30, "completed", false);
        built(MONDAY, 2);
        assertThat(profiles.update()).isEqualTo(1);
        assertThat(sum(profiles.profile("DP-RT").variants().get(0).gain().get(0))).isCloseTo(30, within(1.0));
    }

    @Test
    void aRedrawnRouteCountsItsFormerDaysToo() {
        trip(MONDAY, "a", "07:00", 10, "completed", false);
        built(MONDAY, 1);
        // The next day's import moves the route's end by a few metres.
        jdbc.update("UPDATE shape_point SET latitude = 53.20003 WHERE shape_id = 'DP-S' AND sequence = 2");
        hash = RecordedTripStore.hash(List.of(new double[] {53.1, 23.1}, new double[] {53.20003, 23.2}));
        jdbc.update("INSERT INTO recorded_trip_shape (hash, points) VALUES (?, '[[53.1,23.1],[53.20003,23.2]]') "
                + "ON CONFLICT DO NOTHING", hash);
        trip(MONDAY.plusDays(1), "a", "07:00", 30, "completed", false);
        built(MONDAY.plusDays(1), 1);
        profiles.update();
        DelayProfileDto.Profile profile = profiles.profile("DP-RT");
        assertThat(profile.days()).isEqualTo(2);
        assertThat(profile.variants()).hasSize(1);
        assertThat(profile.variants().get(0).runs().get(0)[2]).isEqualTo(2);
        assertThat(sum(profile.variants().get(0).gain().get(0))).isCloseTo(20, within(1.0));
    }

    @Test
    void leavesARunningDayAndAReadOnlyDatabaseAlone() {
        trip(MONDAY, "a", "07:00", 10, "completed", false);
        built(MONDAY, 1);
        assertThat(profiles(true).update()).isZero();
        jdbc.update("UPDATE recorded_trip_day SET positions = -1");
        assertThat(profiles.update()).isZero();
        DelayProfileDto.Profile empty = profiles.profile("DP-RT");
        assertThat(empty.variants()).isEmpty();
        assertThat(empty.days()).isZero();
        assertThatThrownBy(() -> profiles.profile("DP-NONE")).isInstanceOf(NotFoundException.class);
    }

    /** A bus driving the shape's first kilometre in 200 s, its delay changing by {@code gain} seconds evenly. */
    private void trip(LocalDate day, String id, String time, int gain, String kind, Boolean detoured) {
        Instant start = day.atTime(java.time.LocalTime.parse(time))
                .atZone(com.transitanalytics.timetable.ServiceDay.ZONE).toInstant();
        List<Report> reports = new ArrayList<>();
        for (int i = 0; i <= 20; i++) {
            reports.add(new Report(1, "1", start.plusSeconds(i * 10L), "DP-RT", "1", "DP 2", 60 + gain * i / 20, 1,
                    53.1 + i * 0.0004, 23.1 + i * 0.0004));
        }
        jdbc.update("""
                INSERT INTO recorded_trip (service_day, route, trip_id, departure, arrival, kind, vehicles, reports, run,
                    stops, shape_hash, path, logic, actual_departure, detoured)
                VALUES (?, 'DP-RT', ?, ?, ?, ?, '{1}', 21, '{}', '[]', ?, ?, ?, ?, ?)""",
                Date.valueOf(day), id, Timestamp.from(start), Timestamp.from(start.plusSeconds(1200)), kind, hash,
                TripPath.encode(reports), TripBuilder.LOGIC, Timestamp.from(start), detoured);
    }

    private void built(LocalDate day, int time) {
        jdbc.update("""
                INSERT INTO recorded_trip_day (service_day, logic, positions, trips, complete, built_at)
                VALUES (?, ?, 100, 1, true, ?)
                ON CONFLICT (service_day) DO UPDATE SET built_at = excluded.built_at""",
                Date.valueOf(day), TripBuilder.LOGIC, Timestamp.from(Instant.ofEpochSecond(4_000_000_000L + time)));
    }

    private static double sum(List<Double> gain) {
        return gain.stream().filter(Objects::nonNull).mapToDouble(d -> d).sum();
    }
}
