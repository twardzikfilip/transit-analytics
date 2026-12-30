import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Store } from '@ngrx/store';
import { timer } from 'rxjs';
import { TimeSeriesChart } from '../../../shared/time-series-chart/time-series-chart';
import { PositionHistoryActions } from '../../../store/position-history/position-history.actions';
import { positionHistoryFeature } from '../../../store/position-history/position-history.reducer';
import { formatDelay } from '../../../shared/format/time';
import { bandRows, formatShare } from './delay-bands';
import { injectMapChoices } from './map-choices';
import { RouteActivity } from '../../../core/models/models';
import { RouteBadge } from '../../../shared/route-kind/route-kinds';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatTableModule } from '@angular/material/table';
import { Card, Collapsible, Loading, RankedItem, RankedList } from '../../../shared/ui';
import { LocalDatePipe, LocalNumberPipe } from '../../../shared/i18n/locale-pipes';
import { t, tn } from '../../../core/i18n/t';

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

/**
 * Recorded vehicle positions of today's service (from its first bus), for the operators and lines chosen on the live
 * map above (mapAgency, mapRoute in the URL; none means all): the lines by delay, the stops with the longest dwell,
 * vehicles running and mean delay over the day, and the delay distribution. It also loads the figures at the top of
 * the page (PositionFigures). Read again each minute; the day turns over when the next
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
    Card,
    RankedItem,
    RankedList,
    Collapsible,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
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
  private readonly choices = injectMapChoices();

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
  protected readonly chosenRoutes = this.choices.routes;
  private readonly chosenAgencies = this.choices.agencies;
  /** What the figures cover: "today from 03:20 · all lines · BKM". */
  protected readonly coverage = this.choices.coverage;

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

  /** A route's delay as a share of the longest one; none for buses running early. */
  protected delayShare(r: RouteActivity): number {
    const longest = this.rankings()?.most[0].meanDelaySeconds ?? 0;
    return longest > 0 ? Math.max(0, r.meanDelaySeconds! / longest) : 0;
  }

  /** "All lines", "Line 10" or "Lines 2, 10". */
  protected routesLabel(): string {
    return this.choices.linesText('history.allLines', 'history.lineX', 'history.linesX');
  }

  /** The dwell card's heading: every line's stops, one line's, or several lines'. */
  protected readonly dwellTitle = computed(() =>
    this.choices.linesText('history.dwellAll', 'history.dwellRoute', 'history.dwellRoutes'),
  );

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
}
