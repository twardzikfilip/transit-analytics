import { RouteStats } from '../../core/models/models';
import { frequency, ranked, Ranking } from './rankings';

describe('Route rankings', () => {
  it('gives the time between departures in hours and minutes', () => {
    expect(frequency(7.5)).toBe('every 7.5 min');
    expect(frequency(25.4)).toBe('every 25 min');
    expect(frequency(59.6)).toBe('every 1 h');
    expect(frequency(75)).toBe('every 1 h 15 min');
    expect(frequency(120)).toBe('every 2 h');
  });

  it('gives the longest bar to the most of what the tile is called, from either end', () => {
    const routes = [10, 20, 40].map((minutes) => ({ route: `${minutes}`, minutes }));
    const ranking = {
      value: (l: RouteStats) => (l as unknown as { minutes: number }).minutes,
      format: String,
      amount: (minutes: number) => 60 / minutes,
    } as unknown as Ranking;
    const bars = (r: Ranking, descending: boolean) =>
      ranked(routes as unknown as RouteStats[], r, { label: '', descending }).map((x) => x.share);
    expect(bars(ranking, false)).toEqual([1, 0.5, 0.25]);
    expect(bars(ranking, true)).toEqual([0.25, 0.5, 1]);
    expect(bars({ ...ranking, amount: undefined }, true)).toEqual([1, 0.5, 0.25]);
  });
});
