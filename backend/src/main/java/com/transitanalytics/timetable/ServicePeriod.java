package com.transitanalytics.timetable;

import com.transitanalytics.common.RecentCache;
import com.transitanalytics.domain.TimetableFeed;
import com.transitanalytics.dto.PositionHistoryDto;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

/**
 * Today's service, for the Dashboard: one timetable date, from its first bus's departure to its last bus's arrival.
 * The night buses of Saturdays and Sundays are on those dates' timetables from 00:10, so they start the day; the last
 * buses of the day before, still running after midnight, end it. Today is the latest date whose first bus has left:
 * the day turns over when the next date's first bus leaves (just after midnight at weekends, about 03:20 on
 * weekdays). The trains (rail feed) are left out. Other reports keep the fixed 03:00 day of {@link ServiceDay}.
 */
@Service
public class ServicePeriod {

    /** How long the dates' first and last buses are kept: the timetable changes rarely. */
    static final Duration KEPT_FOR = Duration.ofMinutes(5);

    /** A date's first departure and last arrival, in seconds of its GTFS times. */
    private record Bounds(long first, long last) {
    }

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final RecentCache<LocalDate, Map<LocalDate, Bounds>> bounds;

    public ServicePeriod(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.bounds = new RecentCache<>(clock, KEPT_FOR, 4);
    }

    /**
     * The service day running now. Without a timetable for yesterday or today, the day of {@link ServiceDay}, from
     * 03:00.
     */
    public PositionHistoryDto.ServiceToday today() {
        Instant now = clock.instant();
        LocalDate date = now.atZone(ServiceDay.ZONE).toLocalDate();
        Map<LocalDate, Bounds> known = bounds.get(date, () -> read(date.minusDays(1), date));
        for (LocalDate day : new LocalDate[] {date, date.minusDays(1)}) {
            Bounds b = known.get(day);
            if (b != null) {
                Instant zero = ServiceDay.gtfsTimeZero(day);
                Instant first = zero.plusSeconds(b.first());
                if (!first.isAfter(now)) {
                    return new PositionHistoryDto.ServiceToday(day, first, zero.plusSeconds(b.last()));
                }
            }
        }
        LocalDate day = ServiceDay.serviceDay(now);
        return new PositionHistoryDto.ServiceToday(day, ServiceDay.start(day), ServiceDay.start(day.plusDays(1)));
    }

    /** Per date: the first departure and the last arrival of its bus trips. */
    private Map<LocalDate, Bounds> read(LocalDate from, LocalDate to) {
        Map<LocalDate, Bounds> byDay = new HashMap<>();
        jdbc.query("""
                SELECT cd.date,
                       extract(epoch FROM min(st.departure_time::interval))::bigint AS first,
                       extract(epoch FROM max(st.arrival_time::interval))::bigint AS last
                FROM calendar_date cd
                JOIN trip t ON t.feed = cd.feed AND t.service_id = cd.service_id
                JOIN stop_time st ON st.trip_id = t.id
                WHERE cd.exception_type = 1 AND cd.date BETWEEN ? AND ? AND cd.feed <> ?
                GROUP BY cd.date""",
                rs -> {
                    if (rs.getObject("first") != null && rs.getObject("last") != null) {
                        byDay.put(rs.getDate("date").toLocalDate(), new Bounds(rs.getLong("first"), rs.getLong("last")));
                    }
                },
                Date.valueOf(from), Date.valueOf(to), TimetableFeed.RAIL);
        return byDay;
    }
}
