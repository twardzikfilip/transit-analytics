package com.transitanalytics.data;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class StopPassesTest {

    private static final Instant T0 = Instant.parse("2099-01-05T06:00:00Z");
    /** Stops A–E; C and D close together. */
    private static final ScheduledTrip TRIP = new ScheduledTrip("t", "103", "103-05", "E", T0, T0.plusSeconds(600),
            new int[] {1, 2, 3, 4, 5}, new String[] {"A", "B", "C", "D", "E"}, new int[] {0, 150, 300, 450, 600}, "S");

    private static Report report(long vehicle, long seconds, Integer next, Integer delay) {
        return new Report(vehicle, "v" + vehicle, T0.plusSeconds(seconds), "103", "103-05", "E", delay, next, 53.1,
                23.1);
    }

    @Test
    void placesAStopPassedBetweenTwoReportsHalfWay() {
        StopPasses.Pass[] passes = StopPasses.of(TRIP, List.of(report(1, 0, 1, 0), report(1, 20, 2, 40)), null);
        assertThat(passes[0].at()).isEqualTo(T0.plusSeconds(10));
        assertThat(passes[0].delay()).isEqualTo(20);
        assertThat(passes[1]).as("not passed yet").isNull();
    }

    @Test
    void spreadsSeveralStopsByTheirDistance() {
        // Heading to B, then to E 40 s later: B, C and D passed in between; C and D 100 m apart, B 900 m before C.
        double[] metres = {0, 1000, 1900, 2000, 3000};
        StopPasses.Pass[] passes = StopPasses.of(TRIP, List.of(report(1, 0, 2, null), report(1, 40, 5, 60)),
                metres);
        // Half the mean spacing (500 m) pads either end of the 1000 m: B at 250/1500 of the 40 s, C at 1150/1500, D at
        // 1250/1500.
        assertThat(passes[1].at()).isEqualTo(T0.plusMillis(6_667));
        assertThat(passes[2].at()).isEqualTo(T0.plusMillis(30_667));
        assertThat(passes[3].at()).isEqualTo(T0.plusMillis(33_333));
        assertThat(passes[1].delay()).as("only one report has a delay").isEqualTo(60);
    }

    @Test
    void takesTheFirstBusAndSkipsGapsAndOtherRoutes() {
        Report otherRoute = new Report(2, "v2", T0.plusSeconds(30), "104", "103-05", "E", 0, 3, 53.1, 23.1);
        StopPasses.Pass[] passes = StopPasses.of(TRIP, List.of(report(1, 0, 1, 0), report(2, 5, 1, 0),
                report(2, 25, 2, 0), report(1, 60, 2, 0), report(1, 300, 3, 0), otherRoute), null);
        assertThat(passes[0].at()).as("the second bus got there first").isEqualTo(T0.plusSeconds(15));
        assertThat(passes[1]).as("four minutes without a report: not known when").isNull();
    }

    @Test
    void measuresTheStopsAlongTheWay() {
        double[] metres = StopPasses.metres(List.of(new double[] {53.1, 23.1}, new double[] {53.101, 23.1},
                new double[] {53.102, 23.1}));
        assertThat(metres[0]).isZero();
        assertThat(metres[2]).isCloseTo(2 * metres[1], org.assertj.core.data.Offset.offset(0.01));
        assertThat(metres[1]).isCloseTo(111.2, org.assertj.core.data.Offset.offset(0.5));
    }
}
