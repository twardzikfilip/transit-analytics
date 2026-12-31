package com.transitanalytics.trips;

import com.transitanalytics.data.Report;
import com.transitanalytics.geo.Geo;
import com.transitanalytics.trips.DelayProfile.Line;
import com.transitanalytics.trips.DelayProfile.Sums;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** Buses on a straight street east (and back), positions in metres from its start. */
class DelayProfileTest {

    /** Monday 12:00 local: midday, part 3. */
    private static final Instant NOON = Instant.parse("2099-01-05T11:00:00Z");
    private static final int MIDDAY = 3;
    private static final double[] START = Geo.xy(53.13, 23.16);

    private static double[] at(double east, double north) {
        return Geo.latLon(START[0] + east, START[1] + north);
    }

    private static Report report(int second, double east, double north, Integer delay, long bus) {
        double[] p = at(east, north);
        return new Report(bus, "b" + bus, NOON.plusSeconds(second), "1", "1-01", "East", delay, 1, p[0], p[1]);
    }

    private static Report report(int second, double east, Integer delay) {
        return report(second, east, 0, delay, 1);
    }

    private static Sums street(double metres) {
        return new Sums(new Line(List.of(at(0, 0), at(metres, 0))));
    }

    private static double total(Sums sums) {
        return Arrays.stream(sums.gain).flatMapToDouble(Arrays::stream).sum();
    }

    @Test
    void spreadsAChangeOverTheWayDriven() {
        Sums sums = street(500);
        // 20 s gained on the 100 m from 25 to 125: a quarter, a half and a quarter of it on three segments.
        sums.add(List.of(report(0, 25, 60), report(10, 125, 80)), null, null);
        assertThat(sums.line.segments()).isEqualTo(10);
        assertThat(sums.gain[MIDDAY]).containsExactly(new double[] {5, 10, 5, 0, 0, 0, 0, 0, 0, 0}, within(0.01));
        assertThat(sums.runs[MIDDAY]).containsExactly(1, 1, 1, 0, 0, 0, 0, 0, 0, 0);
    }

    @Test
    void aHaltBelongsToItsSegmentAndEverythingAddsUp() {
        Sums sums = street(500);
        sums.add(List.of(report(0, 10, 0), report(10, 110, -4), report(20, 110, 6), report(30, 110, 16),
                report(40, 210, 12)), null, null);
        assertThat(sums.gain[MIDDAY][2]).as("20 s of halt, less what the drive recovers").isBetween(17.0, 19.0);
        assertThat(total(sums)).as("the run's change in delay").isCloseTo(12, within(0.01));
        assertThat(sums.runs[MIDDAY][2]).as("a run counts once").isEqualTo(1);
    }

    @Test
    void tellsTheTwoPassesOfAStreetApart() {
        // 500 m east, round a small loop, and back beside it.
        Sums sums = new Sums(new Line(List.of(at(0, 0), at(500, 0), at(500, 4), at(0, 4))));
        List<Report> reports = new ArrayList<>();
        for (int i = 0; i <= 10; i++) {
            reports.add(report(i * 10, i * 50, 2, i, 1));
        }
        for (int i = 1; i <= 10; i++) {
            reports.add(report(100 + i * 10, 500 - i * 50, 2, 10 - i, 1));
        }
        sums.add(reports, NOON, null);
        assertThat(Arrays.stream(sums.gain[MIDDAY]).limit(10).sum()).as("out: gained").isCloseTo(10, within(1.0));
        assertThat(Arrays.stream(sums.gain[MIDDAY]).skip(10).sum()).as("back: recovered").isCloseTo(-10, within(1.0));
        assertThat(sums.runs[MIDDAY]).containsOnly(1);
    }

    @Test
    void leavesOutWhatTellsNothing() {
        Sums sums = street(1000);
        sums.add(List.of(report(0, 0, 0), report(61, 100, 50)), null, null);
        sums.add(List.of(report(0, 0, 0), report(10, 100, 0, 50, 2)), null, null);
        sums.add(List.of(report(0, 0, 0), report(10, 100, 80, 50, 1), report(20, 200, 50)), null, null);
        sums.add(List.of(report(0, 0, 0), report(10, 100, null), report(20, 200, 50)), null, null);
        sums.add(List.of(report(0, 0, 0), report(10, 100, 3000)), null, null);
        assertThat(total(sums)).as("a gap, another bus, off the route, no delay, an outlier").isZero();
        assertThat(Arrays.stream(sums.runs).flatMapToInt(Arrays::stream).sum()).isZero();
    }

    @Test
    void waitingBeforeAndAfterTheTripIsNoPartOfIt() {
        Sums sums = street(300);
        List<Report> reports = List.of(report(0, 0, -120), report(60, 0, -60), report(120, 0, 0),
                report(130, 100, 2), report(140, 200, 4), report(150, 250, 5), report(160, 290, 6),
                report(170, 290, 16), report(180, 290, 26));
        sums.add(reports, NOON.plusSeconds(120), NOON.plusSeconds(145));
        assertThat(total(sums)).isCloseTo(6, within(0.01));
        assertThat(sums.runs[MIDDAY]).containsOnly(1);
    }

    @Test
    void cutsTheShapeIntoPartsThatJoin() {
        Line line = new Line(List.of(at(0, 0), at(70, 0), at(70, 60)));
        List<List<double[]>> parts = line.parts();
        assertThat(line.segments()).as("130 m").isEqualTo(3);
        assertThat(parts).hasSize(3);
        assertThat(parts.get(1)).as("round the corner").hasSize(3);
        for (int i = 1; i < parts.size(); i++) {
            assertThat(parts.get(i).get(0)).isEqualTo(parts.get(i - 1).get(parts.get(i - 1).size() - 1));
        }
        assertThat(Geo.meters(parts.get(2).get(parts.get(2).size() - 1), at(70, 60))).isLessThan(2);
    }

    @Test
    void aRedrawnRouteKeepsWhatWasMeasuredOnIt() {
        // Redrawn a few metres beside, starting 20 m later; and one that leaves it half-way.
        Sums former = street(1000);
        former.add(List.of(report(0, 0, 0), report(10, 200, 20), report(20, 400, 20), report(30, 600, 0),
                report(40, 1000, 40)), null, null);
        Sums redrawn = new Sums(new Line(List.of(at(20, 5), at(1000, 5))));
        Sums elsewhere = new Sums(new Line(List.of(at(0, 0), at(600, 0), at(600, 900))));
        Sums back = new Sums(new Line(List.of(at(1000, 0), at(0, 0))));

        assertThat(DelayProfiles.carryOver(former, List.of(elsewhere, back, redrawn))).isTrue();
        assertThat(total(elsewhere)).isZero();
        assertThat(total(redrawn)).as("all but the first 20 m").isCloseTo(38, within(1.0));
        assertThat(redrawn.runs[MIDDAY]).containsOnly(1);

        assertThat(DelayProfiles.carryOver(former, List.of(back))).as("the other way is another route").isFalse();
        double[][] shared = DelayProfile.on(former.line, elsewhere.line);
        assertThat(Arrays.stream(shared).limit(12)).doesNotContainNull();
        assertThat(Arrays.stream(shared).skip(13)).containsOnlyNulls();
    }

    @Test
    void waitingAtTheFirstStopIsLeftOutWithoutAKnownDeparture() {
        Sums sums = street(1000);
        // Stands 90 s, its position wandering a little, then drives; a halt on the way counts.
        sums.add(List.of(report(0, 0, 0), report(30, 8, 30), report(60, 5, 60), report(90, 8, 90),
                report(100, 108, 94), report(110, 208, 94), report(140, 208, 124)), null, null);
        assertThat(total(sums)).isCloseTo(34, within(0.01));
        assertThat(sums.gain[MIDDAY][4]).isCloseTo(30, within(0.01));
    }
}
