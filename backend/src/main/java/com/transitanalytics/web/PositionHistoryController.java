package com.transitanalytics.web;

import com.transitanalytics.dwell.StopDwellService;
import com.transitanalytics.common.ReportWindow;
import com.transitanalytics.common.ReportWindows;
import com.transitanalytics.dto.PositionHistoryDto;
import com.transitanalytics.recording.PositionFilter;
import com.transitanalytics.recording.PositionHistoryService;
import com.transitanalytics.timetable.ServicePeriod;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@Tag(name = "Position history", description = "Recorded vehicle positions (time series), by time window")
@RestController
@RequestMapping("/api/positions")
public class PositionHistoryController {

    private static final String ROUTES = "Routes, e.g. 103 (repeat for several); all routes when left out";
    private static final String AGENCIES = "Operators, e.g. BKM (repeat for several); all operators when left out";

    private final PositionHistoryService history;
    private final ReportWindows windows;
    private final StopDwellService dwell;
    private final ServicePeriod service;

    public PositionHistoryController(PositionHistoryService history, ReportWindows windows, StopDwellService dwell,
                                     ServicePeriod service) {
        this.history = history;
        this.windows = windows;
        this.dwell = dwell;
        this.service = service;
    }

    @Operation(summary = "Today's service",
            description = "The timetable date running now, from its first bus's departure to its last bus's planned "
                    + "arrival. Weekend night buses start their date's service after midnight; the day turns over when "
                    + "the next date's first bus leaves. Without a timetable, 03:00 to 03:00.")
    @GetMapping("/today")
    public PositionHistoryDto.ServiceToday today() {
        return service.today();
    }

    @Operation(summary = "Vehicles running and mean delay over time",
            description = "Per bucket of polls made in [from, to): vehicles running (average per poll), peak, reports "
                    + "and mean delay; plus totals. Buckets are 1 minute (one poll) for windows up to 24 hours and "
                    + "grow for longer ones (at most 1,500 points). Windows up to a year.")
    @GetMapping("/fleet")
    public PositionHistoryDto.FleetSeries fleet(
            @Parameter(description = "Start, inclusive (ISO-8601); the first recording when absent", example = "2026-11-16T05:00:00Z") @RequestParam(required = false) Instant from,
            @Parameter(description = "End, exclusive (ISO-8601); now when absent", example = "2026-11-16T17:00:00Z") @RequestParam(required = false) Instant to,
            @Parameter(description = ROUTES) @RequestParam(required = false) List<String> route,
            @Parameter(description = AGENCIES) @RequestParam(required = false) List<String> agency) {
        ReportWindow w = windows.resolve(from, to);
        return history.fleet(w.from(), w.to(), new PositionFilter(route, agency));
    }

    @Operation(summary = "Delay distribution",
            description = "Vehicles and reports per delay band: on time (under 2 min late, or early), 2–5, 5–10, "
                    + "and 10 min or more. A vehicle counts in every band it was in during the window.")
    @GetMapping("/delays")
    public List<PositionHistoryDto.DelayBand> delays(@RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @Parameter(description = ROUTES) @RequestParam(required = false) List<String> route,
            @Parameter(description = AGENCIES) @RequestParam(required = false) List<String> agency) {
        ReportWindow w = windows.resolve(from, to);
        return history.delays(w.from(), w.to(), new PositionFilter(route, agency));
    }

    @Operation(summary = "Routes recorded in a time window", description = "For the route filter, in route order.")
    @GetMapping("/routes")
    public List<PositionHistoryDto.RouteActivity> routes(@RequestParam(required = false) Instant from, @RequestParam(required = false) Instant to,
            @Parameter(description = AGENCIES) @RequestParam(required = false) List<String> agency) {
        ReportWindow w = windows.resolve(from, to);
        return history.routes(w.from(), w.to(), new PositionFilter(null, agency).agencies());
    }

    @Operation(summary = "The stops where buses dwell longest",
            description = "The 5 stops with the longest mean dwell in the window, of at least 20 visits. A visit is a "
                    + "bus's consecutive reports within 50 m of a stop along its route (its route's first and last "
                    + "stops left out): the time it halted there, 0 when it went past; halts over 10 minutes are "
                    + "breaks, left out. Each stop's visits on the chosen routes are pooled (all routes, or the "
                    + "chosen operators' ones, when none is chosen). Worked out per service day and stored.")
    @GetMapping("/dwell")
    public List<PositionHistoryDto.StopDwell> dwell(@RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @Parameter(description = ROUTES) @RequestParam(required = false) List<String> route,
            @Parameter(description = AGENCIES) @RequestParam(required = false) List<String> agency) {
        ReportWindow w = windows.resolve(from, to);
        PositionFilter filter = new PositionFilter(route, agency);
        if (filter.routes().size() == 1) {
            return dwell.top(w, filter.routes().get(0), null);
        }
        List<String> routes = !filter.routes().isEmpty() ? filter.routes()
                : filter.agencies().isEmpty() ? null
                : history.routes(w.from(), w.to(), filter.agencies()).stream()
                .map(PositionHistoryDto.RouteActivity::route).toList();
        return dwell.top(w, null, routes);
    }

    @Operation(summary = "Operators on the feed", description = "For the operator filter: the city operator first.")
    @GetMapping("/agencies")
    public List<String> agencies() {
        return history.agencies();
    }
}
