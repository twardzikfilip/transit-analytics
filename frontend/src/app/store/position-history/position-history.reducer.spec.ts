import { FleetSeries } from '../../core/models/models';
import { PositionHistoryActions } from './position-history.actions';
import { positionHistoryFeature } from './position-history.reducer';

describe('position history reducer', () => {
  const reduce = positionHistoryFeature.reducer;
  const query = {
    from: '2026-11-16T10:00:00Z',
    to: '2026-11-16T11:00:00Z',
    routes: ['103'],
    agencies: ['BKM'],
  };
  const series: FleetSeries = {
    from: query.from,
    to: query.to,
    stepSeconds: 60,
    route: '103',
    points: [{ time: query.from, vehicles: 7, peakVehicles: 7, samples: 7, meanDelaySeconds: 30 }],
    summary: {
      samples: 7,
      vehicles: 8,
      peakVehicles: 7,
      latestVehicles: 7,
      latestPoll: query.from,
      meanDelaySeconds: 30,
      first: query.from,
      last: query.from,
    },
  };

  it('keeps the previous series while a new window loads, then replaces it', () => {
    let state = reduce(undefined, PositionHistoryActions.load({ query }));
    state = reduce(state, PositionHistoryActions.loadFleetSuccess({ series }));
    expect(state.loadingSeries).toBe(false);

    state = reduce(
      state,
      PositionHistoryActions.load({ query: { ...query, routes: [], agencies: [] } }),
    );
    expect(state.loadingSeries).toBe(true);
    expect(state.series).toBe(series);
    expect(state.query?.routes).toEqual([]);
  });

  it('shows loading until the first day is known, then keeps the figures while it is read again', () => {
    let state = reduce(undefined, PositionHistoryActions.loadToday());
    expect(state.loadingSeries).toBe(true);
    const today = { day: '2026-11-16', from: query.from, end: query.to };
    state = reduce(state, PositionHistoryActions.loadTodaySuccess({ today }));
    state = reduce(state, PositionHistoryActions.load({ query }));
    state = reduce(state, PositionHistoryActions.loadFleetSuccess({ series }));
    state = reduce(state, PositionHistoryActions.loadToday());
    expect(state.today).toBe(today);
    expect(state.loadingSeries).toBe(false);
  });

  it('stores lines and delays, and stops loading on failure', () => {
    let state = reduce(
      undefined,
      PositionHistoryActions.loadRoutesSuccess({
        routes: [{ route: '2', samples: 10, meanDelaySeconds: 60, delaySamples: 10 }],
      }),
    );
    expect(state.routes).toHaveLength(1);
    state = reduce(
      state,
      PositionHistoryActions.loadDelaysSuccess({
        delays: [{ fromMinutes: 2, toMinutes: 5, vehicles: 3, reports: 9 }],
      }),
    );
    expect(state.delays[0].vehicles).toBe(3);
    state = reduce(state, PositionHistoryActions.load({ query }));
    state = reduce(
      state,
      PositionHistoryActions.loadFailure({ error: 'The time window can be at most 31 days' }),
    );
    expect(state.loadingSeries).toBe(false);
    expect(state.error).toBe('The time window can be at most 31 days');
  });
});
