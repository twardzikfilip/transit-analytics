import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { AppUser, NewUser } from '../../core/models/models';

export const UsersActions = createActionGroup({
  source: 'Users',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ users: AppUser[] }>(),
    Create: props<{ user: NewUser }>(),
    'Create Success': props<{ user: AppUser }>(),
    Delete: props<{ username: string }>(),
    'Delete Success': props<{ username: string }>(),
    Failure: props<{ error: string }>(),
  },
});
