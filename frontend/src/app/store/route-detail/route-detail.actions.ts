import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { DelayProfile, RouteDetail, RoutePerformance, RouteRef } from '../../core/models/models';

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
    /** Where along the route delay changes: a part of its own, so its failure leaves the others alone. */
    'Load Delay Profile Success': props<{ profile: DelayProfile }>(),
    'Load Delay Profile Failure': props<{ error: string }>(),
    'Select Failure': props<{ error: string }>(),
  },
});
