import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Store } from '@ngrx/store';
import { timer } from 'rxjs';
import { TimeSeriesChart } from '../../../shared/time-series-chart/time-series-chart';
import { PositionHistoryActions } from '../../../store/position-history/position-history.actions';
import { positionHistoryFeature } from '../../../store/position-history/position-history.reducer';
import { formatDelay } from '../../../shared/format/time';
import { bandRows, formatShare } from './delay-bands';
import { RouteActivity } from '../../../core/models/models';
import { RouteBadge } from '../../../shared/route-kind/route-kinds';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCard } from '@angular/material/card';
import { MatTableModule } from '@angular/material/table';
import { Collapsible, Loading, StatTile, TileGrid } from '../../../shared/ui';
import { LocalDatePipe, LocalNumberPipe } from '../../../shared/i18n/locale-pipes';
import { intlLocale, t, tn } from '../../../core/i18n/t';

/** Routes with fewer reports with a delay today aren't ranked: a route seen twice doesn't lead. */
export const MIN_DELAY_REPORTS = 50;
/** How many routes the ranking lists. */
export const RANKED = 10;
/** How often today's figures are read again. */
export const REFRESH_MS = 60_000;

/**
 * The routes with the highest mean delay, and with the lowest (running early first), of enough reports; only the
 * chosen routes when there are any (fewer than {@link RANKED} then is fine).
 */
export function delayRankings(
  routes: RouteActivity[],
  chosen: string[] = [],
): { most: RouteActivity[]; least: RouteActivity[] } {
  const ranked = routes.filter(
    (r) =>
      r.meanDelaySeconds !== null &&
      r.delaySamples >= MIN_DELAY_REPORTS &&
      (!chosen.length || chosen.includes(r.route)),
  );
  const byDelay = [...ranked].sort(
    (a, b) => a.meanDelaySeconds! - b.meanDelaySeconds! || a.route.localeCompare(b.route),
  );
  return { most: [...byDelay].reverse().slice(0, RANKED), least: byDelay.slice(0, RANKED) };
}

/** The end of a window running until now: the next full minute, so reloads within it ask the same. */
export function untilNow(now = new Date()): string {
  return new Date(Math.ceil(now.getTime() / 60_000) * 60_000).toISOString();
}

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Recorded vehicle positions of today's service (from its first bus), for the operators and lines chosen on the live
 * map above (mapAgency, mapRoute in the URL; none means all): vehicles running and mean delay, the lines by delay, the
 * stops with the longest dwell and the delay distribution. Read again each minute; the day turns over when the next
 * day's first bus leaves.
 */
@Component({
  selector: 'app-position-history',
  imports: [
    Loading,
    TimeSeriesChart,
    LocalNumberPipe,
    LocalDatePipe,
    RouteBadge,
    StatTile,
    TileGrid,
    Collapsible,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCard,
    MatTableModule,
  ],
  templateUrl: './position-history.html',
  styleUrl: './position-history.scss',
})
export class PositionHistory {
  protected readonly t = t;
  protected readonly tn = tn;
  protected readonly seriesColumns = ['from', 'vehicles', 'peak', 'reports', 'delay'];
  protected readonly bandColumns = ['delay', 'vehicles', 'reports', 'share'];
  protected readonly minDelayReports = MIN_DELAY_REPORTS;
  private readonly store = inject(Store);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });

  protected readonly today = this.store.selectSignal(positionHistoryFeature.selectToday);
  protected readonly series = this.store.selectSignal(positionHistoryFeature.selectSeries);
  protected readonly routes = this.store.selectSignal(positionHistoryFeature.selectRoutes);
  protected readonly loadingSeries = this.store.selectSignal(
    positionHistoryFeature.selectLoadingSeries,
  );
  protected readonly query = this.store.selectSignal(positionHistoryFeature.selectQuery);
  protected readonly loadingRoutes = this.store.selectSignal(
    positionHistoryFeature.selectLoadingRoutes,
  );
  protected readonly dwell = this.store.selectSignal(positionHistoryFeature.selectDwell);
  protected readonly loadingDwell = this.store.selectSignal(
    positionHistoryFeature.selectLoadingDwell,
  );

  /** The live map's choices (URL): the lines and the operators; empty for all. */
  protected readonly chosenRoutes = computed(() => this.params().getAll('mapRoute'), {
    equal: sameList,
  });
  private readonly chosenAgencies = computed(() => this.params().getAll('mapAgency'), {
    equal: sameList,
  });

  /** Which end of the ranking is shown. */
  protected readonly order = signal<'most' | 'least'>('most');
  protected readonly rankings = computed(() => {
    const r = delayRankings(this.routes(), this.chosenRoutes());
    return r.most.length ? r : null;
  });
  protected readonly ranked = computed(() => {
    const r = this.rankings();
    return r ? r[this.order()] : [];
  });

  private readonly delays = this.store.selectSignal(positionHistoryFeature.selectDelays);
  protected readonly delayBands = computed(() => bandRows(this.delays()));

  /** "today from 03:20 · lines 2, 10 · BKM", or with all lines and operators. */
  protected readonly coverage = computed(() => {
    const today = this.today();
    if (!today) return '';
    const agencies = this.chosenAgencies();
    return t('history.coverage', {
      window: t('history.todayLower', { time: this.time(today.from) }),
      routes: this.routesLabel(true),
      operators: agencies.length ? agencies.join(', ') : t('history.allOperatorsLower'),
    });
  });

  /** "All lines", "Line 10" or "Lines 2, 10". */
  protected routesLabel(lower = false): string {
    const routes = this.chosenRoutes();
    if (!routes.length) return t(lower ? 'history.allLinesLower' : 'history.allLines');
    if (routes.length === 1)
      return t(lower ? 'history.lineLower' : 'history.lineX', { route: routes[0] });
    return t(lower ? 'history.linesLower' : 'history.linesX', { routes: routes.join(', ') });
  }

  /** The dwell card's heading: every line's stops, one line's, or several lines'. */
  protected readonly dwellTitle = computed(() => {
    const routes = this.chosenRoutes();
    if (!routes.length) return t('history.dwellAll');
    if (routes.length === 1) return t('history.dwellRoute', { route: routes[0] });
    return t('history.dwellRoutes', { routes: routes.join(', ') });
  });

  protected readonly showTable = signal(false);

  /**
   * Chart inputs: the span is the query's window (today until now), so the axis follows it at once; the points are
   * the loaded series' within it.
   */
  protected readonly charts = computed(() => {
    const s = this.series();
    if (!s) return null;
    const q = this.query();
    const from = q?.from ? Date.parse(q.from) : Date.parse(s.from);
    const to = q ? Date.parse(q.to) : Date.parse(s.to);
    const points = s.points
      .map((p) => ({ ...p, t: Date.parse(p.time) }))
      .filter((p) => p.t >= from && p.t < to);
    return {
      from,
      to,
      stepMs: s.stepSeconds * 1000,
      rows: points,
      vehicles: points.map((p) => ({ time: p.t, value: p.vehicles })),
      delay: points
        .filter((p) => p.meanDelaySeconds !== null)
        .map((p) => ({ time: p.t, value: p.meanDelaySeconds! / 60 })),
    };
  });

  /** Chart formatters: delay values are minutes. */
  protected readonly delayTooltip = (minutes: number) => formatDelay(minutes * 60);
  protected readonly delayAxis = (minutes: number) => t('history.minutes', { n: minutes });
  protected readonly formatDelay = formatDelay;
  protected readonly formatShare = formatShare;

  /** "every 10 s (each poll)", "every minute", or "per 10 min" for longer windows. */
  protected readonly stepLabel = computed(() => {
    const seconds = this.series()?.stepSeconds ?? 60;
    if (seconds < 60) return t('history.stepPoll', { n: seconds });
    if (seconds === 60) return t('history.stepMinute');
    if (seconds % 86_400 === 0) return t('history.stepDays', { n: seconds / 86_400 });
    if (seconds % 3_600 === 0) return t('history.stepHours', { n: seconds / 3_600 });
    return t('history.stepMinutes', { n: seconds / 60 });
  });

  constructor() {
    // Today's service is read each minute; each answer, and each change of the map's operators or lines, loads the
    // figures from its first bus until now.
    this.store.dispatch(PositionHistoryActions.loadToday());
    timer(REFRESH_MS, REFRESH_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.store.dispatch(PositionHistoryActions.loadToday()));
    effect(() => {
      const today = this.today();
      const routes = this.chosenRoutes();
      const agencies = this.chosenAgencies();
      if (!today) return;
      untracked(() =>
        this.store.dispatch(
          PositionHistoryActions.load({
            query: { from: today.from, to: untilNow(), routes, agencies },
          }),
        ),
      );
    });
  }

  /** "03:20" in the city's time as the browser shows it. */
  protected time(iso: string): string {
    return new Intl.DateTimeFormat(intlLocale(), {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
  }
}
