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
import com.transitanalytics.common.NotFoundException;
import com.transitanalytics.recording.PositionSampleWriter;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.RecordedTripStore.DayState;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.zbiorkom.FeedPosition;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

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
        return at(now, store, DaySummaries.none());
    }

    private Services at(Instant now, RecordedTripStore store, DaySummaries summaries) {
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        var anomalies = new TripAnomalyService(timetables, reports, shapes, clock, summaries, store);
        var runs = new TripRunService(timetables, reports, shapes, anomalies, store, clock);
        var trips = new RecordedTrips(timetables, reports, shapes, anomalies, store, summaries,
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

        // The figures for statistics, read back as they were worked out.
        TripStats stats = store.trip(DAY, "ITR-01", "ITR-01_IT_RT_1").orElseThrow().stats();
        assertThat(stats.direction()).isZero();
        assertThat(stats.scheduledSeconds()).isEqualTo(6 * 60);
        assertThat(stats.fromStop()).isEqualTo(1);
        assertThat(stats.toStop()).isEqualTo(4);
        assertThat(stats.actualSeconds()).isEqualTo((int) Duration.between(stats.actualDeparture(),
                stats.actualArrival()).toSeconds()).isPositive();
        assertThat(stats.minDelay()).isEqualTo(60);
        assertThat(stats.stopDelays()).hasSize(4).startsWith(60);
        assertThat(stats.stopDwells()).hasSize(4);
        assertThat(stats.stopPassed()).hasSize(4).doesNotContainNull();
        assertThat(stats.standingSeconds()).isNotNull();
        assertThat(stats.standingAwaySeconds()).isNotNull();
        assertThat(stats.maxGapSeconds()).isEqualTo(20);
        assertThat(stats.vehicleChanged()).isFalse();
        assertThat(stats.detoured()).isFalse();
        // Lost on its way to stop 2: no arrival, so no time for the whole trip.
        TripStats lost = store.trip(DAY, "ITR-01", "ITR-01_IT_RT_2").orElseThrow().stats();
        assertThat(lost.toStop()).as("the last it passed").isEqualTo(1);
        assertThat(lost.actualDeparture()).isNotNull();
        assertThat(lost.actualArrival()).isNull();
        assertThat(lost.actualSeconds()).isNull();
        // Not run: only what the timetable says, and that it was judged.
        TripStats cancelled = store.trip(DAY, "ITR-02", "ITR-02_IT_RT_1").orElseThrow().stats();
        assertThat(cancelled).isEqualTo(new TripStats(0, 6 * 60, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, false, false));
        assertThat(jdbc.queryForObject("SELECT delay_gain FROM recorded_trip WHERE trip_id = 'ITR-01_IT_RT_1'",
                Integer.class)).isEqualTo(45);

        // An import drops the cancelled trip, and the day: built again, the day keeps its trips as they were kept.
        jdbc.update("DELETE FROM trip WHERE gtfs_id = 'ITR-02_IT_RT_1'");
        jdbc.update("UPDATE calendar_date SET exception_type = 2 WHERE date = ?", DAY);
        over.trips().build(DAY);
        jdbc.update("UPDATE calendar_date SET exception_type = 1 WHERE date = ?", DAY);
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
    void aTripAnImportDroppedOpensWhateverRulesItWasKeptWith() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Services over = at(local("07:00:00").plusSeconds(86_400), store);
        over.trips().build(DAY);
        TripRunDto.Detail built = over.runs().detail(DAY, "ITR-01", "ITR-01_IT_RT_1");

        jdbc.update("DELETE FROM trip WHERE gtfs_id = 'ITR-01_IT_RT_1'");
        jdbc.update("UPDATE recorded_trip SET logic = 0 WHERE trip_id = 'ITR-01_IT_RT_1'");
        assertThat(store.trip(DAY, "ITR-01", "ITR-01_IT_RT_1")).isEmpty();
        assertThat(over.runs().detail(DAY, "ITR-01", "ITR-01_IT_RT_1")).usingRecursiveComparison().isEqualTo(built);
        assertThatThrownBy(() -> over.runs().detail(DAY, "ITR-01", "no-such-trip"))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void anImportThatGivesTripsNewIdsLeavesNoTripTwice() {
        timetable();
        Instant nextMorning = local("07:00:00").plusSeconds(86_400);
        var summaries = new DaySummaries(jdbc, transactions, Clock.fixed(nextMorning, ZoneOffset.UTC), true);
        try {
            // Judged and stored, then recorded: both have the old ids.
            at(nextMorning, RecordedTripStore.none(), summaries).anomalies()
                    .outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1)));
            var store = new RecordedTripStore(jdbc, transactions, true);
            Services over = at(nextMorning, store, summaries);
            over.trips().build(DAY);
            over.trips().compare("bialystok");
            assertThat(store.day(DAY)).as("the same timetable: nothing to do").isPresent();

            newIds();
            over.trips().compare("other");
            assertThat(store.day(DAY)).as("another feed's import").isPresent();
            over.trips().compare("bialystok");
            assertThat(store.day(DAY)).as("to be built again").isEmpty();
            // Until then only the new ones are listed.
            assertThat(at(nextMorning, store, summaries).runs().day(DAY, "ITR-01").trips())
                    .extracting(t -> t.trip().tripId()).allMatch(id -> id.endsWith("_NEW")).hasSize(3);

            for (int build = 1; build <= 2; build++) {
                over.trips().build(DAY);
                assertThat(store.allKeys(DAY)).as("build %d", build).hasSize(4).allMatch(k -> k.endsWith("_NEW"));
                assertThat(store.day(DAY).orElseThrow().complete()).as("build %d", build).isTrue();
            }
            assertThat(over.anomalies().outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1))))
                    .extracting(Outcome::tripId).hasSize(4).allMatch(id -> id.endsWith("_NEW"));
            assertThat(over.anomalies().storedOutcomeKeys(DAY)).hasSize(4).allMatch(k -> k.endsWith("_NEW"));
        } finally {
            removeStoredDay();
        }
    }

    @Test
    void theRunningDaysOldTripsMakeWayAtOnce() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Instant nine = local("09:00:00");
        Services running = at(nine, store);
        assertThat(running.trips().storeSettled(DAY, nine)).isEqualTo(3);

        newIds();
        running.trips().compare("bialystok");
        assertThat(store.allKeys(DAY)).isEmpty();
        assertThat(running.trips().storeSettled(DAY, nine)).isEqualTo(3);
        assertThat(store.allKeys(DAY)).hasSize(3).allMatch(k -> k.endsWith("_NEW"));
    }

    @Test
    void aDayTheTimetableNoLongerCoversIsShownAsKept() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Instant nextMorning = local("07:00:00").plusSeconds(86_400);
        at(nextMorning, store).trips().build(DAY);
        ReportWindow morning = new ReportWindow(local("06:30:00"), local("09:00:00"));
        TripRunDto.Page listed = at(nextMorning, store).runs().page(morning, null, 0);
        TripRunDto.Day day = at(nextMorning, store).runs().day(DAY, "ITR-01");
        assertThat(day.trips()).hasSize(3);

        // The new timetable starts the day after: of this day it has only a trip after midnight.
        newIds();
        jdbc.update("DELETE FROM calendar_date WHERE date = ?", DAY);
        jdbc.update("UPDATE stop_time SET departure_time = '00:10:00', arrival_time = '00:10:00' "
                + "WHERE stop_sequence = 1 AND trip_id = (SELECT id FROM trip WHERE gtfs_id = 'ITR-01_IT_RT_3_NEW')");
        Services after = at(nextMorning, store);
        after.trips().compare("bialystok");
        assertThat(store.day(DAY)).as("nothing to build it from").isPresent();
        assertThat(after.runs().page(morning, null, 0)).usingRecursiveComparison().isEqualTo(listed);
        assertThat(after.runs().day(DAY, "ITR-01")).usingRecursiveComparison().isEqualTo(day);
        assertThat(after.runs().page(morning, "it-rt 4", 0).trips()).as("by destination").hasSize(4);
        assertThat(after.runs().page(morning, "IT-RT-B", 0).trips()).as("by bus")
                .extracting(t -> t.trip().tripId()).containsExactly("ITR-01_IT_RT_3");

        // Built again (positions turned up), or kept with older rules: the kept trips are still the day's.
        after.trips().build(DAY);
        assertThat(store.allKeys(DAY)).hasSize(4).noneMatch(k -> k.endsWith("_NEW"));
        jdbc.update("UPDATE recorded_trip SET logic = 0 WHERE service_day = ?", DAY);
        assertThat(at(nextMorning, store).runs().day(DAY, "ITR-01")).usingRecursiveComparison().isEqualTo(day);
    }

    @Test
    void anImportNotComparedYetIsComparedByTheNextRun() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Services over = at(local("07:00:00").plusSeconds(86_400), store);
        over.trips().build(DAY);
        jdbc.update("DELETE FROM gtfs_feed_import WHERE feed = 'bialystok'");
        jdbc.update("INSERT INTO gtfs_feed_import (feed, fingerprint, imported_at, downloaded_bytes) "
                + "VALUES ('bialystok', 'x', now(), 1)");
        assertThat(store.notCompared()).containsKey("bialystok");
        over.trips().comparePending();
        assertThat(store.notCompared()).doesNotContainKey("bialystok");
        assertThat(store.day(DAY)).as("the same timetable").isPresent();

        // Imported, but the app stopped before it was compared.
        newIds();
        jdbc.update("UPDATE gtfs_feed_import SET imported_at = now() + interval '1 day' WHERE feed = 'bialystok'");
        at(local("07:00:00").plusSeconds(86_400), store).trips().comparePending();
        assertThat(store.day(DAY)).as("to be built again").isEmpty();
        assertThat(store.notCompared()).doesNotContainKey("bialystok");
    }

    @Test
    void aFailedComparisonIsTriedAgain() {
        Timetables failing = mock(Timetables.class);
        when(failing.records("bialystok")).thenReturn(true);
        when(failing.feedsOn(DAY)).thenThrow(new IllegalStateException("gone"));
        RecordedTripStore store = mock(RecordedTripStore.class);
        when(store.notCompared()).thenReturn(java.util.Map.of("bialystok", new java.sql.Timestamp(0)));
        when(store.days()).thenReturn(java.util.Map.of(DAY, new DayState(DAY, TripBuilder.LOGIC, 5, 1, true)));
        Clock clock = Clock.fixed(local("09:00:00"), ZoneOffset.UTC);
        new RecordedTrips(failing, reports, shapes, null, store, DaySummaries.none(), null, clock, false)
                .comparePending();
        org.mockito.Mockito.verify(store, org.mockito.Mockito.never()).compared(org.mockito.ArgumentMatchers.any(),
                org.mockito.ArgumentMatchers.any());
    }

    @Test
    void aDayWithOtherStopTimesIsBuiltAgain() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Services over = at(local("07:00:00").plusSeconds(86_400), store);
        over.trips().build(DAY);
        // A stop renamed (maybe by another feed that shares it) is no other schedule.
        assertThat(jdbc.update("UPDATE stop SET name = 'Renamed' WHERE id IN (SELECT st.stop_id FROM stop_time st "
                + "JOIN trip t ON t.id = st.trip_id WHERE t.gtfs_id = 'ITR-01_IT_RT_1')")).isPositive();
        over.trips().compare("bialystok");
        assertThat(store.day(DAY)).isPresent();
        // The same id and departure; only a later stop's time differs.
        assertThat(jdbc.update("UPDATE stop_time SET departure_time = '07:06:00' WHERE stop_sequence = 2 "
                + "AND trip_id = (SELECT id FROM trip WHERE gtfs_id = 'ITR-01_IT_RT_1')")).isEqualTo(1);
        over.trips().compare("bialystok");
        assertThat(store.day(DAY)).isEmpty();
    }

    @Test
    void yesterdaysOldTripsAreLeftToItsBuild() {
        timetable();
        Instant early = ServiceDay.start(DAY.plusDays(1)).plusSeconds(2 * 3600);
        var summaries = new DaySummaries(jdbc, transactions, Clock.fixed(early, ZoneOffset.UTC), true);
        try {
            var store = new RecordedTripStore(jdbc, transactions, true);
            Services services = at(early, store, summaries);
            assertThat(services.trips().storeSettled(DAY, early)).isEqualTo(4);
            // Its outcomes are stored before it is built, with the old ids.
            services.anomalies().outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1)));
            assertThat(services.anomalies().storedOutcomeKeys(DAY)).hasSize(4);

            newIds();
            services.trips().compare("bialystok");
            assertThat(store.allKeys(DAY)).hasSize(4).noneMatch(k -> k.endsWith("_NEW"));
            assertThat(services.trips().storeSettled(DAY, early)).as("no new ones beside them").isZero();
            services.trips().build(DAY);
            assertThat(store.allKeys(DAY)).hasSize(4).allMatch(k -> k.endsWith("_NEW"));
            assertThat(store.day(DAY).orElseThrow().complete()).isTrue();
            assertThat(services.anomalies().storedOutcomeKeys(DAY)).hasSize(4).allMatch(k -> k.endsWith("_NEW"));
        } finally {
            removeStoredDay();
        }
    }

    @Test
    void theListFollowsAnImportAtOnce() {
        timetable();
        Services live = at(local("09:00:00"), RecordedTripStore.none());
        ReportWindow morning = new ReportWindow(local("06:30:00"), local("09:00:00"));
        live.runs().page(morning, null, 0);
        newIds();
        live.runs().afterImport(new com.transitanalytics.gtfs.GtfsImported("bialystok", local("09:00:00")));
        assertThat(live.runs().page(morning, "IT-RT", 0).trips()).isNotEmpty()
                .allMatch(t -> t.trip().tripId().endsWith("_NEW"));
    }

    @Test
    void aBuiltDayWithNewPositionsWaitsAgain() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Services over = at(local("07:00:00").plusSeconds(86_400), store);
        over.trips().build(DAY);
        over.trips().forgetChanged();
        assertThat(store.day(DAY)).isPresent();
        long bus = jdbc.queryForObject("SELECT min(vehicle_id) FROM position_sample WHERE observed_at >= ? "
                + "AND observed_at < ?", Long.class, java.sql.Timestamp.from(ServiceDay.start(DAY)),
                java.sql.Timestamp.from(ServiceDay.start(DAY.plusDays(1))));
        report(bus, "ITR-01", local("12:00:00"), 0, 2);
        over.trips().forgetChanged();
        assertThat(store.day(DAY)).isEmpty();
    }

    @Test
    void anOldDayThatKeepsFailingIsNoLongerWaitedFor() {
        Timetables failing = mock(Timetables.class);
        when(failing.trips(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.isNull()))
                .thenThrow(new IllegalStateException("broken day"));
        ReportWindows windows = mock(ReportWindows.class);
        when(windows.firstRecording()).thenReturn(ServiceDay.start(DAY));
        // DAY is 3 days back, the two after it more recent.
        Clock clock = Clock.fixed(ServiceDay.start(DAY.plusDays(3)).plusSeconds(4 * 3600), ZoneOffset.UTC);
        var store = new RecordedTripStore(jdbc, transactions, true);
        var anomalies = new TripAnomalyService(failing, reports, shapes, clock, DaySummaries.none(), store);
        var trips = new RecordedTrips(failing, reports, shapes, anomalies, store, DaySummaries.none(), windows, clock,
                false);
        for (int run = 1; run <= RecordedTrips.GIVE_UP_AFTER; run++) {
            assertThat(trips.waiting()).as("before run %d", run).isEqualTo(3);
            trips.buildOverDays();
        }
        assertThat(trips.waiting()).isEqualTo(2);
    }

    @Test
    void countsTheDaysStillToBeBuilt() {
        timetable();
        ReportWindows windows = mock(ReportWindows.class);
        when(windows.firstRecording()).thenReturn(ServiceDay.start(DAY.minusDays(1)));
        Clock clock = Clock.fixed(local("07:00:00").plusSeconds(86_400), ZoneOffset.UTC);
        var store = new RecordedTripStore(jdbc, transactions, true);
        var anomalies = new TripAnomalyService(timetables, reports, shapes, clock, DaySummaries.none(), store);
        var trips = new RecordedTrips(timetables, reports, shapes, anomalies, store, DaySummaries.none(), windows,
                clock, false);
        assertThat(trips.waiting()).isEqualTo(2);
        trips.build(DAY);
        assertThat(trips.waiting()).isEqualTo(1);
    }

    /** As an import of a new timetable with the same trips does: new ids, the old ones gone. */
    private void newIds() {
        jdbc.update("UPDATE trip SET gtfs_id = gtfs_id || '_NEW' WHERE gtfs_id LIKE 'ITR-0%'");
    }

    @Test
    void aDayBuiltAgainIsReadAnew() {
        timetable();
        var store = new RecordedTripStore(jdbc, transactions, true);
        Services over = at(local("07:00:00").plusSeconds(86_400), store);
        over.trips().build(DAY);
        assertThat(kind(over, "ITR-02_IT_RT_1")).isEqualTo("cancelled");

        // Its positions turn up later: the bus did run.
        drive(vehicle("IT-RT-E"), "ITR-02", "06:59:40", 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 4);
        over.trips().build(DAY);
        assertThat(kind(over, "ITR-02_IT_RT_1")).isEqualTo("completed");
    }

    @Test
    void aDayStaysIncompleteWhenItsStoredOutcomesAreOutOfDate() {
        timetable();
        Instant nextMorning = local("07:00:00").plusSeconds(86_400);
        var summaries = new DaySummaries(jdbc, transactions, Clock.fixed(nextMorning, ZoneOffset.UTC), true);
        try {
            // Judged and stored before trips were recorded; then an import drops a trip.
            at(nextMorning, RecordedTripStore.none(), summaries).anomalies()
                    .outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1)));
            jdbc.update("DELETE FROM trip WHERE gtfs_id = 'ITR-02_IT_RT_1'");
            var store = new RecordedTripStore(jdbc, transactions, true);
            Services over = at(nextMorning, store, summaries);
            over.trips().build(DAY);
            assertThat(store.day(DAY).orElseThrow().complete()).isFalse();

            // Its positions changed: the stored outcomes are marked as out of date, and the day is built again.
            summaries.delete("trip-outcomes", DAY, DAY);
            over.trips().build(DAY);
            assertThat(store.day(DAY).orElseThrow().complete()).isFalse();
            assertThat(kind(over, "ITR-02_IT_RT_1")).isEqualTo("cancelled");
        } finally {
            // Stored days are written in transactions of their own, so they aren't rolled back.
            removeStoredDay();
        }
    }

    @Test
    void aVeryLateTripIsKeptOnceItsBusIsDone() {
        timetable();
        // Stands on its way to stop 2 until 08:40, an hour and a half late.
        long late = vehicle("IT-RT-L");
        for (int minute = 0; minute <= 100; minute++) {
            report(late, "ITR-02", local("07:00:00").plusSeconds(60L * minute), 60L * minute, 2);
        }
        var store = new RecordedTripStore(jdbc, transactions, true);
        Instant running = local("08:45:00");
        at(running, store).trips().storeSettled(DAY, running);
        assertThat(store.keys(DAY)).contains("IT-RT|ITR-01_IT_RT_1").doesNotContain("IT-RT|ITR-02_IT_RT_1");
        Instant done = local("08:55:00");
        at(done, store).trips().storeSettled(DAY, done);
        assertThat(store.keys(DAY)).contains("IT-RT|ITR-02_IT_RT_1");
    }

    @Test
    void aDayThatFailsLeavesTheOlderOnesBuilt() {
        LocalDate failing = DAY.plusDays(1);
        Timetables timetables = mock(Timetables.class);
        when(timetables.trips(failing, null)).thenThrow(new IllegalStateException("broken day"));
        when(timetables.trips(DAY, null)).thenReturn(List.of());
        ReportWindows windows = mock(ReportWindows.class);
        when(windows.firstRecording()).thenReturn(ServiceDay.start(DAY));
        Clock clock = Clock.fixed(ServiceDay.start(DAY.plusDays(2)).plusSeconds(4 * 3600), ZoneOffset.UTC);
        var store = new RecordedTripStore(jdbc, transactions, true);
        var anomalies = new TripAnomalyService(timetables, reports, shapes, clock, DaySummaries.none(), store);
        var trips = new RecordedTrips(timetables, reports, shapes, anomalies, store, DaySummaries.none(), windows,
                clock, false);
        assertThat(trips.buildOverDays()).isEqualTo(1);
        assertThat(store.day(DAY)).hasValueSatisfying(d -> assertThat(d.built()).isTrue());
        assertThat(store.day(failing)).isEmpty();
    }

    @Test
    void keepsNothingWhenOff() {
        var off = RecordedTripStore.none();
        assertThat(off.enabled()).isFalse();
        assertThat(off.days()).isEmpty();
        assertThat(off.keys(DAY)).isEmpty();
        assertThat(off.outcomes(DAY)).isEmpty();
        assertThat(off.trip(DAY, "x", "y")).isEmpty();
        off.replace(DAY, List.of(), Set.of(), 0, true);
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

    /** A trip's outcome as Abnormal trips has it. */
    private static String kind(Services services, String tripId) {
        return services.anomalies().outcomes(ServiceDay.start(DAY), ServiceDay.start(DAY.plusDays(1))).stream()
                .filter(o -> o.tripId().equals(tripId)).map(o -> o.kind().key).findFirst().orElse(null);
    }

    private void removeStoredDay() {
        var own = new TransactionTemplate(transactions);
        own.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        own.executeWithoutResult(status -> jdbc.update("DELETE FROM day_summary WHERE day BETWEEN ? AND ?",
                DAY.minusDays(1), DAY.plusDays(1)));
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
        // At its last stop, 45 s later than it set off.
        report(a, "ITR-01", local("07:03:00"), 105, 4, 53.16);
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
        report(vehicle, brigade, t, delay, nextStop, lat);
    }

    private void report(long vehicle, String brigade, Instant t, long delay, int nextStop, double lat) {
        double lon = Math.round((23.10 + (lat - 53.10)) * 1e6) / 1e6;
        writer.write(List.of(new FeedPosition(vehicle, "x", "BUS", "BKM", null, "IT-RT", null, brigade, "IT-RT 4",
                lat, lon, 0.0, delay, t, List.of(new FeedPosition.UpcomingStop(nextStop,
                "IT-RT " + nextStop, null, null)))), t);
    }
}
