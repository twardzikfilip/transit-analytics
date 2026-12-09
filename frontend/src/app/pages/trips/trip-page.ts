import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { TripRunApi } from '../../core/api/api.services';
import { TripRunDetail } from '../../core/models/models';
import { t } from '../../core/i18n/t';
import { injectBackLink } from '../../core/title/page-back';
import { localTime } from '../../shared/format/time';
import { LocalDatePipe } from '../../shared/i18n/locale-pipes';
import { RouteBadge } from '../../shared/route-kind/route-kinds';
import { Card, Loading, Tag } from '../../shared/ui';
import { injectSetQuery } from '../../shared/url-query';
import { busesText, kindLabel, PROBLEMS } from '../brigades/brigade-format';
import { TripDetail } from './trip-detail';
import { TripFacts } from './trip-facts';
import { TripMap } from './trip-map';
import { tripKey } from './trip-list';

/**
 * One trip on its own page (/trips/2026-12-08/103-05/{trip id}): what it is and how it ran, its delay and speed over
 * the whole trip, its map and what happened on the way. The map is shown unless ?map=0. A link to it can be shared.
 */
@Component({
  selector: 'app-trip-page',
  imports: [Card, Loading, Tag, RouteBadge, LocalDatePipe, TripDetail, TripMap, TripFacts],
  template: `
    @if (detail(); as d) {
      @let r = d.run;
      <app-card class="trip">
        <div class="header">
          <span class="route-badge" [appRouteBadge]="r.trip.route">{{ r.trip.route }}</span>
          <div>
            <h3>→ {{ r.trip.headsign ?? r.trip.to }}</h3>
            <span class="muted">
              {{ r.serviceDay | date: 'EEE d MMM' }}, {{ time(r.trip.departure) }}–{{
                time(r.trip.arrival)
              }}
              · {{ t('trips.brigadeX', { brigade: r.brigade }) }} ·
              {{ t('trips.busX', { buses: busesText(r.trip) }) }}
            </span>
          </div>
          <app-tag [tone]="problem() ? 'danger' : 'plain'">{{ kindLabel(r.trip.kind) }}</app-tag>
        </div>
        <app-trip-detail
          [run]="r"
          [detail]="d"
          [mapShown]="mapShown()"
          (toggleMap)="setQuery({ map: mapShown() ? '0' : null })"
        />
        @if (mapShown()) {
          <app-trip-map [run]="r" [detail]="d" />
        }
        <app-trip-facts [run]="r" [detail]="d" />
      </app-card>
    } @else if (detail() === undefined) {
      <app-loading kind="card" [label]="t('trips.loadingTrip')" />
    }
  `,
  styles: `
    .header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.75rem;

      h3 {
        margin: 0;
      }

      app-tag {
        margin-left: auto;
      }
    }
  `,
})
export class TripPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(TripRunApi);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly setQuery = injectSetQuery();

  protected readonly t = t;
  protected readonly time = localTime;
  protected readonly busesText = busesText;
  protected readonly kindLabel = kindLabel;

  /** The trip: undefined while it loads, null when it couldn't be had (a toast says why). */
  protected readonly detail = toSignal(
    this.route.paramMap.pipe(
      map((p) => [p.get('day') ?? '', p.get('brigade') ?? '', p.get('trip') ?? ''] as const),
      switchMap(([day, brigade, trip]) =>
        this.api.trip(day, brigade, trip).pipe(
          catchError(() => of(null)),
          startWith(undefined),
        ),
      ),
    ),
    { initialValue: undefined as TripRunDetail | null | undefined },
  );
  protected readonly mapShown = computed(() => this.query().get('map') !== '0');
  protected readonly problem = computed(() => {
    const d = this.detail();
    return !!d && PROBLEMS.includes(d.run.trip.kind);
  });

  constructor() {
    injectBackLink('nav.backToBrigadeDay', () => this.back());
  }

  /** To the brigade's day, with this trip open there. */
  private back(): void {
    const p = this.params();
    const d = this.detail();
    const day = p.get('day');
    void this.router.navigate(['/brigades', p.get('brigade')], {
      queryParams: { date: day, trip: d ? tripKey(d.run) : `${p.get('trip')}@${day}` },
    });
  }
}
