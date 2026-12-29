import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, concatMap, map, mergeMap, of, switchMap } from 'rxjs';
import { UsersApi } from '../../core/api/api.services';
import { errorMessage } from '../paged';
import { UsersActions } from './users.actions';

export const load = createEffect(
  (actions$ = inject(Actions), api = inject(UsersApi)) =>
    actions$.pipe(
      ofType(UsersActions.load),
      switchMap(() =>
        api.list().pipe(
          map((users) => UsersActions.loadSuccess({ users })),
          catchError((err: HttpErrorResponse) =>
            of(UsersActions.loadFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

/** Adds a user; a taken name or a broken rule is a toast (409, 400). */
export const create = createEffect(
  (actions$ = inject(Actions), api = inject(UsersApi)) =>
    actions$.pipe(
      ofType(UsersActions.create),
      concatMap(({ user }) =>
        api.create(user).pipe(
          map((created) => UsersActions.createSuccess({ user: created })),
          catchError((err: HttpErrorResponse) =>
            of(UsersActions.createFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const remove = createEffect(
  (actions$ = inject(Actions), api = inject(UsersApi)) =>
    actions$.pipe(
      ofType(UsersActions.delete),
      mergeMap(({ username }) =>
        api.delete(username).pipe(
          map(() => UsersActions.deleteSuccess({ username })),
          catchError((err: HttpErrorResponse) =>
            of(UsersActions.deleteFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);
