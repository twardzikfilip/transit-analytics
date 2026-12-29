import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { RouteDetail, RoutePerformance, RouteRef } from '../../core/models/models';

export const RouteDetailActions = createActionGroup({
  source: 'Route Detail',
  events: {
    /** Loads the routes to pick from. */
    'Load Routes': emptyProps(),
    'Load Routes Success': props<{ routes: RouteRef[] }>(),
    'Load Routes Failure': props<{ error: string }>(),
    /** Loads a route's timetable detail and, separately (it takes longer), its measured performance. */
    Select: props<{ route: string }>(),
    'Load Detail Success': props<{ detail: RouteDetail }>(),
    'Load Performance Success': props<{ route: string; performance: RoutePerformance }>(),
    'Select Failure': props<{ error: string }>(),
  },
});
