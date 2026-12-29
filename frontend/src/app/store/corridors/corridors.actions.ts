import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { CorridorReport } from '../../core/models/models';

export const CorridorsActions = createActionGroup({
  source: 'Corridors',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ report: CorridorReport }>(),
    'Load Failure': props<{ error: string }>(),
  },
});
