import { TripRun, TripRunDetail } from '../core/models/models';

const at = (hhmm: string) => `2026-11-23T${hhmm}:00Z`;

/** Route 103 at 14:00–14:10 on brigade 103-05, run late by bus 230: a trip for tests and stories. */
export function testTripRun(): TripRun {
  return {
    serviceDay: '2026-11-23',
    brigade: '103-05',
    trip: {
      tripId: 't1',
      route: '103',
      headsign: 'Choroszcz',
      from: 'Piastowska',
      to: 'Choroszcz',
      direction: 0,
      departure: at('14:00'),
      arrival: at('14:10'),
      stops: 3,
      kind: 'completed',
      note: null,
      runs: [
        {
          bus: '230',
          fromStop: 1,
          toStop: 3,
          fromName: 'Piastowska',
          toName: 'Choroszcz',
          departure: at('14:02'),
          arrival: at('14:13'),
          startDelay: 120,
          endDelay: 180,
        },
      ],
      missing: [],
    },
    samples: [
      { at: at('14:02'), bus: '230', delay: 120, kmh: null, stop: 2 },
      { at: at('14:07'), bus: '230', delay: 150, kmh: 25, stop: 3 },
    ],
    stands: [],
    averageKmh: 21,
  };
}

/** That trip in detail: its reports, route and stops. */
export function testTripDetail(): TripRunDetail {
  return {
    tripId: 't1',
    run: testTripRun(),
    route: [
      [53.1, 23.1],
      [53.12, 23.12],
      [53.14, 23.14],
    ],
    points: [
      { at: at('14:02'), bus: '230', lat: 53.1, lon: 23.1, delay: 120, kmh: null },
      { at: at('14:07'), bus: '230', lat: 53.12, lon: 23.12, delay: 150, kmh: 25 },
      { at: at('14:12'), bus: '230', lat: 53.14, lon: 23.14, delay: 180, kmh: 25 },
    ],
    stops: [
      {
        index: 1,
        name: 'Piastowska',
        lat: 53.1,
        lon: 23.1,
        scheduled: at('14:00'),
        passed: at('14:02'),
        delay: 120,
        dwellSeconds: 30,
      },
      {
        index: 2,
        name: 'Lipowa',
        lat: 53.12,
        lon: 23.12,
        scheduled: at('14:05'),
        passed: at('14:07'),
        delay: 150,
        dwellSeconds: 45,
      },
      {
        index: 3,
        name: 'Choroszcz',
        lat: 53.14,
        lon: 23.14,
        scheduled: at('14:10'),
        passed: at('14:13'),
        delay: 180,
        dwellSeconds: null,
      },
    ],
  };
}
