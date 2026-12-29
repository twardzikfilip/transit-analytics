package com.transitanalytics.trips;

import com.transitanalytics.common.DaySummaries;
import com.transitanalytics.common.ReportWindows;
import com.transitanalytics.common.WarmUp;
import com.transitanalytics.data.Report;
import com.transitanalytics.data.Reports;
import com.transitanalytics.data.ScheduledTrip;
import com.transitanalytics.data.Shapes;
import com.transitanalytics.data.Timetables;
import com.transitanalytics.domain.CityTime;
import com.transitanalytics.gtfs.GtfsImported;
import com.transitanalytics.timetable.ServiceDay;
import com.transitanalytics.trips.RecordedTripStore.DayState;
import com.transitanalytics.trips.TripAnomalies.Outcome;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Builds the recorded trips: each service day once it is over (all its trips, from all its positions), and the
 * running day's trips once they are settled. Days are built again when their positions change (a spool or archive
 * replay) or the rules do ({@link TripBuilder#LOGIC}).
 */
@Service
public class RecordedTrips {

    private static final Logger log = LoggerFactory.getLogger(RecordedTrips.class);
    /** A running day's trip is kept once it was due to arrive this long ago: its outcome hardly changes after. */
    static final Duration SETTLED_AFTER = Duration.ofMinutes(60);
    /** A trip whose bus still reported this recently may be running (very late): it isn't kept yet. */
    static final Duration QUIET_FOR = Duration.ofMinutes(10);
    /**
     * A day is built whole this long after the next one starts: the night routes run to about 04:10, late buses get 20
     * minutes more, outcomes settle in 30, and an hour is left for late positions.
     */
    static final Duration DAY_OVER_AFTER = Duration.ofHours(3);

    /** An import no longer waits for a day whose build failed this many times in a row… */
    static final int GIVE_UP_AFTER = 3;
    /** …and that is at least this many days back. */
    static final int GIVE_UP_DAYS = 3;

    private final Timetables timetables;
    private final Reports reports;
    private final Shapes shapes;
    private final TripAnomalyService anomalies;
    private final RecordedTripStore store;
    private final DaySummaries summaries;
    private final ReportWindows windows;
    private final Clock clock;
    private final boolean readOnly;
    private final DayTrips dayTrips;
    /** One at a time: builds (hourly, nightly, at startup), comparisons with an import, and keeping settled trips. */
    private final ReentrantLock building = new ReentrantLock();
    /** How many times in a row each day's build failed since the start. */
    private final Map<LocalDate, Integer> failures = new ConcurrentHashMap<>();
    private volatile BusShapes busShapes;

    /** Bus route shapes, for the timetable they were read from. */
    private record BusShapes(String version, Map<String, List<double[]>> byId) {
    }

    public RecordedTrips(Timetables timetables, Reports reports, Shapes shapes, TripAnomalyService anomalies,
                         RecordedTripStore store, DaySummaries summaries, ReportWindows windows, Clock clock,
                         @Value("${app.read-only:false}") boolean readOnly) {
        this.timetables = timetables;
        this.reports = reports;
        this.shapes = shapes;
        this.anomalies = anomalies;
        this.store = store;
        this.summaries = summaries;
        this.windows = windows;
        this.clock = clock;
        this.readOnly = readOnly;
        this.dayTrips = new DayTrips(timetables, store);
    }

    /** Whether trips are built here: not when kept off, nor on the server's database from home (read-only). */
    boolean active() {
        return store.enabled() && !readOnly;
    }

    /** At startup, in the background: the days not built yet (all of them, the first time). */
    @EventListener(value = ApplicationReadyEvent.class, condition = WarmUp.ENABLED)
    public void buildAtStartup() {
        if (active()) {
            WarmUp.inBackground("recorded-trips", RecordedTrips.class, this::buildOverDays);
        }
    }

    /**
     * Every hour: builds each day that is over and not built with the current rules, newest first.
     *
     * @return how many days were built
     */
    @Scheduled(cron = "${app.recorded-trips.build-cron:0 20 * * * *}", zone = CityTime.ZONE_ID)
    public int buildOverDays() {
        if (!active() || !building.tryLock()) {
            return 0;
        }
        try {
            comparePending();
            Instant first = windows.firstRecording();
            if (first == null) {
                return 0;
            }
            Instant now = clock.instant();
            Map<LocalDate, DayState> built = store.days();
            int count = 0;
            for (LocalDate day = ServiceDay.serviceDay(now); !day.isBefore(ServiceDay.serviceDay(first));
                 day = day.minusDays(1)) {
                DayState state = built.get(day);
                if (over(day, now) && (state == null || !state.built())) {
                    try {
                        build(day);
                        failures.remove(day);
                        count++;
                    } catch (RuntimeException ex) {
                        // The older days are built all the same; the next run tries this one again.
                        failures.merge(day, 1, Integer::sum);
                        log.warn("Trips of {} not built", day, ex);
                    }
                }
            }
            return count;
        } finally {
            building.unlock();
        }
    }

    /** Every night: days whose positions changed since they were built are built again. */
    @Scheduled(cron = "${app.recorded-trips.check-cron:0 45 6 * * *}", zone = CityTime.ZONE_ID)
    public void check() {
        forgetChanged();
        buildOverDays();
    }

    /** Forgets the built days whose positions changed since (a replay, or a merge of other positions). */
    void forgetChanged() {
        if (!active()) {
            return;
        }
        store.days().values().stream().filter(DayState::built).forEach(d -> {
            if (store.positions(d.day()) != d.positions()) {
                log.info("Positions of {} changed: its trips are built again", d.day());
                store.forget(d.day());
            }
        });
    }

    /**
     * Every few minutes: keeps the running day's trips (and the day before's, until it is due to be built) once
     * settled. Not while days are built or compared: the next run catches up.
     */
    @Scheduled(fixedDelayString = "${app.recorded-trips.settled-every:PT5M}",
            initialDelayString = "${app.recorded-trips.settled-delay:PT3M}")
    public void storeSettled() {
        if (!active() || !building.tryLock()) {
            return;
        }
        try {
            Instant now = clock.instant();
            LocalDate today = ServiceDay.serviceDay(now);
            for (LocalDate day : List.of(today.minusDays(1), today)) {
                if (!over(day, now) && store.day(day).filter(DayState::built).isEmpty()) {
                    try {
                        storeSettled(day, now);
                    } catch (RuntimeException ex) {
                        log.warn("Settled trips of {} not kept: {}", day, ex.toString());
                    }
                }
            }
        } finally {
            building.unlock();
        }
    }

    /**
     * Keeps a running day's trips that were due to arrive {@link #SETTLED_AFTER} ago, are no longer being run
     * ({@link #QUIET_FOR}) and aren't kept yet, matched and judged as Trips does it. None while trips are kept that an
     * import replaced: the new ones would stand beside them.
     *
     * @return how many were kept
     */
    int storeSettled(LocalDate day, Instant now) {
        DayTrips.Trips known = dayTrips.of(day, null);
        List<ScheduledTrip> trips = known.current();
        Set<String> kept = store.keys(day);
        Set<String> replaced = new HashSet<>(kept);
        Stream.concat(trips.stream(), known.dropped().stream()).forEach(t -> replaced.remove(TripAnomalies.key(t)));
        if (!replaced.isEmpty()) {
            return 0;
        }
        List<ScheduledTrip> settled = trips.stream()
                .filter(t -> t.arrival().plus(SETTLED_AFTER).isBefore(now) && !kept.contains(TripAnomalies.key(t)))
                .toList();
        if (settled.isEmpty()) {
            return 0;
        }
        Set<String> brigades = settled.stream().map(ScheduledTrip::brigade).collect(Collectors.toSet());
        TripBuilder.Day matched = anomalies.soFar(day, trips, brigades, now);
        Map<String, List<double[]>> byShape = busShapes();
        List<RecordedTrip> over = settled.stream().filter(t -> quiet(matched.on(t), now))
                .map(t -> matched.record(t, byShape.get(t.shapeId()))).toList();
        store.add(day, over);
        return over.size();
    }

    /**
     * Builds a day's trips from all its positions, judged as Abnormal trips judges a day that is over, and keeps them
     * in place of what was kept of it.
     */
    void build(LocalDate day) {
        summaries.compute(() -> {
            long started = System.nanoTime();
            long positions = store.positions(day);
            List<ScheduledTrip> trips = dayTrips.of(day, null).current();
            List<Report> read = trips.isEmpty() ? List.of()
                    : reports.of(ServiceDay.start(day), TripAnomalyService.reportsEnd(day, trips));
            List<Outcome> outcomes = anomalies.judgeDay(day, trips, read, clock.instant());
            TripBuilder.Day matched = new TripBuilder.Day(day, trips, read, outcomes);
            Map<String, List<double[]>> byShape = busShapes();
            List<RecordedTrip> built = trips.stream().map(t -> matched.record(t, byShape.get(t.shapeId()))).toList();
            // Trips judged before that the timetable lacks now (an import dropped them): kept trips stay kept (see
            // RecordedTripStore.replace); outcomes judged but never kept still come from the day's stored outcomes.
            Set<String> superseded = superseded(day, built);
            if (!superseded.isEmpty()) {
                log.info("{} kept trips of {} make way for the ones a new timetable has", superseded.size(), day);
                anomalies.superseded(day, superseded, outcomes, positions);
            }
            Set<String> keys = new HashSet<>(store.allKeys(day));
            keys.removeAll(superseded);
            built.forEach(t -> keys.add(t.key()));
            boolean complete = keys.containsAll(anomalies.storedOutcomeKeys(day));
            store.replace(day, built, superseded, positions, complete);
            anomalies.recordedAgain(day);
            log.info("Trips of {} built: {} from {} positions{} in {} ms", day, built.size(), positions,
                    complete ? "" : " (some trips judged before are missing from the timetable)",
                    (System.nanoTime() - started) / 1_000_000);
            return null;
        });
        WarmUp.pauseNow();
    }

    /** The kept trips of a day (keys) whose feed still covers it, but with other trips: an import gave them new ids. */
    private Set<String> superseded(LocalDate day, List<RecordedTrip> built) {
        Set<String> feeds = timetables.feedsOn(day);
        feeds.retainAll(built.stream().map(RecordedTrip::feed).collect(Collectors.toSet()));
        Set<String> superseded = new HashSet<>();
        feeds.forEach(feed -> superseded.addAll(store.schedules(day, feed).keySet()));
        built.forEach(t -> superseded.remove(t.key()));
        return superseded;
    }

    /**
     * After an import, in the background: once no day is being built from the timetable before it. When it is cut short
     * (a restart, a failure), the hourly run or the next start does it.
     */
    @EventListener
    public void afterImport(GtfsImported imported) {
        if (active() && timetables.records(imported.feed())) {
            WarmUp.inBackground("recorded-trips-import", RecordedTrips.class, () -> {
                building.lock();
                try {
                    comparePending();
                } finally {
                    building.unlock();
                }
            });
        }
    }

    /** Compares the kept days with each import they weren't compared with yet, and remembers it once done. */
    void comparePending() {
        store.notCompared().forEach((feed, importedAt) -> {
            if (timetables.records(feed)) {
                try {
                    compare(feed);
                    store.compared(feed, importedAt);
                } catch (RuntimeException ex) {
                    log.warn("Recorded trips not compared with the import of {}, tried again in an hour", feed, ex);
                }
            }
        });
    }

    /**
     * Compares the kept days a feed's timetable covers with it: a built day with other trips, times or stops is built
     * again (by the hourly run); of the running day, the trips that differ are dropped, and kept anew once settled.
     * Other days not built yet are left alone: their build replaces the old trips, also in the stored outcomes.
     */
    void compare(String feed) {
        LocalDate today = ServiceDay.serviceDay(clock.instant());
        for (DayState state : store.days().values()) {
            LocalDate day = state.day();
            if (!state.built() && !day.equals(today)) {
                continue;
            }
            if (!timetables.feedsOn(day).contains(feed)) {
                continue;
            }
            Map<String, String> now = timetables.trips(day, new String[] {feed}, null).stream()
                    .collect(Collectors.toMap(TripAnomalies::key, RecordedTripStore::schedule, (a, b) -> a));
            Map<String, String> kept = store.schedules(day, feed);
            if (now.isEmpty()) {
                continue;
            }
            if (!state.built()) {
                store.drop(day, kept.entrySet().stream().filter(e -> !e.getValue().equals(now.get(e.getKey())))
                        .map(Map.Entry::getKey).collect(Collectors.toSet()));
            } else if (!kept.equals(now)) {
                log.info("The timetable of {} changed for {}: its trips are built again", feed, day);
                store.forget(day);
            }
        }
    }

    /**
     * How many days that are over still wait to be built (from the timetable as it is now). Older days that keep
     * failing don't count ({@link #GIVE_UP_AFTER}, {@link #GIVE_UP_DAYS}): they would hold back the timetable for good.
     */
    int waiting() {
        Instant first = active() ? windows.firstRecording() : null;
        if (first == null) {
            return 0;
        }
        Instant now = clock.instant();
        Map<LocalDate, DayState> days = store.days();
        List<LocalDate> waiting = ServiceDay.serviceDay(first).datesUntil(ServiceDay.serviceDay(now).plusDays(1))
                .filter(day -> over(day, now) && (days.get(day) == null || !days.get(day).built())).toList();
        LocalDate recent = ServiceDay.serviceDay(now).minusDays(GIVE_UP_DAYS);
        List<LocalDate> givenUp = waiting.stream().filter(day -> !day.isAfter(recent)
                && failures.getOrDefault(day, 0) >= GIVE_UP_AFTER).toList();
        if (!givenUp.isEmpty()) {
            log.error("Trips of {} can't be built: the city's timetable no longer waits for them", givenUp);
        }
        return waiting.size() - givenUp.size();
    }

    /** Whether a trip's last report (in time order; none: it isn't running) is {@link #QUIET_FOR} old. */
    private static boolean quiet(List<Report> on, Instant now) {
        return on.isEmpty() || on.get(on.size() - 1).time().plus(QUIET_FOR).isBefore(now);
    }

    /** Whether a day is over long enough to build it whole ({@link #DAY_OVER_AFTER}). */
    static boolean over(LocalDate day, Instant now) {
        return ServiceDay.start(day.plusDays(1)).plus(DAY_OVER_AFTER).isBefore(now);
    }

    private Map<String, List<double[]>> busShapes() {
        String version = shapes.busesVersion();
        BusShapes current = busShapes;
        if (current == null || !current.version().equals(version)) {
            current = new BusShapes(version, shapes.buses());
            busShapes = current;
        }
        return current.byId();
    }
}
