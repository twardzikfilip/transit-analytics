package com.transitanalytics.trips;

import com.transitanalytics.brigades.BrigadeDayService;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.dto.BrigadeDto;
import com.transitanalytics.dto.TripAnomalyDto;
import com.transitanalytics.trips.TripAnomalies.Kind;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.trips.TripRunService.Segment;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** A trip of three stops 1.1 km apart, due to take ten minutes, with a report every 10 s. */
class TripStatsTest {

    private static final Instant T0 = Instant.parse("2026-11-23T14:00:00Z");
    private static final double[][] PLACES = {{53.10, 23.10}, {53.11, 23.10}, {53.12, 23.10}};
    private static final ScheduledTrip TRIP = new ScheduledTrip("t", "103", "103-05", "C", T0, T0.plusSeconds(600),
            new int[] {1, 2, 3}, new String[] {"A", "B", "C"}, new int[] {0, 300, 600}, null, PLACES[2], PLACES, 1);

    @Test
    void addsUpADriveWithAHaltAtAStop() {
        List<Report> on = new ArrayList<>();
        on.add(report(1, 0, 53.10, 1, 0));
        // Drives to B in 100 s, halts there for 40 s, drives on to C; a minute later at every step.
        for (int i = 1; i <= 10; i++) {
            on.add(report(1, 10 * i, 53.10 + 0.001 * i, 2, 60));
        }
        for (int i = 1; i <= 4; i++) {
            on.add(report(1, 100 + 10 * i, 53.11, 2, 60));
        }
        for (int i = 1; i <= 10; i++) {
            on.add(report(1, 140 + 10 * i, 53.11 + 0.001 * i, 3, 90));
        }
        TripStats stats = stats(on, completed());

        assertThat(stats.direction()).isEqualTo(1);
        assertThat(stats.scheduledSeconds()).isEqualTo(600);
        assertThat(stats.fromStop()).isEqualTo(1);
        assertThat(stats.toStop()).isEqualTo(3);
        assertThat(stats.stopDelays()).hasSize(3).doesNotContainNull();
        assertThat(stats.stopDwells().get(1)).isEqualTo(40);
        assertThat(stats.dwellStops()).isEqualTo((int) stats.stopDwells().stream().filter(d -> d != null && d > 0)
                .count());
        assertThat(stats.standingSeconds()).isEqualTo(40);
        assertThat(stats.standingAwaySeconds()).isZero();
        assertThat(stats.stopPassed()).containsExactly(5, 145, 230);
        assertThat(stats.actualArrival()).as("first seen within 150 m of the last stop").isEqualTo(T0.plusSeconds(230));
        assertThat(stats.actualSeconds()).isEqualTo(225);
        assertThat(stats.maxGapSeconds()).isEqualTo(10);
        assertThat(stats.vehicleChanged()).isFalse();
    }

    @Test
    void givesNoTimeForATripSeenOnlyFromItsSecondStop() {
        TripStats stats = stats(List.of(report(1, 340, 53.105, 2, 30), report(1, 460, 53.108, 2, -20),
                report(1, 470, 53.111, 3, 30)), completed());
        assertThat(stats.fromStop()).isEqualTo(2);
        assertThat(stats.actualDeparture()).isNull();
        assertThat(stats.actualSeconds()).isNull();
        assertThat(stats.maxGapSeconds()).isEqualTo(120);
        assertThat(stats.minDelay()).isEqualTo(-20);
        assertThat(stats.stopDelays()).hasSize(3).startsWith((Integer) null);
        assertThat(stats.toStop()).as("passed B, not seen reaching C").isEqualTo(2);
        assertThat(stats.actualArrival()).isNull();
    }

    @Test
    void tellsStandingAwayFromStops() {
        // Stands for 30 s halfway between A and B.
        List<Report> on = new ArrayList<>(List.of(report(1, 0, 53.10, 1, 0), report(1, 10, 53.101, 2, 0)));
        for (int i = 0; i <= 3; i++) {
            on.add(report(1, 60 + 10 * i, 53.105, 2, 0));
        }
        TripStats stats = stats(on, completed());
        assertThat(stats.standingSeconds()).isEqualTo(30);
        assertThat(stats.standingAwaySeconds()).isEqualTo(30);
    }

    @Test
    void leavesWhatIsNotKnownEmptyInsteadOfZero() {
        // One report on its way to B, the first stop it was seen heading to: it reached none.
        TripStats stats = stats(List.of(report(1, 100, 53.105, 2, 30)), completed());
        assertThat(stats.fromStop()).isEqualTo(2);
        assertThat(stats.toStop()).isNull();
        assertThat(stats.standingSeconds()).isNull();
        assertThat(stats.standingAwaySeconds()).isNull();
        assertThat(stats.dwellSeconds()).isNull();
        assertThat(stats.dwellStops()).isNull();
    }

    @Test
    void flagsAChangeOfBusAndADetourWhateverTheKind() {
        List<Report> on = List.of(report(1, 0, 53.10, 1, 0), report(1, 10, 53.101, 2, 0));
        TripAnomalyDto.Trip both = mock(TripAnomalyDto.Trip.class);
        when(both.changeFate()).thenReturn("not-used");
        when(both.detourMeters()).thenReturn(400);
        TripStats stats = stats(on, new Outcome("t", "103", T0, T0.plusSeconds(600), Kind.LOST, both, List.of()));
        assertThat(stats.vehicleChanged()).isTrue();
        assertThat(stats.detoured()).isTrue();

        assertThat(stats(on, completed()).detoured()).isFalse();
        assertThat(stats(on, completed(), false).detoured()).as("no route to tell by").isNull();
    }

    @Test
    void knowsNoFlagsOfATripThatWasNotJudged() {
        Outcome notRecorded = outcome(Kind.NOT_RECORDED);
        for (Outcome outcome : new Outcome[] {null, notRecorded}) {
            TripStats stats = stats(List.of(), outcome);
            assertThat(stats).isEqualTo(new TripStats(1, 600, null, null, null, null, null, null, null, null, null,
                    null, null, null, null, null, null, null));
        }
    }

    private static TripStats stats(List<Report> on, Outcome outcome) {
        return stats(on, outcome, true);
    }

    private static TripStats stats(List<Report> on, Outcome outcome, boolean hasShape) {
        List<BrigadeDto.ActualRun> runs = BrigadeDayService.runs(TRIP, on);
        List<Report> running = TripRunService.running(on, runs);
        List<Segment> segments = TripRunService.segments(running);
        return TripStats.of(TRIP, outcome, runs, running, segments,
                TripBuilder.stops(TRIP, on, running, segments), hasShape);
    }

    private static Outcome completed() {
        return outcome(Kind.COMPLETED);
    }

    private static Outcome outcome(Kind kind) {
        return new Outcome("t", "103", T0, T0.plusSeconds(600), kind, null, List.of());
    }

    private static Report report(long vehicle, int second, double lat, int next, Integer delay) {
        return new Report(vehicle, "23" + vehicle, T0.plusSeconds(second), "103", "103-05", "C", delay, next, lat,
                23.10);
    }
}
