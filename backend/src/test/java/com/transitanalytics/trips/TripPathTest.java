package com.transitanalytics.trips;

import com.transitanalytics.data.Report;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TripPathTest {

    private static final Instant T0 = Instant.parse("2099-01-05T06:00:00.250Z");

    @Test
    void keepsEveryReportExactly() {
        List<Report> reports = new ArrayList<>();
        for (int i = 0; i < 40; i++) {
            // 6-decimal coordinates, as the feed gives them; delays early and late; no delay now and then.
            reports.add(new Report(17, "230", T0.plusMillis(i * 10_003L), "103", "103-05", "Choroszcz",
                    i % 7 == 0 ? null : -90 + i * 13, 3 + i / 8, feed(53.123456 + i * 0.000123),
                    feed(23.165432 - i * 0.000071)));
        }
        // A blank brigade and another headsign; then the bus is changed; one report without a next stop.
        reports.add(new Report(17, "230", T0.plusSeconds(400), "103", null, "Choroszcz", 300, 8, 53.13, 23.16));
        reports.add(new Report(17, "230", T0.plusSeconds(410), "103", "103-05", "Zajezdnia", 300, 8, 53.13, 23.16));
        reports.add(new Report(42, "1001", T0.plusSeconds(415), "103", "103-05", "Choroszcz", 360, null, 53.14,
                23.17));
        reports.add(new Report(42, "1001", T0.plusSeconds(425), "103", "103-05", "Choroszcz", 360, 9, 53.141,
                23.171));

        byte[] path = TripPath.encode(reports);
        assertThat(TripPath.decode(path)).isEqualTo(reports);
        assertThat(TripPath.exact(reports)).isTrue();
        assertThat(path.length).as("a few bytes a report").isLessThan(reports.size() * 12);
    }

    @Test
    void roundsCoordinatesToSixDecimals() {
        Report precise = new Report(1, "230", T0, "103", "103-05", "x", 0, 1, 53.1234567, 23.1);
        assertThat(TripPath.exact(List.of(precise))).isFalse();
        assertThat(TripPath.decode(TripPath.encode(List.of(precise))).get(0).lat()).isEqualTo(53.123457);
    }

    /** A coordinate as the feed gives it: 6 decimals. */
    private static double feed(double degrees) {
        return Math.round(degrees * 1e6) / 1e6;
    }

    @Test
    void anEmptyPathIsOneVersionAndACount() {
        assertThat(TripPath.decode(TripPath.encode(List.of()))).isEmpty();
        assertThat(TripPath.encode(List.of())).hasSize(2);
    }

    @Test
    void refusesALayoutItDoesNotKnow() {
        assertThatThrownBy(() -> TripPath.decode(new byte[] {9, 0})).isInstanceOf(IllegalArgumentException.class);
    }
}
