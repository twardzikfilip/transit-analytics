import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { BrigadeDay, BrigadeList } from '../../core/models/models';

export const BrigadesActions = createActionGroup({
  source: 'Brigades',
  events: {
    /** Every brigade of an agency; null: the city's. */
    'Load List': props<{ agency: string | null }>(),
    'Load List Success': props<{ list: BrigadeList }>(),
    'Load List Failure': props<{ error: string }>(),
    'Load Day': props<{ brigade: string; date: string | null }>(),
    'Load Day Success': props<{ day: BrigadeDay }>(),
    'Load Day Failure': props<{ error: string }>(),
    'Clear Day': emptyProps(),
  },
});
