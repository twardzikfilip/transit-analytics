import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, exhaustMap, map, of, switchMap } from 'rxjs';
import { RouteDetailApi } from '../../core/api/api.services';
import { errorMessage } from '../paged';
import { RouteDetailActions } from './route-detail.actions';

export const loadRoutes = createEffect(
  (actions$ = inject(Actions), api = inject(RouteDetailApi)) =>
    actions$.pipe(
      ofType(RouteDetailActions.loadRoutes),
      exhaustMap(() =>
        api.routes().pipe(
          map((routes) => RouteDetailActions.loadRoutesSuccess({ routes })),
          catchError((err: HttpErrorResponse) =>
            of(RouteDetailActions.loadRoutesFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

/** Picking another route cancels the previous route's requests. */
export const loadDetail = createEffect(
  (actions$ = inject(Actions), api = inject(RouteDetailApi)) =>
    actions$.pipe(
      ofType(RouteDetailActions.select),
      switchMap(({ route }) =>
        api.detail(route).pipe(
          map((detail) => RouteDetailActions.loadDetailSuccess({ detail })),
          catchError((err: HttpErrorResponse) =>
            of(RouteDetailActions.selectFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const loadPerformance = createEffect(
  (actions$ = inject(Actions), api = inject(RouteDetailApi)) =>
    actions$.pipe(
      ofType(RouteDetailActions.select),
      switchMap(({ route }) =>
        api.performance(route).pipe(
          map((performance) => RouteDetailActions.loadPerformanceSuccess({ route, performance })),
          catchError((err: HttpErrorResponse) =>
            of(RouteDetailActions.selectFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);

export const loadDelayProfile = createEffect(
  (actions$ = inject(Actions), api = inject(RouteDetailApi)) =>
    actions$.pipe(
      ofType(RouteDetailActions.select),
      switchMap(({ route }) =>
        api.delayProfile(route).pipe(
          map((profile) => RouteDetailActions.loadDelayProfileSuccess({ profile })),
          catchError((err: HttpErrorResponse) =>
            of(RouteDetailActions.loadDelayProfileFailure({ error: errorMessage(err) })),
          ),
        ),
      ),
    ),
  { functional: true },
);
