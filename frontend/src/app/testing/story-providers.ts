import { HttpInterceptorFn } from '@angular/common/http';
import { EnvironmentProviders, Provider } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideMockStore } from '@ngrx/store/testing';
import { EMPTY, of } from 'rxjs';
import { BoundaryApi, BusLaneApi, GtfsApi } from '../core/api/api.services';
import { TEST_BOUNDARIES, TEST_BUS_LANES } from './page-testing';

/**
 * Stories have no server: a request never answers (a part that asks the backend itself stays empty). A story gives
 * its data through the store or its own providers.
 */
export const offlineBackend: HttpInterceptorFn = () => EMPTY;

export interface StorySetup {
  /** The store's state, e.g. `stateAfter(stopsFeature, StopsActions.loadSuccess(…))`. */
  state?: Record<string, unknown>;
  /** The URL's query parameters. */
  query?: Record<string, string | string[]>;
  /** The route's path parameters, e.g. `{ brigade: '103-05' }`. */
  path?: Record<string, string>;
}

/**
 * A page's providers in a story, as `renderPage` gives them in a test: a mock store holding `state`, a route with the
 * URL's `query` and `path`, and the city's boundaries and bus lanes for its maps.
 */
export function storyProviders({ state = {}, query = {}, path = {} }: StorySetup = {}): (
  Provider | EnvironmentProviders
)[] {
  const queryMap = convertToParamMap(query);
  const pathMap = convertToParamMap(path);
  return [
    provideRouter([]),
    provideMockStore({ initialState: state }),
    { provide: BoundaryApi, useValue: { boundaries: () => of(TEST_BOUNDARIES) } },
    { provide: BusLaneApi, useValue: { lanes: () => of(TEST_BUS_LANES), report: () => EMPTY } },
    { provide: GtfsApi, useValue: { coverage: () => EMPTY } },
    {
      provide: ActivatedRoute,
      useValue: {
        queryParamMap: of(queryMap),
        paramMap: of(pathMap),
        snapshot: { queryParamMap: queryMap, paramMap: pathMap },
      },
    },
  ];
}
