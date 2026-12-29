import { HttpErrorResponse } from '@angular/common/http';
import { Actions } from '@ngrx/effects';
import { Observable, Subject, of, throwError } from 'rxjs';
import { FleetApi, PositionHistoryApi, RouteDetailApi } from '../core/api/api.services';
import { LivePositionsActions } from './live-positions/live-positions.actions';
import * as liveEffects from './live-positions/live-positions.effects';
import { livePositionsFeature } from './live-positions/live-positions.reducer';
import { PositionHistoryActions } from './position-history/position-history.actions';
import * as historyEffects from './position-history/position-history.effects';
import { FleetActions } from './fleet/fleet.actions';
import * as fleetEffects from './fleet/fleet.effects';
import { fleetFeature } from './fleet/fleet.reducer';

function run<A>(
  effect: (actions$: Actions, api: A) => Observable<unknown>,
  api: A,
  ...dispatched: unknown[]
) {
  const actions = new Subject<unknown>();
  const out: unknown[] = [];
  effect(actions as unknown as Actions, api).subscribe((a) => out.push(a));
  dispatched.forEach((a) => actions.next(a));
  return out;
}

const fail = () =>
  throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'Database down' } }));

describe('fleet effects and reducer', () => {
  const window = { from: 'A', to: 'B' };
  const report = { inUse: 1 } as never;
  const vehicle = { vehicle: { id: 7 } } as never;

  it('loads the fleet and a bus, and does nothing when the bus is cleared', () => {
    const api = {
      report: vi.fn(() => of(report)),
      vehicle: vi.fn(() => of(vehicle)),
    } as unknown as FleetApi;

    expect(run(fleetEffects.load, api, FleetActions.load({ window, agencies: ['BKM'] }))).toEqual([
      FleetActions.loadSuccess({ report }),
    ]);
    expect(api.report).toHaveBeenCalledWith(window, ['BKM']);
    expect(run(fleetEffects.loadVehicle, api, FleetActions.loadVehicle({ id: 7, window }))).toEqual(
      [FleetActions.loadVehicleSuccess({ vehicle })],
    );
    expect(api.vehicle).toHaveBeenCalledWith(7, window);
    expect(run(fleetEffects.loadVehicle, api, FleetActions.clearVehicle())).toEqual([]);
  });

  it("reports the server's message when a request fails", () => {
    const api = { report: fail, vehicle: fail } as unknown as FleetApi;
    expect(run(fleetEffects.load, api, FleetActions.load({ window, agencies: [] }))).toEqual([
      FleetActions.loadFailure({ error: 'Database down' }),
    ]);
    expect(run(fleetEffects.loadVehicle, api, FleetActions.loadVehicle({ id: 7, window }))).toEqual(
      [FleetActions.loadVehicleFailure({ error: 'Database down' })],
    );
  });

  it('keeps the bus shown while it reloads, and drops it for another bus or when cleared', () => {
    const reduce = (...actions: Parameters<typeof fleetFeature.reducer>[1][]) =>
      actions.reduce(fleetFeature.reducer, fleetFeature.reducer(undefined, { type: '@@init' }));
    const loaded = [
      FleetActions.loadVehicle({ id: 7, window }),
      FleetActions.loadVehicleSuccess({ vehicle }),
    ];

    expect(reduce(...loaded, FleetActions.loadVehicle({ id: 7, window }))).toMatchObject({
      vehicle,
      loadingVehicle: true,
    });
    expect(reduce(...loaded, FleetActions.loadVehicle({ id: 8, window })).vehicle).toBeNull();
    expect(reduce(...loaded, FleetActions.clearVehicle())).toMatchObject({
      vehicle: null,
      loadingVehicle: false,
    });
    expect(
      reduce(
        FleetActions.loadVehicle({ id: 7, window }),
        FleetActions.loadVehicleFailure({ error: 'x' }),
      ),
    ).toMatchObject({ loadingVehicle: false, vehicleError: 'x' });
    expect(
      reduce(FleetActions.load({ window, agencies: [] }), FleetActions.loadFailure({ error: 'y' })),
    ).toMatchObject({ loading: false, error: 'y' });
  });
});

describe('position history effects', () => {
  const query = {
    from: '2026-11-16T11:00:00Z',
    to: '2026-11-16T12:00:00Z',
    routes: ['103'],
    agencies: ['BKM'],
  };

  it('loads the fleet, delays and lines of a window, lines and operators, and today', () => {
    const api = {
      fleet: vi.fn(() => of({ stepSeconds: 60, points: [] })),
      delays: () => of([]),
      routes: vi.fn(() => of([])),
      today: () => of({ day: '2026-11-16', from: query.from, end: query.to }),
    } as unknown as PositionHistoryApi;
    const load = PositionHistoryActions.load({ query });

    expect(run(historyEffects.loadFleet, api, load)).toEqual([
      PositionHistoryActions.loadFleetSuccess({ series: { stepSeconds: 60, points: [] } as never }),
    ]);
    expect(api.fleet).toHaveBeenCalledWith(query, query);
    expect(run(historyEffects.loadDelays, api, load)).toEqual([
      PositionHistoryActions.loadDelaysSuccess({ delays: [] }),
    ]);
    expect(run(historyEffects.loadRoutes, api, load)).toEqual([
      PositionHistoryActions.loadRoutesSuccess({ routes: [] }),
    ]);
    expect(api.routes).toHaveBeenCalledWith(query, ['BKM']);
    expect(run(historyEffects.loadToday, api, PositionHistoryActions.loadToday())).toEqual([
      PositionHistoryActions.loadTodaySuccess({
        today: { day: '2026-11-16', from: query.from, end: query.to },
      }),
    ]);
  });

  it('turns failures into a failure action', () => {
    const api = { fleet: fail, routes: fail } as unknown as PositionHistoryApi;
    expect(run(historyEffects.loadFleet, api, PositionHistoryActions.load({ query }))).toEqual([
      PositionHistoryActions.loadFailure({ error: 'Database down' }),
    ]);
  });
});

describe('live map choices', () => {
  const routes = [
    {
      id: 1,
      route: '700',
      name: '700',
      subtype: 'regional' as const,
      geometry: null,
      capacityClass: null,
      operatingAgency: null,
      agency: 'TUROSN',
    },
  ];

  it('loads every recorded operator and every route, each on its own', () => {
    const history = { agencies: () => of(['BKM', 'TUROSN']) } as unknown as PositionHistoryApi;
    const routeApi = { routes: () => of(routes) } as unknown as RouteDetailApi;
    const load = LivePositionsActions.loadChoices();
    const loaded = [
      ...run(liveEffects.loadLiveAgencies, history, load),
      ...run(liveEffects.loadLiveRoutes, routeApi, load),
    ];
    expect(loaded).toEqual([
      LivePositionsActions.loadAgenciesSuccess({ agencies: ['BKM', 'TUROSN'] }),
      LivePositionsActions.loadRoutesSuccess({ routes }),
    ]);
    const state = loaded.reduce<ReturnType<typeof livePositionsFeature.reducer>>(
      (s, a) => livePositionsFeature.reducer(s, a as never),
      livePositionsFeature.reducer(undefined, { type: 'init' }),
    );
    expect(state.agencies).toEqual(['BKM', 'TUROSN']);
    expect(state.routes).toEqual(routes);

    // One failing leaves the other.
    expect(
      run(liveEffects.loadLiveAgencies, { agencies: fail } as unknown as PositionHistoryApi, load),
    ).toEqual([LivePositionsActions.loadChoicesFailure({ error: 'Database down' })]);
  });
});
