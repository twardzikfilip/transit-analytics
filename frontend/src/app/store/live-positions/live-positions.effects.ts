import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, exhaustMap, map, of, switchMap } from 'rxjs';
import { PositionHistoryApi, RouteDetailApi, ZbiorkomApi } from '../../core/api/api.services';
import { LivePositionsActions } from './live-positions.actions';

const toFailure = (err: HttpErrorResponse) =>
  of(LivePositionsActions.failure({ error: err.error?.detail ?? err.message ?? 'Request failed' }));

export const loadLivePositions = createEffect(
  (actions$ = inject(Actions), api = inject(ZbiorkomApi)) =>
    actions$.pipe(
      ofType(LivePositionsActions.load),
      // A new poll cancels one still in flight.
      switchMap(() =>
        api.bialystokPositions().pipe(
          map((positions) =>
            LivePositionsActions.loadSuccess({ positions, loadedAt: new Date().toISOString() }),
          ),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

/** The operators and routes the map's filters offer; loaded once per visit, each on its own, so one failing leaves the other. */
export const loadLiveAgencies = createEffect(
  (actions$ = inject(Actions), api = inject(PositionHistoryApi)) =>
    actions$.pipe(
      ofType(LivePositionsActions.loadChoices),
      exhaustMap(() =>
        api.agencies().pipe(
          map((agencies) => LivePositionsActions.loadAgenciesSuccess({ agencies })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);

export const loadLiveRoutes = createEffect(
  (actions$ = inject(Actions), api = inject(RouteDetailApi)) =>
    actions$.pipe(
      ofType(LivePositionsActions.loadChoices),
      exhaustMap(() =>
        api.routes().pipe(
          map((routes) => LivePositionsActions.loadRoutesSuccess({ routes })),
          catchError(toFailure),
        ),
      ),
    ),
  { functional: true },
);
