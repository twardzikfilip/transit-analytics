import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { LivePosition, RouteRef } from '../../core/models/models';

export const LivePositionsActions = createActionGroup({
  source: 'Live Positions',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ positions: LivePosition[]; loadedAt: string }>(),
    Failure: props<{ error: string }>(),
    /** What the map's filters offer: every operator ever recorded and every route. */
    'Load Choices': emptyProps(),
    'Agencies Loaded': props<{ agencies: string[] }>(),
    'Routes Loaded': props<{ routes: RouteRef[] }>(),
  },
});
