import { createFeature, createReducer, on } from '@ngrx/store';
import {
  DelayBand,
  FleetSeries,
  RouteActivity,
  ServiceToday,
  StopDwell,
} from '../../core/models/models';
import { HistoryQuery, PositionHistoryActions } from './position-history.actions';

export interface PositionHistoryState {
  /** Today's service, which the window starts at; null until loaded. */
  today: ServiceToday | null;
  query: HistoryQuery | null;
  /** Vehicles over time for the query. Kept while a new one loads, so the chart doesn't flash. */
  series: FleetSeries | null;
  /** Routes recorded in the window, with their mean delay: the route filter and the most and least delay. */
  routes: RouteActivity[];
  loadingRoutes: boolean;
  /** The stops with the longest mean dwell in the window; null until loaded. */
  dwell: StopDwell[] | null;
  loadingDwell: boolean;
  /** Vehicles and reports per delay band. */
  delays: DelayBand[];
  loadingSeries: boolean;
  error: string | null;
}

const initialState: PositionHistoryState = {
  today: null,
  query: null,
  series: null,
  routes: [],
  loadingRoutes: false,
  dwell: null,
  loadingDwell: false,
  delays: [],
  loadingSeries: false,
  error: null,
};

export const positionHistoryFeature = createFeature({
  name: 'positionHistory',
  reducer: createReducer(
    initialState,
    // Before the first day is known, the figures are as good as loading (a failure ends it).
    on(PositionHistoryActions.loadToday, (state) =>
      state.today
        ? state
        : { ...state, loadingSeries: true, loadingRoutes: true, loadingDwell: true },
    ),
    on(PositionHistoryActions.load, (state, { query }) => ({
      ...state,
      query,
      loadingSeries: true,
      loadingRoutes: true,
      loadingDwell: true,
      error: null,
    })),
    on(PositionHistoryActions.loadFleetSuccess, (state, { series }) => ({
      ...state,
      series,
      loadingSeries: false,
    })),
    on(PositionHistoryActions.loadRoutesSuccess, (state, { routes }) => ({
      ...state,
      routes,
      loadingRoutes: false,
    })),
    on(PositionHistoryActions.loadDwellSuccess, (state, { dwell }) => ({
      ...state,
      dwell,
      loadingDwell: false,
    })),
    on(PositionHistoryActions.loadDelaysSuccess, (state, { delays }) => ({ ...state, delays })),
    on(PositionHistoryActions.loadTodaySuccess, (state, { today }) => ({ ...state, today })),
    on(
      PositionHistoryActions.loadFailure,
      PositionHistoryActions.loadTodayFailure,
      (state, { error }) => ({
        ...state,
        loadingSeries: false,
        loadingRoutes: false,
        loadingDwell: false,
        error,
      }),
    ),
  ),
});
