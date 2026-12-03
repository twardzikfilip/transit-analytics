import { LivePosition, RouteRef } from '../../../core/models/models';
import {
  agencyName,
  agencyOptions,
  delayedOver,
  lineGroups,
  ofAgencies,
  ofRoutes,
  ofTarget,
  parseMinDelay,
} from './live-filters';

describe('live map filters', () => {
  const bus = (vehicleNumber: string, delaySeconds: number | null): LivePosition => ({
    vehicleId: 1,
    vehicleNumber,
    type: 'BUS',
    agency: 'BKM',
    model: null,
    routeName: '18',
    subtype: 'urban',
    brigade: null,
    headsign: null,
    latitude: 53.13,
    longitude: 23.16,
    bearing: null,
    delaySeconds,
    timestamp: null,
    upcomingStops: [],
  });
  const buses = [
    bus('early', -60),
    bus('on-time', 0),
    bus('3min', 180),
    bus('3min1s', 181),
    bus('unknown', null),
  ];

  it('keeps everything without a delay filter, else only vehicles more than the given minutes late', () => {
    expect(delayedOver(buses, null)).toHaveLength(5);
    expect(delayedOver(buses, 2).map((b) => b.vehicleNumber)).toEqual(['3min', '3min1s']);
  });

  it('reads the delay from the URL, accepting only its choices', () => {
    expect(parseMinDelay('1')).toBe(1);
    expect(parseMinDelay('10')).toBe(10);
    expect(parseMinDelay('3')).toBeNull();
    expect(parseMinDelay(null)).toBeNull();
    expect(parseMinDelay('')).toBeNull();
    expect(parseMinDelay('abc')).toBeNull();
  });

  it('filters by operators, lines and one picked bus', () => {
    const a = { ...bus('1', 0), agency: 'BKM', routeName: '2', brigade: '002-01' };
    const b = { ...bus('2', 0), agency: 'WSCHODEXPRESS', routeName: '400', brigade: '400-01' };
    const c = { ...bus('3', 0), agency: 'TUROSN', routeName: '700', brigade: null };
    expect(ofAgencies([a, b, c], [])).toEqual([a, b, c]);
    expect(ofAgencies([a, b, c], ['BKM', 'TUROSN'])).toEqual([a, c]);
    expect(ofRoutes([a, b, c], [])).toEqual([a, b, c]);
    expect(ofRoutes([a, b, c], ['400', '700'])).toEqual([b, c]);
    expect(ofTarget([a, b, c], null)).toEqual([a, b, c]);
    expect(ofTarget([a, b, c], { kind: 'vehicle', id: '2' })).toEqual([b]);
    expect(ofTarget([a, b, c], { kind: 'brigade', id: '002-01' })).toEqual([a]);
  });

  it('lists every recorded operator, those live now and the chosen ones, the city first', () => {
    const live = { ...bus('1', 0), agency: 'PKSNOVA' };
    expect(agencyOptions(['WSCHODEXPRESS', 'TUROSN', 'BKM'], [live], ['OTHER'])).toEqual([
      'BKM',
      'OTHER',
      'PKSNOVA',
      'TUROSN',
      'WSCHODEXPRESS',
    ]);
    expect(agencyName('TUROSN')).toBe('Turośń Kościelna');
    expect(agencyName('XYZ')).toBe('XYZ');
  });

  it("groups the lines by kind, night ones after the day's, narrowed to the chosen operators", () => {
    const route = (
      name: string,
      subtype: RouteRef['subtype'],
      agency: string | null,
      id: number | null = 1,
    ) =>
      ({
        id,
        route: name,
        name,
        subtype,
        geometry: null,
        capacityClass: null,
        operatingAgency: null,
        agency,
      }) as RouteRef;
    const routes = [
      route('10', 'urban', 'BKM'),
      route('2', 'urban', 'BKM'),
      route('N1', 'night_urban', 'BKM'),
      route('103', 'suburban', 'BKM'),
      route('400', 'regional', 'WSCHODEXPRESS'),
      route('700', 'regional', 'TUROSN'),
      route('REG', 'urban', null),
      route('J1', 'urban', null, null),
    ];
    const live = {
      ...bus('9', 0),
      agency: 'WSCHODEXPRESS',
      routeName: '999',
      subtype: 'regional' as const,
    };
    expect(lineGroups(routes, [live], [])).toEqual([
      { key: 'urban', routes: ['2', '10', 'J1', 'N1'] },
      { key: 'suburban', routes: ['103'] },
      { key: 'regional', routes: ['400', '700', '999'] },
    ]);
    expect(lineGroups(routes, [live], ['TUROSN', 'WSCHODEXPRESS'])).toEqual([
      { key: 'regional', routes: ['400', '700', '999'] },
    ]);
    expect(lineGroups(routes, [live], ['TUROSN'])).toEqual([{ key: 'regional', routes: ['700'] }]);
  });
});
