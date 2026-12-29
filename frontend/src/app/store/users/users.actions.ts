import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { AppUser, NewUser } from '../../core/models/models';

export const UsersActions = createActionGroup({
  source: 'Users',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ users: AppUser[] }>(),
    'Load Failure': props<{ error: string }>(),
    Create: props<{ user: NewUser }>(),
    'Create Success': props<{ user: AppUser }>(),
    'Create Failure': props<{ error: string }>(),
    Delete: props<{ username: string }>(),
    'Delete Success': props<{ username: string }>(),
    'Delete Failure': props<{ error: string }>(),
  },
});
