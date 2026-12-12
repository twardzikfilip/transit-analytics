import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap } from 'rxjs';
import { PositionHistoryApi } from '../../core/api/api.services';
import { errorMessage } from '../paged';
import { PositionHistoryActions } from './position-history.actions';

const toFailure = (err: HttpErrorResponse) =>
  of(PositionHistoryActions.failure({ error: errorMessage(err) }));

/** A newer window cancels a request still in flight. */
export const loadFleet = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(PositionHistoryActions.load),
      switchMap(({ query }) =>
        api.fleet(query, query).pipe(
          map((series) => PositionHistoryActions.loadFleetSuccess({ series })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

export const loadDelays = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(PositionHistoryActions.load),
      switchMap(({ query }) =>
        api.delays(query, query).pipe(
          map((delays) => PositionHistoryActions.loadDelaysSuccess({ delays })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

export const loadRoutes = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(PositionHistoryActions.load),
      switchMap(({ query }) =>
        api.routes(query, query.agencies).pipe(
          map((routes) => PositionHistoryActions.loadRoutesSuccess({ routes })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

/** The stops with the longest dwell, for the window, routes and operators. */
export const loadDwell = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(PositionHistoryActions.load),
      switchMap(({ query }) =>
        api.dwell(query, query).pipe(
          map((dwell) => PositionHistoryActions.loadDwellSuccess({ dwell })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

/** Today's service; a reload replaces it, so the page moves on when the next day's first bus leaves. */
export const loadToday = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(PositionHistoryActions.loadToday),
      switchMap(() =>
        api.today().pipe(
          map((today) => PositionHistoryActions.loadTodaySuccess({ today })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);
