import { RouteStats, TimePeriod } from '../../core/models/models';
import { decimal, kmh } from '../../shared/format/number';
import { formatDelay } from '../../shared/format/time';
import { t } from '../../core/i18n/t';

/** One way of ranking the routes: its label ("Longest") and which end of the scale comes first. */
export interface RankingSide {
  label: string;
  /** Highest value first. */
  descending: boolean;
}

export const RANKING_GROUPS = ['service', 'speed', 'reliability'] as const;
export type RankingGroup = (typeof RANKING_GROUPS)[number];

/** A tile of rankings: one measure, ranked from either end (e.g. longest ⇄ shortest). */
export interface Ranking {
  key: string;
  /** The heading it stands under. */
  group: RankingGroup;
  title: string;
  /**
   * How much a value has of what the tile is called, for its bar; the value itself unless given. Minutes between buses
   * fall as frequency grows, and unevenness as regularity does, so there the longest bar is still the best line.
   */
  amount?: (value: number) => number;
  /** What is measured, and when. */
  note: string;
  sides: [RankingSide, RankingSide];
  value: (l: RouteStats) => number | null;
  format: (value: number) => string;
}

/** A ranked route: its name, colours and the value shown. */
export interface RankedRoute {
  route: string;
  color: string | null;
  textColor: string | null;
  value: string;
  /** Its bar, 0 to 1 of the longest one listed: the amount of what the tile is called (see `amount`). */
  share: number;
}

export const TOP = 10;

/** "every 7.5 min", "every 25 min", "every 1 h 15 min", "every 2 h". */
export function frequency(minutes: number): string {
  const total = Math.round(minutes);
  if (total < 60) return t('routes.rank.everyMin', { n: minutes < 10 ? decimal(minutes) : total });
  const h = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? t('routes.rank.everyHMin', { h, m: rest }) : t('routes.rank.everyH', { h });
}
const delay = (s: number) => (s > 0 ? '+' : '') + formatDelay(s);

/**
 * The eight tiles under the routes, in three groups: length, speed (peak and off-peak), regularity, delay and
 * frequency (each in peak and off-peak hours); each can be ranked from either end. Regularity is the peak hours' (when it matters most).
 */
export function rankings(peak: string, offPeak: string, delayDays: number): Ranking[] {
  const delayNote = t('routes.rank.delayNote', { days: delayDays });
  const peakNote = t('routes.rank.timetable', { periods: peak });
  const offPeakNote = t('routes.rank.timetable', { periods: offPeak });
  return [
    {
      key: 'length',
      group: 'service',
      title: t('routes.rank.length'),
      note: t('routes.rank.lengthNote'),
      sides: [
        { label: t('routes.rank.longest'), descending: true },
        { label: t('routes.rank.shortest'), descending: false },
      ],
      value: (l) => l.lengthKm,
      format: (v) => t('routes.rank.km', { n: decimal(v) }),
    },
    {
      key: 'peak-speed',
      group: 'speed',
      title: t('routes.rank.peakSpeed'),
      note: peakNote,
      sides: [
        { label: t('routes.rank.fastest'), descending: true },
        { label: t('routes.rank.slowest'), descending: false },
      ],
      value: (l) => l.peakSpeedKmh,
      format: kmh,
    },
    {
      key: 'off-peak-speed',
      group: 'speed',
      title: t('routes.rank.offPeakSpeed'),
      note: offPeakNote,
      sides: [
        { label: t('routes.rank.fastest'), descending: true },
        { label: t('routes.rank.slowest'), descending: false },
      ],
      value: (l) => l.offPeakSpeedKmh,
      format: kmh,
    },
    {
      key: 'regularity',
      group: 'reliability',
      amount: (cv) => 1 - cv,
      title: t('routes.rank.regularity'),
      note: t('routes.rank.regularityNote'),
      sides: [
        { label: t('routes.rank.mostRegular'), descending: false },
        { label: t('routes.rank.leastRegular'), descending: true },
      ],
      value: (l) => l.peakRegularityCv,
      format: (v) => t('routes.rank.cv', { n: decimal(v, 2) }),
    },
    {
      key: 'peak-delay',
      group: 'reliability',
      title: t('routes.rank.peakDelay'),
      note: delayNote,
      sides: [
        { label: t('routes.rank.mostDelayed'), descending: true },
        { label: t('routes.rank.leastDelayed'), descending: false },
      ],
      value: (l) => l.peakDelaySeconds,
      format: delay,
    },
    {
      key: 'peak-frequency',
      group: 'service',
      amount: (minutes) => 60 / minutes,
      title: t('routes.rank.peakFrequency'),
      note: peakNote,
      sides: [
        { label: t('routes.rank.mostFrequent'), descending: false },
        { label: t('routes.rank.leastFrequent'), descending: true },
      ],
      value: (l) => l.peakIntervalMinutes,
      format: frequency,
    },
    {
      key: 'off-peak-delay',
      group: 'reliability',
      title: t('routes.rank.offPeakDelay'),
      note: delayNote,
      sides: [
        { label: t('routes.rank.mostDelayed'), descending: true },
        { label: t('routes.rank.leastDelayed'), descending: false },
      ],
      value: (l) => l.offPeakDelaySeconds,
      format: delay,
    },
    {
      key: 'off-peak-frequency',
      group: 'service',
      amount: (minutes) => 60 / minutes,
      title: t('routes.rank.offPeakFrequency'),
      note: offPeakNote,
      sides: [
        { label: t('routes.rank.mostFrequent'), descending: false },
        { label: t('routes.rank.leastFrequent'), descending: true },
      ],
      value: (l) => l.offPeakIntervalMinutes,
      format: frequency,
    },
  ];
}

/** The top routes of a ranking from one end; routes without a value are left out. Ties keep the routes' order. */
export function ranked(routes: RouteStats[], ranking: Ranking, side: RankingSide): RankedRoute[] {
  const top = routes
    .map((l) => ({ l, v: ranking.value(l) }))
    .filter((x): x is { l: RouteStats; v: number } => x.v !== null)
    .sort((a, b) => (side.descending ? b.v - a.v : a.v - b.v))
    .slice(0, TOP);
  const amount = ranking.amount ?? ((v: number) => v);
  const largest = Math.max(...top.map((x) => amount(x.v)));
  return top.map(({ l, v }) => ({
    route: l.route,
    color: l.color,
    textColor: l.textColor,
    value: ranking.format(v),
    share: largest > 0 ? Math.max(0, amount(v) / largest) : 0,
  }));
}

/** "06:30–08:30, 15:00–17:00". */
export function periodsText(periods: TimePeriod[]): string {
  return periods.map((p) => `${p.from}–${p.to}`).join(', ');
}
