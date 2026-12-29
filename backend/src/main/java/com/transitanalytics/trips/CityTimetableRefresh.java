package com.transitanalytics.trips;

import com.transitanalytics.domain.CityTime;
import com.transitanalytics.domain.TimetableFeed;
import com.transitanalytics.gtfs.GtfsFeedService;
import com.transitanalytics.gtfs.GtfsImportInProgressException;
import com.transitanalytics.timetable.ServiceDay;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;

/**
 * Imports the city's timetable again once a day, when a new one is published. An import drops the trips of days the new
 * timetable doesn't cover, so it waits until every day that is over has its trips recorded ({@link RecordedTrips}).
 */
@Component
public class CityTimetableRefresh {

    private static final Logger log = LoggerFactory.getLogger(CityTimetableRefresh.class);

    private final GtfsFeedService feeds;
    private final RecordedTrips recorded;
    private final Clock clock;
    private final boolean readOnly;
    /** The service day it was last looked for on. */
    private volatile LocalDate checked;

    public CityTimetableRefresh(GtfsFeedService feeds, RecordedTrips recorded, Clock clock,
                                @Value("${app.read-only:false}") boolean readOnly) {
        this.feeds = feeds;
        this.recorded = recorded;
        this.clock = clock;
        this.readOnly = readOnly;
    }

    /** Every hour of the day until it worked once: days may still be waiting, or the app was off in the morning. */
    @Scheduled(cron = "${app.gtfs.city-refresh-cron:-}", zone = CityTime.ZONE_ID)
    public void refresh() {
        LocalDate today = ServiceDay.serviceDay(clock.instant());
        if (readOnly || today.equals(checked)) {
            return;
        }
        // Positions may have been added to a built day since: it waits to be built again too.
        recorded.forgetChanged();
        int waiting = recorded.waiting();
        if (waiting > 0) {
            log.warn("The city's timetable isn't looked for yet: the trips of {} days are still to be recorded", waiting);
            return;
        }
        try {
            feeds.importFeed(TimetableFeed.MAIN, today);
            checked = today;
        } catch (GtfsImportInProgressException ex) {
            log.info("The city's timetable is looked for in an hour: {}", ex.getMessage());
        } catch (RuntimeException ex) {
            log.warn("The city's timetable not refreshed, tried again in an hour: {}", ex.getMessage());
        }
    }
}
