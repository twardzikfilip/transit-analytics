import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  DelayBand,
  FleetSeries,
  RouteActivity,
  ServiceToday,
  StopDwell,
} from '../../core/models/models';

/** A time window ([from, to), ISO instants), and the routes and operators it covers (empty for all). */
export interface HistoryQuery {
  /** Null for all time. */
  from: string | null;
  to: string;
  routes: string[];
  agencies: string[];
}

export const PositionHistoryActions = createActionGroup({
  source: 'Position History',
  events: {
    /** Loads today's service: when its first bus left. */
    'Load Today': emptyProps(),
    'Today Loaded': props<{ today: ServiceToday }>(),
    /** Loads the chart series, the delay bands, the route list and the stops' dwell for a window. */
    Load: props<{ query: HistoryQuery }>(),
    'Fleet Loaded': props<{ series: FleetSeries }>(),
    'Routes Loaded': props<{ routes: RouteActivity[] }>(),
    'Delays Loaded': props<{ delays: DelayBand[] }>(),
    'Dwell Loaded': props<{ dwell: StopDwell[] }>(),
    Failure: props<{ error: string }>(),
  },
});
