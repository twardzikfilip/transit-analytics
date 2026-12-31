package com.transitanalytics.dto;

import java.time.LocalDate;
import java.util.List;

/** Where along a route its buses gain or lose delay, over every service day that is over. */
public final class DelayProfileDto {

    private DelayProfileDto() {
    }

    /**
     * @param days          how many service days have runs of the route on its shapes of today; {@code first} and
     *                      {@code last} of them (null: none)
     * @param segmentMeters how long a segment is
     * @param bands         the parts of the day, the whole day first
     */
    public record Profile(String route, int days, LocalDate first, LocalDate last, int segmentMeters,
                          List<DelayGenerationDto.Band> bands, List<Variant> variants) {
    }

    /**
     * A variant of the route with runs measured on it.
     *
     * @param kind     as in the route's detail (main, longer, shorter, depot)
     * @param segments each segment's points, [latitude, longitude], in route order
     * @param runs     per part of the day and segment, how many runs were measured there
     * @param gain     likewise, the mean change in delay in seconds (positive: falling behind); null without runs
     */
    public record Variant(int direction, String shapeId, String headsign, String kind, String firstStop,
                          String lastStop, double km, List<List<double[]>> segments, List<int[]> runs,
                          List<List<Double>> gain, List<Stop> stops) {
    }

    /** @param segment the segment the stop is in */
    public record Stop(String name, double lat, double lon, int segment) {
    }
}
