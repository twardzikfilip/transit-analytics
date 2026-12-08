package com.transitanalytics.timetable;

import com.transitanalytics.DbIntegrationTest;
import com.transitanalytics.TimetableFixture;
import com.transitanalytics.dto.PositionHistoryDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

@DbIntegrationTest
@Transactional
class ServicePeriodIntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void timetable() {
        // Weekdays: buses from 05:00 to 24:20 (00:20 the next night). Saturday 2099-01-03: a night bus at 00:10.
        TimetableFixture weekdays = new TimetableFixture(jdbc, "IT-PERIOD-WD");
        long route = weekdays.route("IT-P1", "Period");
        weekdays.stop("IT-PA", "A", null, 53.1);
        weekdays.stop("IT-PB", "B", null, 53.2);
        weekdays.trip(route, "IT-P1-early", 0, "B", null, "05:00", 20, "IT-PA", "IT-PB");
        weekdays.trip(route, "IT-P1-late", 0, "B", null, "23:50", 30, "IT-PA", "IT-PB");
        jdbc.update("INSERT INTO calendar_date (service_id, date, exception_type) VALUES ('IT-PERIOD-SA', date '2099-01-03', 1)");
        jdbc.update("""
                INSERT INTO trip (gtfs_id, route_id, service_id, direction, headsign) VALUES
                ('IT-P1-night', ?, 'IT-PERIOD-SA', 0, 'B')""", route);
        jdbc.update("""
                INSERT INTO stop_time (trip_id, stop_id, stop_sequence, arrival_time, departure_time)
                SELECT t.id, s.id, 1, '00:10:00', '00:10:00' FROM trip t, stop s
                WHERE t.gtfs_id = 'IT-P1-night' AND s.gtfs_id = 'IT-PA'""");
    }

    @Test
    void aWeekdayRunsFromItsFirstBusToItsLast() {
        PositionHistoryDto.ServiceToday today = at("2099-01-02T10:00");
        assertThat(today.day()).isEqualTo(LocalDate.of(2099, 1, 2));
        assertThat(today.from()).isEqualTo(local("2099-01-02T05:00"));
        assertThat(today.end()).isEqualTo(local("2099-01-03T00:20"));
    }

    @Test
    void theNextDayStartsWithItsFirstBus() {
        assertThat(at("2099-01-03T00:05").day()).as("Saturday's night bus hasn't left yet").isEqualTo(LocalDate.of(2099, 1, 2));
        PositionHistoryDto.ServiceToday saturday = at("2099-01-03T00:15");
        assertThat(saturday.day()).isEqualTo(LocalDate.of(2099, 1, 3));
        assertThat(saturday.from()).isEqualTo(local("2099-01-03T00:10"));
        assertThat(at("2099-01-05T05:30").day()).isEqualTo(LocalDate.of(2099, 1, 5));
    }

    @Test
    void withoutATimetableTheDayStartsAtThree() {
        PositionHistoryDto.ServiceToday today = at("2098-06-10T02:00");
        assertThat(today.day()).isEqualTo(LocalDate.of(2098, 6, 9));
        assertThat(today.from()).isEqualTo(local("2098-06-09T03:00"));
        assertThat(today.end()).isEqualTo(local("2098-06-10T03:00"));
    }

    private PositionHistoryDto.ServiceToday at(String localTime) {
        return new ServicePeriod(jdbc, Clock.fixed(local(localTime), ZoneOffset.UTC)).today();
    }

    private static Instant local(String time) {
        return LocalDateTime.parse(time).atZone(ServiceDay.ZONE).toInstant();
    }
}
