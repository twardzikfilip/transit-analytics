import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Store } from '@ngrx/store';
import { injectSetQuery } from '../../shared/url-query';
import { distinctUntilChanged, map } from 'rxjs';
import { HotspotsActions } from '../../store/hotspots/hotspots.actions';
import { hotspotsFeature } from '../../store/hotspots/hotspots.reducer';
import { TimeWindowPicker } from '../../shared/time-window/time-window-picker';
import {
  TimeWindow,
  readWindow,
  sameQuery,
  windowQuery,
} from '../../shared/time-window/time-window';
import { approachText, hourText, routesText, lostTime, nearText, waitText } from './hotspot-format';
import { HotspotMap } from './hotspot-map';
import { MatButton } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import { MatFormField } from '@angular/material/form-field';
import { MatSelect } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { Card, Collapsible, Loading, PageHeader } from '../../shared/ui';
import { Hotspot } from '../../core/models/models';
import { LocalDatePipe } from '../../shared/i18n/locale-pipes';
import { t, tn } from '../../core/i18n/t';
import { decimal } from '../../shared/format/number';

export const DEFAULT_PRESET = '1w';

/** Rows of the table shown before "Show all". */
export const FIRST_ROWS = 25;

/**
 * Stop hotspots: places where buses stand still away from stops (traffic lights, junctions, congestion), on a map
 * and in a table, the most time lost first. The time window and route are in the URL.
 */
@Component({
  selector: 'app-hotspots',
  imports: [
    Loading,
    LocalDatePipe,
    HotspotMap,
    TimeWindowPicker,
    Card,
    Collapsible,
    PageHeader,
    MatButton,
    MatFormField,
    MatSelect,
    MatOption,
    MatTableModule,
  ],
  templateUrl: './hotspots.html',
  styleUrl: './hotspots.scss',
})
export class Hotspots {
  protected readonly columns = [
    'id',
    'near',
    'lost',
    'perDay',
    'standstills',
    'buses',
    'wait',
    'heading',
    'busiest',
    'lines',
  ];
  protected readonly trackHotspot = (_: number, h: Hotspot) => h.id;
  protected readonly t = t;
  protected readonly decimal = decimal;
  protected readonly tn = tn;
  private readonly store = inject(Store);
  private readonly navigate = injectSetQuery();
  private readonly host = inject(ElementRef<HTMLElement>);

  protected readonly report = this.store.selectSignal(hotspotsFeature.selectReport);
  protected readonly loading = this.store.selectSignal(hotspotsFeature.selectLoading);

  protected readonly defaultPreset = DEFAULT_PRESET;
  /** The window and route in the URL (?range=1mo&route=21); a change loads their report. */
  private readonly query$ = inject(ActivatedRoute).queryParamMap.pipe(
    map((p): { window: TimeWindow; route: string | null } => ({
      window: readWindow(p, DEFAULT_PRESET),
      route: p.get('route') || null,
    })),
    distinctUntilChanged((a, b) => sameQuery(a, b) && a.route === b.route),
  );
  private readonly query = toSignal(this.query$, { requireSync: true });
  protected readonly route = computed(() => this.query().route);
  /** The window's routes, and the chosen one even without standstills in it, so it stays selected. */
  protected readonly routeOptions = computed(() => {
    const routes = this.report()?.routes ?? [];
    const route = this.route();
    return route && !routes.includes(route) ? [route, ...routes] : routes;
  });

  /** The hotspot chosen on the map or in the table. */
  protected readonly selected = signal<number | null>(null);
  protected readonly showAll = signal(false);
  protected readonly rows = computed(() => {
    const hotspots = this.report()?.hotspots ?? [];
    return this.showAll() ? hotspots : hotspots.slice(0, FIRST_ROWS);
  });
  protected readonly firstRows = FIRST_ROWS;
  /** Share of the standstill time that is in the hotspots. */
  protected readonly inHotspots = computed(() => {
    const r = this.report();
    return r && r.standstillHours > 0 ? Math.round((r.hotspotHours / r.standstillHours) * 100) : 0;
  });

  protected readonly lostTime = lostTime;
  protected readonly waitText = waitText;
  protected readonly nearText = nearText;
  protected readonly approachText = approachText;
  protected readonly routesText = routesText;
  protected readonly hourText = hourText;

  constructor() {
    this.query$.pipe(takeUntilDestroyed()).subscribe(({ window, route }) => {
      this.selected.set(null);
      this.showAll.set(false);
      this.store.dispatch(HotspotsActions.load({ window: windowQuery(window), route }));
    });
  }

  protected setRoute(route: string): void {
    this.navigate({ route: route || null });
  }

  /** Chosen in the table: the map moves to it. */
  protected choose(id: number): void {
    this.selected.set(this.selected() === id ? null : id);
  }

  /** Chosen on the map: the table shows its row. */
  protected chooseOnMap(id: number): void {
    const index = this.report()?.hotspots.findIndex((h) => h.id === id) ?? -1;
    if (index >= FIRST_ROWS) this.showAll.set(true);
    this.selected.set(id);
    setTimeout(() =>
      (this.host.nativeElement as HTMLElement)
        .querySelector(`tr[data-id="${id}"]`)
        ?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }),
    );
  }
}
