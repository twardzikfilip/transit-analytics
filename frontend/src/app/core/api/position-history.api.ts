import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  DelayBand,
  FleetSeries,
  RouteActivity,
  ServiceToday,
  StopDwell,
  WindowQuery,
} from '../models/models';
import { windowParams } from './window-params';

/** What a position-history request covers besides its window: some routes and operators (empty for all). */
export interface HistoryFilter {
  routes: string[];
  agencies: string[];
}

/** Recorded vehicle positions (time series). Times are ISO-8601 instants; `to` is exclusive. */
@Injectable({ providedIn: 'root' })
export class PositionHistoryApi {
  private readonly http = inject(HttpClient);

  fleet(window: WindowQuery, filter: HistoryFilter): Observable<FleetSeries> {
    return this.http.get<FleetSeries>('/api/positions/fleet', { params: params(window, filter) });
  }

  delays(window: WindowQuery, filter: HistoryFilter): Observable<DelayBand[]> {
    return this.http.get<DelayBand[]>('/api/positions/delays', { params: params(window, filter) });
  }

  /** Routes of the operators (all, when none) recorded in the window. */
  routes(window: WindowQuery, agencies: string[]): Observable<RouteActivity[]> {
    return this.http.get<RouteActivity[]>('/api/positions/routes', {
      params: params(window, { routes: [], agencies }),
    });
  }

  /** The stops with the longest mean dwell: on one route, on several pooled, or on every route (the operators'). */
  dwell(window: WindowQuery, filter: HistoryFilter): Observable<StopDwell[]> {
    return this.http.get<StopDwell[]>('/api/positions/dwell', { params: params(window, filter) });
  }

  /** Today's service: from its first bus's departure. */
  today(): Observable<ServiceToday> {
    return this.http.get<ServiceToday>('/api/positions/today');
  }

  /** Operators on the feed, the city operator first. */
  agencies(): Observable<string[]> {
    return this.http.get<string[]>('/api/positions/agencies');
  }
}

/** The window, then each route and operator as a repeated parameter (?route=1&route=2). */
function params(window: WindowQuery, filter: HistoryFilter): Record<string, string | string[]> {
  const p: Record<string, string | string[]> = windowParams(window);
  if (filter.routes.length) p['route'] = filter.routes;
  if (filter.agencies.length) p['agency'] = filter.agencies;
  return p;
}
