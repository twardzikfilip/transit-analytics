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
    'Load Today Success': props<{ today: ServiceToday }>(),
    'Load Today Failure': props<{ error: string }>(),
    /** Loads the chart series, the delay bands, the route list and the stops' dwell for a window. */
    Load: props<{ query: HistoryQuery }>(),
    'Load Fleet Success': props<{ series: FleetSeries }>(),
    'Load Routes Success': props<{ routes: RouteActivity[] }>(),
    'Load Delays Success': props<{ delays: DelayBand[] }>(),
    'Load Dwell Success': props<{ dwell: StopDwell[] }>(),
    'Load Failure': props<{ error: string }>(),
  },
});
