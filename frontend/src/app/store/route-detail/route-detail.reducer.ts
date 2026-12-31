import { ActionReducer, createFeature, createReducer, on } from '@ngrx/store';
import { DelayProfile, RouteDetail, RoutePerformance, RouteRef } from '../../core/models/models';
import { RouteDetailActions } from './route-detail.actions';

export interface RouteDetailState {
  routes: RouteRef[];
  /** The selected route (route GTFS id). */
  route: string | null;
  /** Timetable detail of the selected route; the previous route's stays while the next one loads. */
  detail: RouteDetail | null;
  /** Measured performance of the selected route, or null while it loads. */
  performance: RoutePerformance | null;
  /** Where along the selected route delay changes, or null while it loads. */
  delayProfile: DelayProfile | null;
  loadingDetail: boolean;
  loadingPerformance: boolean;
  loadingDelayProfile: boolean;
  error: string | null;
}

const initialState: RouteDetailState = {
  routes: [],
  route: null,
  detail: null,
  performance: null,
  delayProfile: null,
  loadingDetail: false,
  loadingPerformance: false,
  loadingDelayProfile: false,
  error: null,
};

const reducer: ActionReducer<RouteDetailState> = createReducer(
  initialState,
  on(RouteDetailActions.loadRoutesSuccess, (state, { routes }) => ({ ...state, routes })),
  on(RouteDetailActions.select, (state, { route }) => ({
    ...state,
    route,
    performance: null,
    delayProfile: null,
    loadingDetail: true,
    loadingPerformance: true,
    loadingDelayProfile: true,
    error: null,
  })),
  on(RouteDetailActions.loadDetailSuccess, (state, { detail }) => ({
    ...state,
    detail,
    loadingDetail: false,
  })),
  on(RouteDetailActions.loadPerformanceSuccess, (state, { route, performance }) =>
    route === state.route ? { ...state, performance, loadingPerformance: false } : state,
  ),
  on(RouteDetailActions.loadDelayProfileSuccess, (state, { profile }) => ({
    ...state,
    delayProfile: profile,
    loadingDelayProfile: false,
  })),
  on(RouteDetailActions.loadDelayProfileFailure, (state, { error }) => ({
    ...state,
    loadingDelayProfile: false,
    error,
  })),
  on(
    RouteDetailActions.loadRoutesFailure,
    RouteDetailActions.selectFailure,
    (state, { error }) => ({
      ...state,
      loadingDetail: false,
      loadingPerformance: false,
      error,
    }),
  ),
);

export const routeDetailFeature = createFeature({ name: 'routeDetail', reducer });
