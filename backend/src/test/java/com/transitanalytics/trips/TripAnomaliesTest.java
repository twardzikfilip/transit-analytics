package com.transitanalytics.trips;

import com.transitanalytics.EnglishPhrases;
import com.transitanalytics.dto.TripAnomalyDto;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.TripAnomalies.Kind;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.trips.TripAnomalies.Recording;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.trips.TripShapes.Shape;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class TripAnomaliesTest {

    private static final LocalDate DAY = LocalDate.of(2026, 11, 16);
    private static final double LON = 23.15;
    /** Stops A–E northwards, 330 m apart; trips towards "North" run A→E, towards "South" E→A, 2 min a stop. */
    private static final String[] NAMES = {"A", "B", "C", "D", "E"};
    private static final Map<String, Shape> SHAPES = Map.of("S", TripShapes.shape(List.of(
            new double[] {53.10, LON}, new double[] {53.112, LON})));
    /** Recording all morning, but not 09:30–09:40. */
    private static final Recording RECORDING = recording();
    private static final Instant NOON = at("12:00");

    /** "HH:mm" or "HH:mm:ss" on the day. */
    private static Instant at(String time) {
        return ServiceDay.gtfsTimeZero(DAY).plusSeconds(java.time.LocalTime.parse(time).toSecondOfDay());
    }

    private static Recording recording() {
        return new Recording(minutes());
    }

    private static Set<Long> minutes() {
        Set<Long> minutes = new HashSet<>();
        for (long m = at("05:00").getEpochSecond() / 60; m < at("13:00").getEpochSecond() / 60; m++) {
            minutes.add(m);
        }
        for (long m = at("09:30").getEpochSecond() / 60; m < at("09:40").getEpochSecond() / 60; m++) {
            minutes.remove(m);
        }
        return minutes;
    }

    private static ScheduledTrip trip(String brigade, String headsign, String departure) {
        boolean north = headsign.equals("North");
        String[] stops = new String[5];
        for (int i = 0; i < 5; i++) {
            stops[i] = NAMES[north ? i : 4 - i];
        }
        return new ScheduledTrip(brigade + "_" + departure, "9", brigade, headsign, at(departure),
                at(departure).plusSeconds(8 * 60), new int[] {0, 1, 2, 3, 4}, stops, new int[] {0, 120, 240, 360, 480},
                "S");
    }

    /** Where a bus heading to stop {@code seq} of a trip is: at the stop before it (or the first). */
    private static double lat(ScheduledTrip trip, int seq) {
        int at = Math.max(0, seq - 1);
        int stop = trip.headsign().equals("North") ? at : 4 - at;
        return 53.10 + stop * 0.003;
    }

    /** A report of a bus on a trip, heading to stop {@code seq}, at the time it's due to leave the stop before. */
    private static Report report(long vehicle, ScheduledTrip trip, int seq, long secondsLater, double lonOffset) {
        Instant t = trip.scheduledAt(Math.max(0, seq - 1)).plusSeconds(secondsLater);
        return new Report(vehicle, "V" + vehicle, t, trip.route(), trip.brigade(), trip.headsign(), 0, seq,
                lat(trip, seq), LON + lonOffset);
    }

    /** Reports every 20 s along stops {@code seqs} (three each). */
    private static List<Report> drive(long vehicle, ScheduledTrip trip, int... seqs) {
        List<Report> reports = new ArrayList<>();
        for (int seq : seqs) {
            for (int k = 0; k < 3; k++) {
                reports.add(report(vehicle, trip, seq, k * 20L, 0));
            }
        }
        return reports;
    }

    private static Map<String, Outcome> judge(List<ScheduledTrip> trips, List<Report> reports, Instant now) {
        List<Report> sorted = reports.stream()
                .sorted(Comparator.comparingLong(Report::vehicleId).thenComparing(Report::time)).toList();
        List<Outcome> outcomes = TripAnomalies.judge(trips, sorted, RECORDING, SHAPES, now);
        Map<String, Outcome> byTrip = new java.util.LinkedHashMap<>();
        for (int i = 0; i < trips.size(); i++) {
            byTrip.put(trips.get(i).tripId(), outcomes.get(i));
        }
        return byTrip;
    }

    @Test
    void judgesEachTripAgainstWhatTheBusesDid() {
        // Brigade 1: runs 07:00 in full, 07:15 with a detour, misses 07:30, runs 07:45 but turns before the end.
        ScheduledTrip full = trip("009-01", "North", "07:00");
        ScheduledTrip detour = trip("009-01", "South", "07:15");
        ScheduledTrip missed = trip("009-01", "North", "07:30");
        ScheduledTrip shortTurn = trip("009-01", "South", "07:45");
        // Brigade 2: no bus all day. Brigade 3: its bus disappears midway. Brigade 4: its bus loses signal.
        ScheduledTrip cancelled = trip("009-02", "North", "07:00");
        ScheduledTrip lost = trip("009-03", "North", "08:00");
        ScheduledTrip noSignal = trip("009-04", "North", "08:00");
        ScheduledTrip noSignalNext = trip("009-04", "South", "08:15");
        // During the gap in recording, and after noon.
        ScheduledTrip unrecorded = trip("009-05", "North", "09:30");
        ScheduledTrip future = trip("009-05", "South", "12:30");

        List<Report> reports = new ArrayList<>();
        reports.addAll(drive(1, full, 0, 1, 2, 3, 4));
        reports.addAll(drive(1, detour, 0, 1));
        for (int seq = 2; seq <= 3; seq++) {
            for (int k = 0; k < 3; k++) {
                reports.add(report(1, detour, seq, k * 20L, 0.005)); // 330 m east of the route
            }
        }
        reports.addAll(drive(1, detour, 4));
        // 07:30: bus 1 is seen on route 10 meanwhile.
        reports.add(new Report(1, "V1", at("07:35"), "10", "010-01", "Rynek", 0, 3, 53.2, 23.2));
        // 07:45: 4 min late, it turns heading to B, 3 stops before the end, and runs its next trip on time.
        reports.addAll(late(drive(1, shortTurn, 0, 1), 240));
        Report lastOn = drive(1, shortTurn, 1).get(2);
        reports.add(new Report(1, "V1", lastOn.time().plusSeconds(20), "9", "009-01", "Zajezdnia", 0, 0, 53.0, LON));
        reports.addAll(drive(3, lost, 0, 1, 2));
        reports.addAll(drive(4, noSignal, 0, 1, 2));
        reports.addAll(drive(4, noSignalNext, 0, 1, 2, 3, 4));

        Map<String, Outcome> outcomes = judge(List.of(full, detour, missed, shortTurn, cancelled, lost, noSignal,
                noSignalNext, unrecorded, future), reports, NOON);

        assertThat(outcomes.values()).extracting(Outcome::kind).containsExactly(Kind.COMPLETED, Kind.DETOUR,
                Kind.MISSED, Kind.SHORT_TURNED, Kind.CANCELLED, Kind.LOST, Kind.NO_SIGNAL, Kind.COMPLETED,
                Kind.NOT_RECORDED, Kind.PENDING);

        TripAnomalyDto.Trip d = outcomes.get(detour.tripId()).trip();
        assertThat(d.detourMeters()).isBetween(320, 340);
        assertThat(d.detourMinutes()).as("07:17:00 to 07:19:40, and the last report's 20 s").isEqualTo(3);
        assertThat(d.detourFrom()).isEqualTo("D");
        // For the map: the bus's path, its six reports off the route with three either side, and the usual route.
        assertThat(d.detourPath()).hasSize(12);
        assertThat(d.detourPath().get(0)[1]).isEqualTo(LON);
        assertThat(d.detourPath().subList(3, 9)).allSatisfy(p -> assertThat(p[1]).isCloseTo(LON + 0.005, org.assertj.core.api.Assertions.within(1e-9)));
        assertThat(d.detourPath().get(11)[1]).isEqualTo(LON);
        assertThat(d.detourRoute()).hasSize(2);
        assertThat(d.detourRoute().get(0)).containsExactly(53.10, LON);
        assertThat(outcomes.get(full.tripId()).trip()).isNull();
        assertThat(EnglishPhrases.text(d.note())).matches("Detour \\d+ m");
        assertThat(d.vehicles()).containsExactly("V1");

        assertThat(EnglishPhrases.text(outcomes.get(missed.tripId()).trip().note()))
                .isEqualTo("Bus V1 on line 10");
        assertThat(outcomes.get(missed.tripId()).vehicleIds()).as("the brigade's bus that day").containsExactly(1L);
        assertThat(outcomes.get(detour.tripId()).vehicleIds()).containsExactly(1L);
        assertThat(outcomes.get(full.tripId()).vehicleIds()).containsExactly(1L);

        TripAnomalyDto.Trip s = outcomes.get(shortTurn.tripId()).trip();
        assertThat(s.fromStop()).isEqualTo(1);
        assertThat(s.toStop()).isEqualTo(2);
        assertThat(s.coveredTo()).isEqualTo("D");
        assertThat(EnglishPhrases.text(s.note()))
                .isEqualTo("Left at stop 2/5");
        assertThat(s.startDelay()).isEqualTo(240);

        assertThat(EnglishPhrases.text(outcomes.get(cancelled.tripId()).trip().note()))
                .isEqualTo("No bus");
        assertThat(EnglishPhrases.text(outcomes.get(lost.tripId()).trip().note()))
                .isEqualTo("Lost at stop 3/5");
        assertThat(EnglishPhrases.text(outcomes.get(noSignal.tripId()).trip().note()))
                .isEqualTo("Silent from stop 3/5");

        List<Outcome> all = new ArrayList<>(outcomes.values());
        TripAnomalyDto.Summary summary = TripSummaries.summary(all);
        assertThat(summary).isEqualTo(new TripAnomalyDto.Summary(10, 8, 2, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0));
        assertThat(TripSummaries.routes(all)).singleElement()
                .isEqualTo(new TripAnomalyDto.RouteCounts("9", 8, 2, 1, 0, 1, 1, 1, 1, 1));
    }

    /** The same reports, with a delay. */
    private static List<Report> late(List<Report> reports, int delay) {
        return reports.stream().map(r -> new Report(r.vehicleId(), r.vehicle(), r.time(), r.route(), r.brigade(),
                r.headsign(), delay, r.nextSeq(), r.lat(), r.lon())).toList();
    }

    @Test
    void aBusMovedOnToItsNextTripEarlyFinishedItsTrip() {
        // Each bus is last seen on its trip heading to B, 3 stops before the end, then on the brigade's next trip.
        ScheduledTrip early = trip("009-01", "North", "07:00");
        ScheduledTrip noGain = trip("009-02", "North", "07:00");
        ScheduledTrip toDepot = trip("009-03", "North", "07:00");
        ScheduledTrip drivesOn = new ScheduledTrip("009-04_07:00", "9", "009-04", "North", at("07:00"),
                at("07:08"), new int[] {0, 1, 2, 3, 4}, NAMES, new int[] {0, 120, 240, 360, 480}, "S",
                new double[] {53.112, LON});
        List<Report> reports = new ArrayList<>();
        // Bus 1: its delay hardly changes on the next trip: the feed moved it on early.
        reports.addAll(late(drive(1, early, 0, 1), 240));
        reports.add(new Report(1, "V1", at("07:02:40"), "9", "009-01", "South", 180, 4, 53.104, LON));
        // Bus 2: as bus 1, without a delay on the next trip to compare.
        reports.addAll(late(drive(2, noGain, 0, 1), 240));
        reports.add(new Report(2, "V2", at("07:02:40"), "9", "009-02", "South", null, 4, 53.104, LON));
        // Bus 3: off to the depot, without its brigade.
        reports.addAll(late(drive(3, toDepot, 0, 1), 240));
        reports.add(new Report(3, "V3", at("07:02:40"), "9", null, "Zajezdnia", 0, 4, 53.104, LON));
        // Bus 4: on time on the next trip, but it drives on to the last stop first.
        reports.addAll(late(drive(4, drivesOn, 0, 1), 240));
        reports.add(new Report(4, "V4", at("07:02:40"), "9", "009-04", "South", 0, 4, 53.104, LON));
        reports.add(new Report(4, "V4", at("07:05:00"), "9", "009-04", "South", 0, 4, 53.1119, LON));

        Map<String, Outcome> outcomes = judge(List.of(early, noGain, toDepot, drivesOn), reports, NOON);

        assertThat(outcomes.values()).extracting(Outcome::kind).containsOnly(Kind.COMPLETED);
    }

    @Test
    void aBusLeavingFarFromTheEndTurnedShortUnlessItDroveOnToTheEnd() {
        // Eight stops north, 330 m apart, 1 min each; each bus is last seen heading to the 2nd, 6 stops before the end.
        int[] seqs = {0, 1, 2, 3, 4, 5, 6, 7};
        String[] names = {"A", "B", "C", "D", "E", "F", "G", "H"};
        int[] offsets = {0, 60, 120, 180, 240, 300, 360, 420};
        java.util.function.Function<String, ScheduledTrip> trip = brigade -> new ScheduledTrip(brigade + "_07:00", "9",
                brigade, "North", at("07:00"), at("07:07"), seqs, names, offsets, "S", new double[] {53.121, LON});
        ScheduledTrip toDepot = trip.apply("009-01");
        ScheduledTrip noDelays = trip.apply("009-02");
        ScheduledTrip drivesOn = trip.apply("009-03");
        List<Report> reports = new ArrayList<>();
        for (long bus = 1; bus <= 3; bus++) {
            ScheduledTrip t = bus == 1 ? toDepot : bus == 2 ? noDelays : drivesOn;
            Integer delay = bus == 2 ? null : 240;
            for (int seq = 0; seq <= 1; seq++) {
                for (int k = 0; k < 3; k++) {
                    reports.add(new Report(bus, "V" + bus, t.scheduledAt(seq).plusSeconds(k * 20L), "9", t.brigade(),
                            "North", delay, seq, 53.10 + seq * 0.003, LON));
                }
            }
        }
        // Bus 1 drives off to the depot without its brigade; bus 2 goes on to its next trip, the feed giving no delay;
        // bus 3 goes on to its next trip but reaches the last stop first.
        reports.add(new Report(1, "V1", at("07:01:50"), "9", null, "Zajezdnia", 0, 0, 53.09, LON));
        reports.add(new Report(2, "V2", at("07:01:50"), "9", "009-02", "South", null, 0, 53.104, LON));
        reports.add(new Report(3, "V3", at("07:01:50"), "9", "009-03", "South", 0, 0, 53.104, LON));
        reports.add(new Report(3, "V3", at("07:06:00"), "9", "009-03", "South", 0, 0, 53.1209, LON));

        Map<String, Outcome> outcomes = judge(List.of(toDepot, noDelays, drivesOn), reports, NOON);

        assertThat(outcomes.values()).extracting(Outcome::kind)
                .containsExactly(Kind.SHORT_TURNED, Kind.SHORT_TURNED, Kind.COMPLETED);
    }

    @Test
    void tellsShortTurnsFromLateStartsAndKeepsTripsPendingWhileTheBusRunsLate() {
        ScheduledTrip first = trip("009-01", "North", "07:00");
        ScheduledTrip second = trip("009-01", "South", "07:15");
        List<Report> reports = new ArrayList<>(drive(1, first, 0, 1, 2, 3, 4));
        // Bus 1 joins the second trip at stop 3, reporting all along (on route 10 just before): a short turn.
        reports.add(new Report(1, "V1", at("07:18").plusSeconds(40), "10", "010-01", "Rynek", 0, 5, 53.2, 23.2));
        reports.addAll(drive(1, second, 3, 4));
        // Bus 2 starts reporting midway on brigade 2: a gap in tracking, not service.
        ScheduledTrip other = trip("009-02", "North", "07:00");
        reports.addAll(drive(2, other, 3, 4));

        Map<String, Outcome> outcomes = judge(List.of(first, second, other), reports, NOON);
        assertThat(outcomes.get(second.tripId()).kind()).isEqualTo(Kind.SHORT_TURNED);
        assertThat(EnglishPhrases.text(outcomes.get(second.tripId()).trip().note())).startsWith("Joined at stop 4/5");
        assertThat(outcomes.get(other.tripId()).kind()).isEqualTo(Kind.NO_SIGNAL);
        assertThat(EnglishPhrases.text(outcomes.get(other.tripId()).trip().note()))
                .isEqualTo("Seen from stop 4/5");

        // At 07:27 the next trip hasn't been seen, but its bus is still on the brigade (running late): pending.
        ScheduledTrip third = trip("009-01", "North", "07:15");
        List<Report> late = new ArrayList<>(drive(1, first, 0, 1, 2));
        late.add(new Report(1, "V1", at("07:26"), "9", "009-01", "North", 900, 3, 53.106, LON));
        Map<String, Outcome> now = judge(List.of(first, third), late, at("07:27"));
        assertThat(now.get(third.tripId()).kind()).isEqualTo(Kind.PENDING);
        // Not yet 10 minutes after it was due, a trip not seen is pending too.
        ScheduledTrip notDue = trip("009-09", "North", "07:20");
        assertThat(judge(List.of(first, notDue), late, at("07:27")).get(notDue.tripId()).kind())
                .isEqualTo(Kind.PENDING);
        // But with no bus on the brigade, a trip due 10 minutes ago is missing so far.
        ScheduledTrip due = trip("009-09", "North", "07:10");
        assertThat(judge(List.of(first, due), late, at("07:27")).get(due.tripId())).satisfies(o -> {
                    assertThat(o.kind()).isEqualTo(Kind.CANCELLED);
                    assertThat(EnglishPhrases.text(o.trip().note())).isEqualTo("No bus");
                });
    }

    /** Bus 1 runs the trip to D and gives up; bus 2 takes over a minute later, heading to E. */
    private static List<Report> changeOfBus(ScheduledTrip trip) {
        List<Report> reports = new ArrayList<>(drive(1, trip, 0, 1, 2, 3));
        // The feed shows bus 1 on its brigade's next trip (towards South, heading to E) once, where it stands.
        Report gaveUp = report(1, trip, 4, -60, 0);
        reports.add(new Report(1, "V1", gaveUp.time(), "9", "009-01", "South", 0, 4, gaveUp.lat(), LON));
        reports.addAll(drive(2, trip, 4));
        return reports;
    }

    private static Report elsewhere(long vehicle, String time, String route, String brigade) {
        return new Report(vehicle, "V" + vehicle, at(time), route, brigade, "Rynek", 0, 2, 53.2, 23.2);
    }

    @Test
    void findsABusChangedMidwayButNotABusLayingOverOrAMislabelledReport() {
        ScheduledTrip trip = trip("009-01", "North", "07:00");
        List<Report> reports = new ArrayList<>(changeOfBus(trip));
        // Bus 3 reports the brigade twice by mistake.
        reports.add(report(3, trip, 2, 10, 0));
        reports.add(report(3, trip, 2, 30, 0));

        Outcome changed = judge(List.of(trip), reports, NOON).get(trip.tripId());
        assertThat(changed.kind()).isEqualTo(Kind.VEHICLE_CHANGED);
        assertThat(changed.trip().vehicles()).containsExactly("V1", "V3", "V2");
        assertThat(EnglishPhrases.text(changed.trip().note()))
                .isEqualTo("Bus V1 → V2 at stop 4/5 · V1 not used again");
        assertThat(changed.trip().stoodMinutes()).isEqualTo(1);
        assertThat(changed.trip().stoodThen()).isEqualTo("vanished");
        // It stood heading to D from 07:04:00 (three reports there); bus 2 first reported at 07:06:00.
        assertThat(changed.trip().changeMinutes()).isEqualTo(2);
        assertThat(changed.trip().changeStop()).isEqualTo("D");
        assertThat(changed.trip().joinStop()).isEqualTo("E");
        assertThat(changed.trip().skippedStops()).isZero();
        assertThat(changed.trip().delayBeforeChange()).isZero();
        assertThat(changed.trip().delayAfterChange()).isZero();
        assertThat(changed.trip().changeFate()).isEqualTo("not-used");
        assertThat(changed.trip().timeline()).filteredOn(span -> span.kind().equals("standing"))
                .extracting(TripAnomalyDto.Span::from).as("when bus 1 stopped for good").containsExactly(at("07:04"));
        assertThat(changed.vehicleIds()).containsExactly(1L, 3L, 2L);
        assertThat(changed.trip().replacementRoute()).isNull();
        assertThat(TripSummaries.summary(List.of(changed))).satisfies(s -> {
            assertThat(s.vehicleChanged()).isEqualTo(1);
            assertThat(s.changedNotUsed()).isEqualTo(1);
            assertThat(s.changedReassigned()).isZero();
        });

        // A bus laying over at the first stop while another runs the trip: no change.
        List<Report> layover = new ArrayList<>(drive(1, trip, 0));
        layover.addAll(drive(2, trip, 0, 1, 2, 3, 4));
        assertThat(judge(List.of(trip), layover, NOON).get(trip.tripId()).kind()).isEqualTo(Kind.COMPLETED);
        assertThat(TripHandovers.vehicleChange(trip, layover)).isNull();
    }

    @Test
    void tellsWhereTheReplacementCameFromAndWhatBecameOfTheReplacedBus() {
        ScheduledTrip trip = trip("009-01", "North", "07:00");
        Function<List<Report>, TripAnomalyDto.Trip> judged = extra -> {
            List<Report> reports = new ArrayList<>(changeOfBus(trip));
            reports.addAll(extra);
            return judge(List.of(trip), reports, NOON).get(trip.tripId()).trip();
        };

        // Bus 2 came straight from route 10; bus 1 runs route 12 from 08:00 for a quarter of an hour: reassigned.
        TripAnomalyDto.Trip reassigned = judged.apply(List.of(elsewhere(2, "07:05", "10", "010-02"),
                elsewhere(1, "08:00", "12", "012-01"), elsewhere(1, "08:15", "12", "012-01")));
        assertThat(reassigned.changeFate()).isEqualTo("reassigned");
        assertThat(reassigned.replacementRoute()).isEqualTo("10");
        assertThat(reassigned.replacementBrigade()).isEqualTo("010-02");
        assertThat(EnglishPhrases.text(reassigned.note())).endsWith("V1 used elsewhere");

        // Bus 2 ran another brigade of the route hours before; bus 1 is back on its brigade later.
        TripAnomalyDto.Trip returned = judged.apply(List.of(elsewhere(2, "05:30", "9", "009-07"),
                elsewhere(1, "09:00", "9", "009-01"), elsewhere(1, "09:20", "9", "009-01")));
        assertThat(returned.changeFate()).isEqualTo("returned");
        assertThat(EnglishPhrases.text(returned.note())).endsWith("V1 back later");

        // Bus 1 stands where it gave up, then is driven off reporting its brigade once: not used again.
        Report gaveUp = changeOfBus(trip).get(12);
        TripAnomalyDto.Trip stood = judged.apply(List.of(
                new Report(1, "V1", at("07:20"), "9", "009-01", "South", 2000, 4, gaveUp.lat(), LON)));
        assertThat(EnglishPhrases.text(stood.note())).endsWith("V1 not used again");
        assertThat(stood.stoodThen()).isEqualTo("vanished");
        assertThat(stood.stoodLastSeen()).isEqualTo(at("07:20"));
        // Judged a minute after its latest report there: still standing.
        List<Report> standing = new ArrayList<>(changeOfBus(trip));
        standing.add(new Report(1, "V1", at("07:20"), "9", "009-01", "South", 2000, 4, gaveUp.lat(), LON));
        TripAnomalyDto.Trip still = judge(List.of(trip), standing, at("07:21")).get(trip.tripId()).trip();
        assertThat(still.stoodThen()).isEqualTo("still-there");
        assertThat(EnglishPhrases.text(still.note())).endsWith("V1 not used again");
        // Stood until 07:10, then off to the depot: last seen 07:30, kilometres away.
        TripAnomalyDto.Trip towed = judged.apply(List.of(
                new Report(1, "V1", at("07:10"), "9", "009-01", "South", 2000, 4, gaveUp.lat(), LON),
                elsewhere(1, "07:25", "9", "009-01"), new Report(1, "V1", at("07:30"), "9", null, null, null, null,
                        53.2, 23.2)));
        assertThat(towed.changeFate()).isEqualTo("not-used");
        assertThat(EnglishPhrases.text(towed.note())).endsWith("V1 not used again");
        assertThat(towed.stoodThen()).isEqualTo("drove-off");
        assertThat(towed.stoodMinutes()).isEqualTo(6);
        assertThat(towed.stoodLastSeenMeters()).isGreaterThan(5000);
        // Used again: no stand.
        assertThat(reassigned.stoodThen()).isNull();
        // Driven off still logged in to its brigade for 20 minutes, its delay over half an hour: not in service.
        List<Report> leaving = new ArrayList<>();
        for (int m = 30; m <= 50; m += 5) {
            leaving.add(new Report(1, "V1", at("07:" + m), "9", "009-01", "South", 2000 + m * 60, 2, 53.2, 23.2));
        }
        assertThat(judged.apply(leaving).changeFate()).isEqualTo("not-used");
    }

    /**
     * Bus 1 breaks down on the 07:00 trip heading to D and stands there until 07:40, its delay growing past half an
     * hour; bus 2 comes from the depot, takes over heading to E at 07:42 and runs the brigade's next trip.
     */
    private static List<Report> busChange(ScheduledTrip first, ScheduledTrip next) {
        List<Report> reports = new ArrayList<>(drive(1, first, 0, 1, 2, 3));
        for (int m = 7; m <= 40; m++) {
            reports.add(new Report(1, "V1", at("07:%02d".formatted(m)), "9", "009-01", "North", (m - 6) * 60, 3,
                    lat(first, 3), LON));
        }
        for (int m = 38; m <= 41; m++) {
            reports.add(new Report(2, "V2", at("07:%02d".formatted(m)), "9", null, null, 0, null, 53.09, LON));
        }
        for (int k = 0; k < 3; k++) {
            reports.add(new Report(2, "V2", at("07:42").plusSeconds(k * 20L), "9", "009-01", "North", 1500, 4,
                    lat(first, 4), LON));
        }
        reports.addAll(drive(2, next, 0, 1, 2, 3, 4));
        return reports;
    }

    @Test
    void keepsAStandingBusOnItsTripOnceItsDelayPassesHalfAnHour() {
        ScheduledTrip first = trip("009-01", "North", "07:00");
        ScheduledTrip next = trip("009-01", "South", "07:45");
        Map<String, Outcome> outcomes = judge(List.of(first, next), busChange(first, next), NOON);

        // One change of bus, on the trip it was changed on; the next trip ran normally.
        TripAnomalyDto.Trip changed = outcomes.get(first.tripId()).trip();
        assertThat(outcomes.get(first.tripId()).kind()).isEqualTo(Kind.VEHICLE_CHANGED);
        assertThat(changed.vehicles()).containsExactly("V1", "V2");
        assertThat(changed.stoodMinutes()).isEqualTo(36);
        assertThat(changed.stoodThen()).isEqualTo("vanished");
        assertThat(outcomes.get(next.tripId()).kind()).isEqualTo(Kind.COMPLETED);
    }

    @Test
    void tellsABusChangeInShortWithEachBusOnATimeRoute() {
        ScheduledTrip first = trip("009-01", "North", "07:00");
        ScheduledTrip next = trip("009-01", "South", "07:45");
        TripAnomalyDto.Trip changed = judge(List.of(first, next), busChange(first, next), NOON)
                .get(first.tripId()).trip();

        assertThat(EnglishPhrases.text(changed.note()))
                .isEqualTo("Bus V1 → V2 at stop 4/5 · V1 not used again");
        assertThat(changed.timeline()).extracting(TripAnomalyDto.Span::vehicle, TripAnomalyDto.Span::kind)
                .containsExactly(tuple("V1", "running"), tuple("V1", "standing"), tuple("V2", "approach"),
                        tuple("V2", "service"));
        assertThat(changed.timeline().get(1).to()).isEqualTo(at("07:40"));
        assertThat(changed.timeline().get(3).to()).isAfter(at("07:45"));
    }

    @Test
    void tellsWhetherTheNewBusTookOverAtTheSamePlaceOrFurtherOn() {
        ScheduledTrip trip = new ScheduledTrip("t", "9", "009-01", "North", at("07:00"), at("07:20"),
                new int[] {0, 1, 2, 3, 4, 5, 6, 7}, new String[] {"A", "B", "C", "D", "E", "F", "G", "H"},
                new int[] {0, 120, 240, 360, 480, 600, 720, 840}, "S");
        Report stopped = new Report(1, "V1", at("07:03"), "9", "009-01", "North", 30, 2, 53.10, LON);
        Report last = new Report(1, "V1", at("07:05"), "9", "009-01", "North", 150, 2, 53.10, LON);
        // Joined heading to G, 1 km on: stops D–F unserved.
        Report far = new Report(2, "V2", at("07:15"), "9", "009-01", "North", 400, 6, 53.109, LON);
        var further = new TripHandovers.Change(stopped, last, far, 6, stopped, 30, 400);
        assertThat(further.samePlace(trip)).isFalse();
        assertThat(further.skippedStops(trip)).isEqualTo(3);
        assertThat(further.standMinutes()).isEqualTo(12);
        // Heading to the next stop, or first seen next to the old bus: the same place.
        assertThat(new TripHandovers.Change(stopped, last, far, 3, stopped, 30, 400).samePlace(trip)).isTrue();
        Report beside = new Report(2, "V2", at("07:15"), "9", "009-01", "North", 400, 6, 53.1005, LON);
        assertThat(new TripHandovers.Change(stopped, last, beside, 6, stopped, 30, 400).skippedStops(trip)).isZero();
        // Heading to the first stop, 1 km back: not the same place, however few stops it reads as.
        var back = new TripHandovers.Change(stopped, last, far, 0, stopped, 30, 400);
        assertThat(back.samePlace(trip)).isFalse();
        assertThat(back.skippedStops(trip)).isZero();
        assertThat(back.stopsBack(trip)).isEqualTo(2);
    }

    @Test
    void judgesAsSoonAsItIsClearWhatTheBusDid() {
        ScheduledTrip trip = trip("009-01", "North", "07:00");
        List<Report> finished = drive(1, trip, 0, 1, 2, 3, 4);
        // At 07:07, a minute before its scheduled arrival, the bus has reached the last stop: run in full.
        assertThat(judge(List.of(trip), finished, at("07:07")).values()).extracting(Outcome::kind)
                .containsExactly(Kind.COMPLETED);
        // At 07:03 it is halfway: pending, not lost or short.
        List<Report> halfway = finished.stream().filter(r -> r.time().isBefore(at("07:03"))).toList();
        assertThat(judge(List.of(trip), halfway, at("07:03")).values()).extracting(Outcome::kind)
                .containsExactly(Kind.PENDING);
        // Seen last at 07:02:40 and not since: lost only once 15 minutes have passed.
        assertThat(judge(List.of(trip), halfway, at("07:17")).values()).extracting(Outcome::kind)
                .containsExactly(Kind.PENDING);
        assertThat(judge(List.of(trip), halfway, at("07:18")).values()).extracting(Outcome::kind)
                .containsExactly(Kind.LOST);
    }

    @Test
    void matchesReportsByTheTimeAtTheirNextStop() {
        ScheduledTrip arriving = trip("009-01", "North", "07:00");
        ScheduledTrip leaving = trip("009-01", "South", "07:12");
        List<ScheduledTrip> brigade = List.of(arriving, leaving);
        // Waiting at the terminus at 07:09 for the 07:12 trip, under another headsign: the next trip, not the last.
        Report waiting = new Report(1, "V1", at("07:09"), "9", "009-01", "Południe", 0, 0, 53.112, LON);
        assertThat(TripMatching.match(waiting, brigade)).isSameAs(leaving);
        // Heading to stop 4 of the first trip at 07:07.
        assertThat(TripMatching.match(new Report(1, "V1", at("07:07"), "9", "009-01", "North", 0, 4, 53.11, LON),
                brigade)).isSameAs(arriving);
        // Ten minutes late: still the first trip, by its scheduled time.
        assertThat(TripMatching.match(new Report(1, "V1", at("07:16"), "9", "009-01", "North", 600, 3, 53.1, LON),
                brigade)).isSameAs(arriving);
        // Another route, or an hour away: nothing.
        assertThat(TripMatching.match(new Report(1, "V1", at("07:07"), "10", "009-01", "North", 0, 4, 0, 0),
                brigade)).isNull();
        assertThat(TripMatching.match(new Report(1, "V1", at("08:30"), "9", "009-01", "North", 0, 4, 0, 0),
                brigade)).isNull();
        assertThat(TripMatching.match(waiting, null)).isNull();
    }

    @Test
    void fillsBlankBrigadesFromTheSameBus() {
        List<Report> reports = List.of(
                new Report(1, "V1", at("07:00"), "9", "009-01", "North", 0, 1, 0, 0),
                new Report(1, "V1", at("07:01"), "9", "", "North", 0, 2, 0, 0),
                new Report(1, "V1", at("07:30"), "9", null, "North", 0, 3, 0, 0),
                new Report(1, "V1", at("07:33"), "9", "009-02", "North", 0, 3, 0, 0),
                new Report(2, "V2", at("07:34"), "9", null, "North", 0, 3, 0, 0));
        assertThat(TripMatching.withBrigades(reports)).extracting(Report::brigade)
                .containsExactly("009-01", "009-01", "009-02", "009-02", null);
    }

    @Test
    void measuresDistanceFromTheRouteAndGapsInRecording() {
        Shape shape = SHAPES.get("S");
        assertThat(TripShapes.distance(shape, 53.105, LON)).isLessThan(1);
        assertThat(TripShapes.distance(shape, 53.105, LON + 0.003)).isBetween(195.0, 205.0);
        assertThat(TripShapes.distance(shape, 53.115, LON)).as("past the end").isBetween(330.0, 340.0);
        // A tracker searching near its last segment gives the same answers.
        TripShapes.Tracker tracker = new TripShapes.Tracker(TripShapes.shape(List.of(
                new double[] {53.10, LON}, new double[] {53.105, LON}, new double[] {53.105, LON + 0.01})));
        assertThat(tracker.distance(53.102, LON)).isLessThan(1);
        assertThat(tracker.distance(53.106, LON + 0.008)).isBetween(105.0, 115.0);
        assertThat(TripShapes.distance(TripShapes.shape(List.<double[]>of(new double[] {53.1, LON})),
                53.101, LON)).isBetween(110.0, 112.0);

        assertThat(RECORDING.covers(at("09:00"), at("09:29"))).isTrue();
        assertThat(RECORDING.covers(at("09:25"), at("09:45"))).isFalse();
        Recording twoMissing = new Recording(Set.of(1L, 4L, 5L));
        assertThat(twoMissing.covers(java.time.Instant.ofEpochSecond(60), java.time.Instant.ofEpochSecond(300)))
                .as("2 minutes missing is not a gap").isTrue();

        ScheduledTrip t = trip("009-01", "North", "07:00");
        assertThat(t.index(2)).isEqualTo(2);
        assertThat(t.index(9)).isEqualTo(4);
        assertThat(t.scheduledAt(3)).isEqualTo(at("07:06"));
        assertThat(Kind.LOST.abnormal()).isTrue();
        assertThat(Kind.COMPLETED.abnormal()).isFalse();
        assertThat(Kind.PENDING.judged()).isFalse();
        assertThat(Set.of(Kind.values()).stream().map(k -> k.key).collect(Collectors.toSet()))
                .contains("short-turned", "no-signal");
    }

    @Test
    void tripsNotSeenWhileTheFeedToldNothingOfTripsAreNotRecorded() {
        ScheduledTrip ran = of("bialystok", trip("009-01", "North", "07:00"));
        ScheduledTrip cutShort = of("bialystok", trip("009-01", "South", "07:15"));
        ScheduledTrip missed = of("bialystok", trip("009-01", "North", "07:45"));
        ScheduledTrip cancelled = of("bialystok", trip("009-02", "North", "07:45"));
        ScheduledTrip later = of("bialystok", trip("009-02", "North", "09:00"));
        ScheduledTrip others = of("wschodexpress", trip("009-03", "North", "07:45"));
        List<ScheduledTrip> trips = List.of(ran, cutShort, missed, cancelled, later, others);
        List<Report> reports = new ArrayList<>(drive(1, ran, 0, 1, 2, 3, 4));
        reports.addAll(drive(1, cutShort, 0, 1));
        // From 07:18 the bus goes on reporting, but without brigade, headsign and next stop.
        for (Instant t = at("07:18"); t.isBefore(at("08:30")); t = t.plusSeconds(20)) {
            reports.add(new Report(1, "V1", t, "9", "", null, null, null, 53.106, LON));
        }
        Set<Long> silent = new HashSet<>();
        for (long m = at("07:18").getEpochSecond() / 60; m < at("08:30").getEpochSecond() / 60; m++) {
            silent.add(m);
        }

        Function<Recording, List<Kind>> kinds = recording -> TripAnomalies.judge(trips, reports, recording, SHAPES, NOON)
                .stream().map(Outcome::kind).toList();

        assertThat(kinds.apply(RECORDING)).as("were the feed all right").containsExactly(Kind.COMPLETED,
                Kind.NO_SIGNAL, Kind.MISSED, Kind.CANCELLED, Kind.CANCELLED, Kind.CANCELLED);
        assertThat(kinds.apply(new Recording(minutes(), Map.of("bialystok", silent))))
                .containsExactly(Kind.COMPLETED, Kind.NOT_RECORDED, Kind.NOT_RECORDED, Kind.NOT_RECORDED,
                        Kind.CANCELLED, Kind.CANCELLED);
    }

    private static ScheduledTrip of(String feed, ScheduledTrip t) {
        return new ScheduledTrip(t.tripId(), t.route(), t.brigade(), t.headsign(), t.departure(), t.arrival(), t.seqs(),
                t.stops(), t.offsets(), t.shapeId(), t.lastStop(), t.places(), t.direction(), feed);
    }
}
