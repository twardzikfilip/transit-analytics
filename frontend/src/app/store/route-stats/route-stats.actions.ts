import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { RouteStatsReport } from '../../core/models/models';

export const RouteStatsActions = createActionGroup({
  source: 'Line Stats',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ report: RouteStatsReport }>(),
    'Load Failure': props<{ error: string }>(),
  },
});
