package com.transitanalytics.brigades;

import com.transitanalytics.domain.TimetableFeed;
import com.transitanalytics.dto.BrigadeDto;
import com.transitanalytics.dto.TripAnomalyDto;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.TripAnomalies.Kind;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.data.StopPasses;
import com.transitanalytics.zbiorkom.BialystokFeed;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import static com.transitanalytics.timetable.TimetableMath.ROUTE_ORDER;

/**
 * A brigade's day: each trip of its timetable, and what actually ran, from the recorded positions. Outcomes are the
 * ones Abnormal trips shows; what ran (which bus, from which stop to which, how late) comes from the reports of the
 * buses that ran the brigade that day, matched to its trips the same way.
 */
@Service
public class BrigadeDayService {

    /** Leaving between 1 min early and 3 min late is on time. */
    static final int ON_TIME_EARLY = -60;
    static final int ON_TIME_LATE = 180;

    private final JdbcTemplate jdbc;

    /**
     * SQL: the key of the operator an agency ({@code agency a}) belongs to: its id in the city's timetable (BKM), else
     * its feed (wschodexpress). Another operator's timetable is one operator, however many agencies it has: Wschód
     * Express's agencies are the municipalities that order its routes, and one bus runs routes of two of them.
     */
    static final String OPERATOR_KEY = "CASE WHEN a.feed = '" + TimetableFeed.MAIN + "' THEN a.gtfs_id ELSE a.feed END";

    public BrigadeDayService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Every brigade of an operator in the timetable, whatever day it runs, each with the routes it runs. Every operator
     * is offered: the city's agencies, and each other feed as one (named after its agencies); one whose brigades are
     * neither in its timetable nor learnt from the recordings has none.
     *
     * @param agency the operator's key ({@link #OPERATOR_KEY}); null or unknown: the city's (BKM), else the operator
     *               with most trips
     */
    public BrigadeDto.BrigadeList brigades(String agency) {
        List<BrigadeDto.Agency> agencies = jdbc.query("""
                SELECT %s AS key, string_agg(DISTINCT a.name, ', ') AS name, count(*) AS trips, a.feed <> ? AS other
                FROM trip t JOIN route r ON r.id = t.route_id JOIN agency a ON a.id = r.agency_id
                WHERE a.feed <> '%s'
                GROUP BY 1, a.feed
                ORDER BY other, trips DESC, name""".formatted(OPERATOR_KEY, TimetableFeed.RAIL),
                (rs, i) -> new BrigadeDto.Agency(rs.getString("key"), rs.getString("name")), TimetableFeed.MAIN);
        List<String> ids = agencies.stream().map(BrigadeDto.Agency::id).toList();
        // A former key of one of a feed's agencies (wschodexpress-2) is its feed's.
        String known = agency == null ? null : ids.stream()
                .filter(id -> agency.equals(id) || agency.startsWith(id + "-")).findFirst().orElse(null);
        String chosen = known != null ? known
                : ids.contains(BialystokFeed.CITY_AGENCY) ? BialystokFeed.CITY_AGENCY
                : ids.isEmpty() ? null : ids.get(0);
        if (chosen == null) {
            return new BrigadeDto.BrigadeList(null, agencies, List.of());
        }
        // A brigade with any trip of the operator, with all its routes (of any operator).
        List<BrigadeDto.BrigadeRef> brigades = new ArrayList<>(jdbc.query("""
                SELECT %s AS brigade, array_agg(DISTINCT coalesce(nullif(r.short_name, ''), r.long_name)) AS lines
                FROM trip t JOIN route r ON r.id = t.route_id JOIN agency a ON a.id = r.agency_id
                WHERE %s
                GROUP BY 1
                HAVING bool_or(%s = ?)""".formatted(ServiceDay.BRIGADE_SQL, ServiceDay.NAMED_BRIGADE_SQL,
                        OPERATOR_KEY),
                (rs, i) -> new BrigadeDto.BrigadeRef(rs.getString("brigade"),
                        List.of((String[]) rs.getArray("lines").getArray()).stream().sorted(ROUTE_ORDER).toList()),
                chosen));
        brigades.sort(Comparator.comparing((BrigadeDto.BrigadeRef b) -> b.routes().get(0), ROUTE_ORDER)
                .thenComparing(BrigadeDto.BrigadeRef::brigade));
        return new BrigadeDto.BrigadeList(chosen, agencies, brigades);
    }

    /**
     * A scheduled trip with its outcome (null: not judged, as not recorded) and what ran, from its matched reports.
     *
     * @param first the brigade's first trip that day: trips to its destination are direction 0
     */
    public static BrigadeDto.Trip trip(ScheduledTrip trip, Outcome outcome, List<Report> reports, ScheduledTrip first) {
        Kind kind = outcome == null ? Kind.NOT_RECORDED : outcome.kind();
        List<TripAnomalyDto.Phrase> note = outcome == null || outcome.trip() == null ? null : outcome.trip().note();
        List<BrigadeDto.ActualRun> runs = runs(trip, reports);
        String last = trip.stops()[trip.size() - 1];
        int direction = Objects.equals(last, first.stops()[first.size() - 1]) ? 0 : 1;
        return new BrigadeDto.Trip(trip.tripId(), trip.route(), trip.headsign(), trip.stops()[0], last, direction,
                trip.departure(), trip.arrival(), trip.size(), kind.key, note, runs, missing(trip, kind, runs));
    }

    /** What ran: the trip's reports split where the bus changes, each part from its first stop to its last. */
    public static List<BrigadeDto.ActualRun> runs(ScheduledTrip trip, List<Report> reports) {
        List<Report> sorted = reports.stream().filter(r -> r.nextSeq() != null)
                .sorted(Comparator.comparing(Report::time)).toList();
        List<BrigadeDto.ActualRun> runs = new ArrayList<>();
        int start = 0;
        for (int i = 1; i <= sorted.size(); i++) {
            if (i == sorted.size() || sorted.get(i).vehicleId() != sorted.get(start).vehicleId()) {
                runs.add(run(trip, sorted.subList(start, i)));
                start = i;
            }
        }
        return runs;
    }

    private static BrigadeDto.ActualRun run(ScheduledTrip trip, List<Report> part) {
        int from = part.stream().mapToInt(r -> trip.index(r.nextSeq())).min().orElse(0);
        int to = part.stream().mapToInt(r -> trip.index(r.nextSeq())).max().orElse(0);
        // The delay setting off: once it heads beyond its first stop (before, it may be waiting at the terminus).
        Integer startDelay = part.stream().filter(r -> trip.index(r.nextSeq()) > from).map(Report::usableDelay)
                .filter(Objects::nonNull).findFirst()
                .orElse(part.stream().map(Report::usableDelay).filter(Objects::nonNull).findFirst().orElse(null));
        Integer endDelay = part.stream().map(Report::usableDelay).filter(Objects::nonNull)
                .reduce((a, b) -> b).orElse(null);
        // Up to its last report: the one arriving, when it got to the last stop (TripMatching.withoutLayover).
        Instant arrival = part.get(part.size() - 1).time();
        Instant departure = departure(trip, part, from, startDelay);
        return new BrigadeDto.ActualRun(part.get(0).vehicle(), from + 1, to + 1, trip.stops()[from], trip.stops()[to],
                departure, arrival, startDelay, endDelay);
    }

    /**
     * When a bus set off on its part: when it left the trip's first stop ({@link StopPasses}), or, first seen further
     * on, its first report heading to stop {@code from}. By the reports, not by the timetable and the delay: the feed
     * may measure the delay against another timetable than ours.
     */
    private static Instant departure(ScheduledTrip trip, List<Report> part, int from, Integer startDelay) {
        List<Report> atFrom = part.stream().filter(r -> trip.index(r.nextSeq()) == from).toList();
        if (from > 0) {
            return atFrom.get(0).time();
        }
        double[][] places = trip.places();
        StopPasses.Pass left = StopPasses.of(trip, part,
                places == null ? null : StopPasses.metres(Arrays.asList(places)))[0];
        if (left != null) {
            return left.at();
        }
        // It left while it wasn't reporting: by its delay, but within the gap. Never seen leaving: it ran nothing.
        Report waiting = atFrom.get(0);
        Report gone = null;
        for (Report r : part) {
            if (trip.index(r.nextSeq()) == 0) {
                waiting = r;
            } else if (!r.time().isBefore(atFrom.get(0).time())) {
                gone = r;
                break;
            }
        }
        if (gone == null) {
            return part.get(part.size() - 1).time();
        }
        Instant due = startDelay == null ? gone.time() : trip.departure().plusSeconds(startDelay);
        return due.isBefore(waiting.time()) ? waiting.time() : due.isAfter(gone.time()) ? gone.time() : due;
    }

    /**
     * The parts of a judged trip nobody ran (or no bus was seen on): before the first run, between runs where stops
     * were skipped, and after the last. A completed trip may end a stop or two short of its last report: not missing.
     */
    static List<BrigadeDto.Missing> missing(ScheduledTrip trip, Kind kind, List<BrigadeDto.ActualRun> runs) {
        int last = trip.size();
        if (kind == Kind.MISSED || kind == Kind.CANCELLED) {
            return List.of(new BrigadeDto.Missing(1, last, trip.departure(), trip.arrival(), "not-run"));
        }
        if (runs.isEmpty() || !Set.of(Kind.LOST, Kind.SHORT_TURNED, Kind.NO_SIGNAL, Kind.VEHICLE_CHANGED)
                .contains(kind)) {
            return List.of();
        }
        String why = kind == Kind.NO_SIGNAL ? "not-seen" : "not-run";
        List<BrigadeDto.Missing> missing = new ArrayList<>();
        int covered = 1;
        for (BrigadeDto.ActualRun run : runs) {
            if (run.fromStop() > covered) {
                missing.add(gap(trip, covered, run.fromStop(), why));
            }
            covered = Math.max(covered, run.toStop());
        }
        if (kind != Kind.VEHICLE_CHANGED && covered < last) {
            missing.add(gap(trip, covered, last, why));
        }
        return missing;
    }

    private static BrigadeDto.Missing gap(ScheduledTrip trip, int fromStop, int toStop, String why) {
        return new BrigadeDto.Missing(fromStop, toStop, trip.scheduledAt(trip.seqs()[fromStop - 1]),
                trip.scheduledAt(trip.seqs()[toStop - 1]), why);
    }

    public static BrigadeDto.Summary summary(List<BrigadeDto.Trip> trips) {
        int judged = 0;
        int completed = 0;
        int abnormal = 0;
        List<Integer> startDelays = new ArrayList<>();
        Integer maxDelay = null;
        Set<String> buses = new LinkedHashSet<>();
        for (BrigadeDto.Trip t : trips) {
            boolean isJudged = !t.kind().equals(Kind.NOT_RECORDED.key) && !t.kind().equals(Kind.PENDING.key);
            if (isJudged) {
                judged++;
                if (t.kind().equals(Kind.COMPLETED.key)) {
                    completed++;
                } else {
                    abnormal++;
                }
            }
            for (BrigadeDto.ActualRun r : t.runs()) {
                buses.add(r.bus());
                for (Integer d : new Integer[] {r.startDelay(), r.endDelay()}) {
                    if (d != null && (maxDelay == null || d > maxDelay)) {
                        maxDelay = d;
                    }
                }
            }
            if (isJudged && !t.runs().isEmpty() && t.runs().get(0).startDelay() != null) {
                startDelays.add(t.runs().get(0).startDelay());
            }
        }
        int onTime = (int) startDelays.stream().filter(d -> d >= ON_TIME_EARLY && d <= ON_TIME_LATE).count();
        List<Integer> sorted = startDelays.stream().sorted().toList();
        Integer median = sorted.isEmpty() ? null : sorted.get(sorted.size() / 2);
        return new BrigadeDto.Summary(trips.size(), judged, completed, abnormal, onTime, startDelays.size(), median,
                maxDelay, List.copyOf(buses));
    }
}
