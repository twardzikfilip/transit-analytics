package com.transitanalytics.trips;

import com.transitanalytics.DbIntegrationTest;
import com.transitanalytics.TimetableFixture;
import com.transitanalytics.common.DaySummaries;
import com.transitanalytics.common.ReportWindow;
import com.transitanalytics.common.ReportWindows;
import com.transitanalytics.data.Reports;
import com.transitanalytics.data.Shapes;
import com.transitanalytics.data.Timetables;
import com.transitanalytics.dto.TripRunDto;
import com.transitanalytics.recording.PositionSampleWriter;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.RecordedTripStore.DayState;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.zbiorkom.FeedPosition;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Monday 5 January 2099: brigade ITR-01 of route IT-RT with three trips (run in full by bus A, lost by bus A at its
 * second stop, run by bus B) and ITR-02, which never comes out. Its trips are kept while the day runs and once it is
 * over, and read back as they were worked out live. Rolled back.
 */
@DbIntegrationTest
@Transactional
class RecordedTripsIntegrationTest {

    private static final LocalDate DAY = LocalDate.of(2099, 1, 5);

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    PlatformTransactionManager transactions;

    @Autowired
    Timetables timetables;

    @Autowired
    Reports reports;

    @Autowired
    Shapes shapes;

    @Autowired
    PositionSampleWriter writer;

    private record Services(TripAnomalyService anomalies, TripRunService runs, RecordedTrips trips) {
    }

    private Services at(Instant now, RecordedTripStore store) {
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        var anomalies = new TripAnomalyService(timetables, reports, shapes, clock, DaySummaries.none(), store);
        var runs = new TripRunService(timetables, reports, shapes, anomalies, store, clock);
        var trips = new RecordedTrips(timetables, reports, shapes, anomalies, store, DaySummaries.none(),
                new ReportWindows(jdbc, clock), clock, false);
        return new Services(anomalies, runs, trips);
    }

    @Test
    void keepsTripsAsTheyWereWorkedOutLive() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Instant nine = local("09:00:00");
        ReportWindow morning = new ReportWindow(local("06:30:00"), nine);

        // Worked out live, as before anything is kept.
        Services live = at(nine, RecordedTripStore.none());
        TripRunDto.Page listed = live.runs().page(morning, null, 0);
        TripRunDto.Detail first = live.runs().detail(DAY, "ITR-01", "ITR-01_IT_RT_1");

        // At 09:00 the trips due by 08:00 are settled: the three of 07:00 and 07:30, not the one of 08:00.
        Services running = at(nine, store);
        assertThat(running.trips().storeSettled(DAY, nine)).isEqualTo(3);
        assertThat(store.keys(DAY)).containsExactlyInAnyOrder("IT-RT|ITR-01_IT_RT_1", "IT-RT|ITR-01_IT_RT_2",
                "IT-RT|ITR-02_IT_RT_1");
        assertThat(store.day(DAY)).hasValueSatisfying(d -> {
            assertThat(d.positions()).isEqualTo(RecordedTripStore.RUNNING);
            assertThat(d.built()).isFalse();
        });
        assertThat(running.trips().storeSettled(DAY, nine)).as("kept once").isZero();

        // Read back, they are what was worked out live.
        assertThat(running.runs().page(morning, null, 0)).usingRecursiveComparison().isEqualTo(listed);
        TripRunDto.Detail kept = running.runs().detail(DAY, "ITR-01", "ITR-01_IT_RT_1");
        assertThat(kept).usingRecursiveComparison().isEqualTo(first);
        assertThat(kept.stops()).allSatisfy(s -> assertThat(s.passed()).isNotNull());
        assertThat(kept.points()).isNotEmpty();

        // The day over: built whole, judged as Abnormal trips judges it.
        Instant nextMorning = local("07:00:00").plusSeconds(86_400);
        Services over = at(nextMorning, store);
        over.trips().build(DAY);
        DayState built = store.day(DAY).orElseThrow();
        assertThat(built.built()).isTrue();
        assertThat(built.complete()).isTrue();
        assertThat(built.positions()).isEqualTo(store.positions(DAY)).isPositive();
        assertThat(store.keys(DAY)).contains("IT-RT|ITR-01_IT_RT_3");

        List<Outcome> outcomes = store.outcomes(DAY).orElseThrow();
        List<Outcome> judged = at(nextMorning, RecordedTripStore.none()).anomalies()
                .outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1)));
        assertThat(outcomes).usingRecursiveComparison().ignoringCollectionOrder().isEqualTo(judged);
        assertThat(outcomes).filteredOn(o -> o.tripId().startsWith("ITR-01")).extracting(o -> o.kind().key)
                .containsExactly("completed", "lost", "completed");
        assertThat(over.anomalies().outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1))))
                .as("Abnormal trips reads them").usingRecursiveComparison().ignoringCollectionOrder()
                .isEqualTo(judged);

        // The summary columns.
        assertThat(jdbc.queryForMap("""
                SELECT kind, vehicles[1] AS bus, start_delay, reports, distance_m IS NOT NULL AS measured
                FROM recorded_trip WHERE trip_id = 'ITR-01_IT_RT_3'""")).containsEntry("kind", "completed")
                .containsEntry("bus", "IT-RT-B").containsEntry("start_delay", 0).containsEntry("reports", 10)
                // The test bus jumps 2.6 km between reports: GPS jumps, no way driven.
                .containsEntry("measured", true);

        // An import drops the cancelled trip from the timetable: built again, the day keeps it as it was kept.
        jdbc.update("DELETE FROM trip WHERE gtfs_id = 'ITR-02_IT_RT_1'");
        over.trips().build(DAY);
        assertThat(store.keys(DAY)).contains("IT-RT|ITR-02_IT_RT_1", "IT-RT|ITR-01_IT_RT_3");
        assertThat(store.day(DAY)).hasValueSatisfying(d -> {
            assertThat(d.trips()).isEqualTo(4);
            assertThat(d.complete()).isTrue();
        });
        assertThat(store.outcomes(DAY).orElseThrow()).usingRecursiveComparison().ignoringCollectionOrder()
                .isEqualTo(judged);

        // Kept with older rules: worked out live again.
        jdbc.update("UPDATE recorded_trip SET logic = 0 WHERE trip_id = 'ITR-01_IT_RT_1'");
        assertThat(store.runs(DAY, List.of("IT-RT|ITR-01_IT_RT_1"))).isEmpty();
        assertThat(over.runs().detail(DAY, "ITR-01", "ITR-01_IT_RT_1").points()).isNotEmpty();

        // A position stored later: the day isn't as it was built any more.
        report(vehicle("IT-RT-D"), "ITR-99", local("10:00:00"), 0, 1);
        assertThat(store.positions(DAY)).isNotEqualTo(built.positions());
        store.forget(DAY);
        assertThat(store.outcomes(DAY)).isEmpty();
    }

    @Test
    void keepsNothingWhenOff() {
        var off = RecordedTripStore.none();
        assertThat(off.enabled()).isFalse();
        assertThat(off.days()).isEmpty();
        assertThat(off.keys(DAY)).isEmpty();
        assertThat(off.outcomes(DAY)).isEmpty();
        assertThat(off.trip(DAY, "x", "y")).isEmpty();
        off.replace(DAY, List.of(), 0, true);
        off.add(DAY, List.of());
        off.forget(DAY);
        RecordedTrips trips = at(local("09:00:00"), off).trips();
        assertThat(trips.active()).isFalse();
        assertThat(trips.buildOverDays()).isZero();
        trips.storeSettled();
        trips.check();
    }

    @Test
    void aDayIsBuiltWholeThreeHoursIntoTheNext() {
        Instant nextDay = ServiceDay.start(DAY.plusDays(1));
        assertThat(RecordedTrips.over(DAY, nextDay.plusSeconds(3 * 3600 - 1))).isFalse();
        assertThat(RecordedTrips.over(DAY, nextDay.plusSeconds(3 * 3600 + 1))).isTrue();
    }

    private void timetable() {
        var timetable = new TimetableFixture(jdbc, "IT_RT");
        long route = timetable.route("IT-RT", "IT-RT");
        timetable.shape("IT-RT-S");
        for (int i = 1; i <= 4; i++) {
            double at = 53.10 + (i - 1) * 0.02;
            jdbc.update("INSERT INTO stop (gtfs_id, code, name, latitude, longitude) VALUES (?, ?, ?, ?, ?)",
                    "IT-RT" + i, "IT-RT" + i, "IT-RT " + i, at, 23.10 + (i - 1) * 0.02);
        }
        String[] stops = {"IT-RT1", "IT-RT2", "IT-RT3", "IT-RT4"};
        timetable.trip(route, "ITR-01_IT_RT_1", 0, "IT-RT 4", "IT-RT-S", "07:00", 6, stops);
        timetable.trip(route, "ITR-01_IT_RT_2", 0, "IT-RT 4", "IT-RT-S", "07:30", 6, stops);
        timetable.trip(route, "ITR-01_IT_RT_3", 0, "IT-RT 4", "IT-RT-S", "08:00", 6, stops);
        timetable.trip(route, "ITR-02_IT_RT_1", 0, "IT-RT 4", "IT-RT-S", "07:00", 6, stops);

        long a = vehicle("IT-RT-A");
        long b = vehicle("IT-RT-B");
        drive(a, "ITR-01", "06:59:40", 60, 1, 1, 2, 2, 3, 3, 4, 4, 4, 4);
        // Heading to stop 2, then gone (recording goes on: another bus reports all morning).
        drive(a, "ITR-01", "07:29:40", 30, 1, 1, 2, 2);
        drive(b, "ITR-01", "07:59:40", 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 4);
        long other = vehicle("IT-RT-C");
        for (Instant t = local("06:50:00"); t.isBefore(local("08:59:00")); t = t.plusSeconds(60)) {
            report(other, "ITR-99", t, 0, 1);
        }
    }

    private long vehicle(String number) {
        return jdbc.queryForObject(
                "INSERT INTO vehicle (vehicle_number, type, agency) VALUES (?, 'BUS', 'BKM') RETURNING id",
                Long.class, number);
    }

    private static Instant local(String hhmmss) {
        return ServiceDay.gtfsTimeZero(DAY).plusSeconds(LocalTime.parse(hhmmss).toSecondOfDay());
    }

    /** Reports every 20 s from {@code start} with this delay: the next stop's sequence number in turn. */
    private void drive(long vehicle, String brigade, String start, long delay, int... nextStops) {
        Instant t = local(start);
        for (int next : nextStops) {
            report(vehicle, brigade, t, delay, next);
            t = t.plusSeconds(20);
        }
    }

    private void report(long vehicle, String brigade, Instant t, long delay, int nextStop) {
        // 6 decimals, as the feed gives them.
        double lat = Math.round((53.10 + Math.max(0, nextStop - 2) * 0.02 + 0.01) * 1e6) / 1e6;
        double lon = Math.round((23.10 + (lat - 53.10)) * 1e6) / 1e6;
        writer.write(List.of(new FeedPosition(vehicle, "x", "BUS", "BKM", null, "IT-RT", null, brigade, "IT-RT 4",
                lat, lon, 0.0, delay, t, List.of(new FeedPosition.UpcomingStop(nextStop,
                "IT-RT " + nextStop, null, null)))), t);
    }
}
