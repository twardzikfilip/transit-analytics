import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { RouteStatsActions } from '../../store/route-stats/route-stats.actions';
import { routeStatsFeature } from '../../store/route-stats/route-stats.reducer';
import { RouteDetailActions } from '../../store/route-detail/route-detail.actions';
import { routeDetailFeature } from '../../store/route-detail/route-detail.reducer';
import { routeTable } from './format';
import { RouteChooser } from './route-chooser';
import { RANKING_GROUPS, periodsText, ranked, rankings } from './rankings';
import { Card, Loading, RankedItem, RankedList, SectionHeader } from '../../shared/ui';
import { t } from '../../core/i18n/t';
import { RouteBadge } from '../../shared/route-kind/route-kinds';

/**
 * Routes: every route, a row per kind of route and a column per geometry; choosing one opens its page
 * ({@link RoutesPage}, /routes/route/103). Under them, eight tiles rank the routes (top 10), each from either
 * end: service (length, frequency), speed, and reliability (regularity, delay).
 */
@Component({
  selector: 'app-routes-overview',
  imports: [
    RouteBadge,
    Loading,
    RouteChooser,
    RouterLink,
    Card,
    RankedItem,
    RankedList,
    SectionHeader,
    MatButtonToggleGroup,
    MatButtonToggle,
  ],
  templateUrl: './routes-overview.html',
  styleUrl: './routes-overview.scss',
})
export class RoutesOverview {
  protected readonly t = t;
  private readonly store = inject(Store);
  private readonly router = inject(Router);

  protected readonly routes = this.store.selectSignal(routeDetailFeature.selectRoutes);
  protected readonly error = this.store.selectSignal(routeDetailFeature.selectError);
  protected readonly stats = this.store.selectSignal(routeStatsFeature.selectReport);
  protected readonly loadingStats = this.store.selectSignal(routeStatsFeature.selectLoading);
  protected readonly table = computed(() => routeTable(this.routes()));

  /** Which end each tile is ranked from (0: the first, e.g. Longest), by tile key. */
  private readonly sides = signal<Record<string, number>>({});

  /** The eight tiles, each with its top routes from the end chosen. */
  private readonly tiles = computed(() => {
    const report = this.stats();
    if (!report) return [];
    const chosen = this.sides();
    return rankings(periodsText(report.peak), periodsText(report.offPeak), report.delayDays).map(
      (r) => {
        const side = chosen[r.key] ?? 0;
        return { ...r, side, routes: ranked(report.routes, r, r.sides[side]) };
      },
    );
  });

  /** The headings and their number of tiles, while the figures load. */
  protected readonly placeholders = RANKING_GROUPS.map((key) => ({
    key,
    tiles: rankings('', '', 0)
      .filter((x) => x.group === key)
      .map((x) => x.key),
  }));

  /** The tiles under their headings. */
  protected readonly groups = computed(() => {
    const tiles = this.tiles();
    return tiles.length
      ? RANKING_GROUPS.map((key) => ({ key, tiles: tiles.filter((x) => x.group === key) }))
      : [];
  });

  constructor() {
    this.store.dispatch(RouteDetailActions.loadRoutes());
    this.store.dispatch(RouteStatsActions.load());
  }

  protected setSide(key: string, side: number): void {
    this.sides.update((s) => ({ ...s, [key]: side }));
  }

  protected open(route: string): void {
    void this.router.navigate(['/routes/route', route]);
  }
}
