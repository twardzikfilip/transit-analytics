package com.transitanalytics.trips;

import com.transitanalytics.gtfs.GtfsFeedException;
import com.transitanalytics.gtfs.GtfsFeedService;
import com.transitanalytics.gtfs.GtfsImportInProgressException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** The city's timetable is looked for once a day, and only when nothing would be lost by an import. */
class CityTimetableRefreshTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 29);

    private final GtfsFeedService feeds = mock(GtfsFeedService.class);
    private final RecordedTrips recorded = mock(RecordedTrips.class);
    private final Clock clock = mock(Clock.class);

    @BeforeEach
    void morning() {
        when(clock.instant()).thenReturn(Instant.parse("2026-12-29T06:50:00Z"));
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
    }

    private CityTimetableRefresh refresh(boolean readOnly) {
        return new CityTimetableRefresh(feeds, recorded, clock, readOnly);
    }

    @Test
    void looksOnceADay() {
        CityTimetableRefresh refresh = refresh(false);
        refresh.refresh();
        refresh.refresh();
        verify(feeds, times(1)).importFeed("bialystok", TODAY);

        when(clock.instant()).thenReturn(Instant.parse("2026-12-30T06:50:00Z"));
        refresh.refresh();
        verify(feeds).importFeed("bialystok", TODAY.plusDays(1));
    }

    @Test
    void waitsForTheDaysStillToBeRecorded() {
        CityTimetableRefresh refresh = refresh(false);
        when(recorded.waiting()).thenReturn(3, 0);
        refresh.refresh();
        verifyNoInteractions(feeds);
        var inOrder = org.mockito.Mockito.inOrder(recorded);
        inOrder.verify(recorded).forgetChanged();
        inOrder.verify(recorded).waiting();
        refresh.refresh();
        verify(feeds).importFeed("bialystok", TODAY);
    }

    @Test
    void triesAgainWhenItFailed() {
        CityTimetableRefresh refresh = refresh(false);
        when(feeds.importFeed(any(), any())).thenThrow(new GtfsFeedException("gone"))
                .thenThrow(new GtfsImportInProgressException("rail")).thenReturn(null);
        for (int i = 0; i < 4; i++) {
            refresh.refresh();
        }
        verify(feeds, times(3)).importFeed("bialystok", TODAY);
    }

    @Test
    void changesNothingOnTheServersDatabaseFromHome() {
        refresh(true).refresh();
        verifyNoInteractions(feeds, recorded);
    }
}
