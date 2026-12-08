package com.transitanalytics.recording;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Which recorded positions a report counts: those of some routes, by vehicles of some operators. An empty list means
 * all of them. Lists are kept stripped, without blanks or repeats, and sorted, so equal choices make equal keys.
 */
public record PositionFilter(List<String> routes, List<String> agencies) {

    public static final PositionFilter ALL = new PositionFilter(List.of(), List.of());

    public PositionFilter {
        routes = clean(routes);
        agencies = clean(agencies);
    }

    /** One route and one operator, either null for all. */
    public static PositionFilter of(String route, String agency) {
        return new PositionFilter(route == null ? List.of() : List.of(route),
                agency == null ? List.of() : List.of(agency));
    }

    /** A key for caches. All routes end it with "|". */
    String key() {
        return String.join(",", agencies) + "|" + String.join(",", routes);
    }

    /**
     * SQL conditions on {@code position_sample} (with an optional alias), each starting with AND; takes
     * {@link #args()}. Every route in the feed is run by a single operator, so the vehicle's operator picks its routes.
     */
    String sql(String alias) {
        String p = alias.isEmpty() ? "" : alias + ".";
        return (agencies.isEmpty() ? "" : " AND %svehicle_id IN (SELECT id FROM vehicle WHERE agency = ANY(?))".formatted(p))
                + (routes.isEmpty() ? "" : " AND %sroute_name = ANY(?)".formatted(p));
    }

    /** The arguments of {@link #sql}. */
    List<Object> args() {
        List<Object> args = new ArrayList<>();
        if (!agencies.isEmpty()) {
            args.add(agencies.toArray(String[]::new));
        }
        if (!routes.isEmpty()) {
            args.add(routes.toArray(String[]::new));
        }
        return args;
    }

    private static List<String> clean(List<String> values) {
        return values == null ? List.of() : values.stream().filter(Objects::nonNull).map(String::strip)
                .filter(v -> !v.isEmpty()).distinct().sorted().toList();
    }
}
