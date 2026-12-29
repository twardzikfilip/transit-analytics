import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { Versions } from '../../core/models/models';

export const VersionsActions = createActionGroup({
  source: 'Versions',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ versions: Versions }>(),
    'Load Failure': props<{ error: string }>(),
  },
});
