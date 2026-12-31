import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { operatorLogo } from '../../shared/format/operator-logo';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import * as L from 'leaflet';
import { injectBackLink } from '../../core/title/page-back';
import { RouteDetail, RouteVariant, RouteSubtype } from '../../core/models/models';
import { escapeHtml } from '../../shared/format/html';
import { RouteStatsActions } from '../../store/route-stats/route-stats.actions';
import { routeStatsFeature } from '../../store/route-stats/route-stats.reducer';
import { RouteDetailActions } from '../../store/route-detail/route-detail.actions';
import { routeDetailFeature } from '../../store/route-detail/route-detail.reducer';
import { BrigadeTimeline } from './brigade-timeline';
import { EndStops } from './end-stops';
import { RouteVehiclesSection } from './route-vehicles';
import { RouteRegularity } from './variant-tiles';
import { clock, duration } from '../../shared/format/time';
import { cssColor, INK, WHITE } from '../../shared/palette';
import {
  SUBTYPES,
  capacityDescription,
  capacityLabel,
  geometryDescription,
  geometryLabel,
  subtypeLabel,
  variantKindLabel,
} from './format';
import { TravelCharts } from './travel-charts';
import { VariantTiles } from './variant-tiles';
import { VariantTable } from './variant-table';
import { DepotRuns } from './depot-runs';
import { DelayProfileSection } from './delay-profile';
import { leafletHost } from '../../shared/map/leaflet-host';
import { injectBusLanes } from '../../shared/map/bus-lanes';
import { injectCityBoundaries } from '../../shared/map/city-boundaries';
import { BUS_LANE_STYLE, ROUTE_KIND_COLORS, SERIES_COLORS } from '../../shared/palette';
import { MatTableModule } from '@angular/material/table';
import { Card, Collapsible, EntityHeader, Legend, LegendItem, Loading, Tag } from '../../shared/ui';
import { LocalDatePipe, LocalNumberPipe } from '../../shared/i18n/locale-pipes';
import { t, tn } from '../../core/i18n/t';
import { decimal, int } from '../../shared/format/number';

/** A recorded variant driven less than this share of the runs is drawn thin and dashed. */
export const RARE_SHARE = 0.05;

/**
 * One route (/routes/route/103): the route (city, suburban, night or regional) on the map with its variants, its
 * timetable figures (lengths, travel times, speeds, zone 2, brigades) and how it actually runs, measured from
 * recorded vehicle positions; with links to its trips and its timetable on the operator's website. Regional routes of
 * other operators aren't in the timetable: only what was recorded is shown for them.
 */

@Component({
  selector: 'app-routes',
  imports: [
    Loading,
    RouterLink,
    LocalDatePipe,
    LocalNumberPipe,
    VariantTiles,
    VariantTable,
    DepotRuns,
    DelayProfileSection,
    TravelCharts,
    BrigadeTimeline,
    EndStops,
    RouteVehiclesSection,
    Card,
    Collapsible,
    Legend,
    LegendItem,
    EntityHeader,
    Tag,
    MatTableModule,
  ],
  templateUrl: './routes.html',
  styleUrl: './routes.scss',
})
export class RoutesPage {
  protected readonly recordedColumns = ['towards', 'fromTo', 'driven', 'length', 'lastDriven'];
  protected readonly t = t;
  protected readonly operatorLogo = operatorLogo;
  protected readonly int = int;
  protected readonly decimal = decimal;
  protected readonly tn = tn;
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly path = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');

  protected readonly detail = this.store.selectSignal(routeDetailFeature.selectDetail);
  protected readonly performance = this.store.selectSignal(routeDetailFeature.selectPerformance);
  protected readonly loadingDetail = this.store.selectSignal(
    routeDetailFeature.selectLoadingDetail,
  );
  protected readonly loadingPerformance = this.store.selectSignal(
    routeDetailFeature.selectLoadingPerformance,
  );

  protected readonly delayProfile = this.store.selectSignal(routeDetailFeature.selectDelayProfile);
  protected readonly loadingDelayProfile = this.store.selectSignal(
    routeDetailFeature.selectLoadingDelayProfile,
  );

  /** Every route's weekday statistics (GET /api/routes/stats), for the chosen route's regularity tile. */
  private readonly routeStats = this.store.selectSignal(routeStatsFeature.selectReport);
  /** The chosen route's regularity in peak and off-peak hours, and when those are; null until known. */
  protected readonly regularity = computed((): RouteRegularity | null => {
    const report = this.routeStats();
    const id = this.detail()?.id;
    const stats = report && id != null ? report.routes.find((l) => l.routeId === id) : undefined;
    return stats && report
      ? {
          peakCv: stats.peakRegularityCv,
          offPeakCv: stats.offPeakRegularityCv,
          peak: report.peak,
          offPeak: report.offPeak,
        }
      : null;
  });

  /** What a route's classes mean, for the route title. */
  protected readonly classes = computed(() => {
    const d = this.detail();
    if (!d) return null;
    return {
      geometry: d.geometry
        ? { label: geometryLabel(d.geometry), description: geometryDescription(d.geometry) }
        : null,
      capacity: d.capacityClass
        ? {
            label: t('routes.capacityOf', { capacity: capacityLabel(d.capacityClass) }),
            description: capacityDescription(d.capacityClass),
          }
        : null,
    };
  });
  /** The route in the path (/routes/route/103). */
  protected readonly selected = computed(() => this.path().get('route'));

  protected readonly clock = clock;
  protected readonly duration = duration;
  protected readonly subtypeLabel = subtypeLabel;

  protected readonly mains = computed(
    () => this.detail()?.variants.filter((v) => v.kind === 'main') ?? [],
  );
  /** "Piastowska ⇄ Choroszcz/Cmentarz": the two termini of the base route. */
  protected readonly termini = computed(() => {
    const m = this.mains()[0];
    return m ? `${m.firstStop} ⇄ ${m.lastStop}` : '';
  });

  /** A route without a timetable: its recorded variants, each with its colour and whether it was driven rarely. */
  protected readonly recorded = computed(() => {
    const r = this.detail()?.recorded;
    if (!r?.variants.length) return null;
    return {
      ...r,
      variants: r.variants.map((v, i) => ({
        ...v,
        color: SERIES_COLORS[i % SERIES_COLORS.length],
        rare: v.runs < RARE_SHARE * r.runs,
      })),
    };
  });
  /** The recorded variant chosen in the list: the map highlights it. */
  protected readonly chosenVariant = signal<number | null>(null);
  /** Whether the map has something to show: a timetable route, or recorded variants. */
  protected readonly hasMap = computed(() => {
    const d = this.detail();
    return !d || d.id !== null || this.recorded() !== null;
  });

  private readonly host = leafletHost(() => this.mapEl().nativeElement, {
    canvas: true,
    setUp: (map) => {
      this.drawBoundaries(map);
      this.drawBusLanes(map);
    },
  });
  /** The route on the map, so a recorded variant chosen stays chosen while the same route is shown. */
  private drawnLine: string | null = null;
  /** City limits, and the centre routes are classified by (geometry). */
  private readonly drawBoundaries = injectCityBoundaries('routeCentre');
  private readonly drawBusLanes = injectBusLanes();
  protected readonly busLaneStyle = BUS_LANE_STYLE;

  constructor() {
    injectBackLink('nav.backToRoutes', () => void this.router.navigate(['/routes']));
    this.store.dispatch(RouteStatsActions.load());

    // Load the selected route once per change.
    let loaded: string | null = null;
    effect(() => {
      const route = this.selected();
      if (route && route !== loaded) {
        loaded = route;
        this.store.dispatch(RouteDetailActions.select({ route }));
      }
    });

    effect(() => {
      const detail = this.detail();
      if (this.host.ready() && detail) {
        if (detail.id === null) {
          // Drawn again when the route's data changes, not when a variant is chosen (that redraws on its own).
          untracked(() => {
            if (detail.route !== this.drawnLine) this.chosenVariant.set(null);
            this.drawnLine = detail.route;
            this.drawRecorded();
          });
        } else {
          this.drawnLine = detail.route;
          this.drawRoute(detail);
        }
      }
    });
  }

  /** CSS custom property name of a subtype's colour, e.g. "--line-suburban". */
  protected colorVar(subtype: RouteSubtype): string {
    return SUBTYPES.find((s) => s.subtype === subtype)?.color ?? '--line-urban';
  }

  /**
   * Base routes thick, other variants thin and dashed in the same colour, depot runs dotted in yellow; stops as small
   * circles, zone 2 filled; every depot's area, and dashed yellow routes along the streets between the operator's
   * depot and where the route's brigades start and end their day.
   */
  private drawRoute(detail: RouteDetail): void {
    const layers = this.host.layer;
    layers.clearLayers();
    const color = cssColor(this.colorVar(detail.subtype), ROUTE_KIND_COLORS.urban.fallback);
    const depotColor = cssColor('--depot', '#eda100');
    const ordered = [...detail.variants].sort(
      (a, b) => (a.kind === 'main' ? 1 : 0) - (b.kind === 'main' ? 1 : 0),
    );
    const bounds = L.latLngBounds([]);
    for (const v of ordered) {
      if (!v.points.length) continue;
      const main = v.kind === 'main';
      const depot = v.kind === 'depot';
      L.polyline(v.points, {
        color: depot ? depotColor : color,
        weight: main ? 5 : depot ? 3 : 2,
        opacity: main ? 0.85 : 1,
        dashArray: main ? undefined : depot ? '2 6' : '6 5',
      })
        .bindTooltip(escapeHtml(variantLabel(v)), { sticky: true })
        .addTo(layers);
      v.points.forEach((p) => bounds.extend(p));
    }
    const seen = new Set<string>();
    for (const v of ordered) {
      for (const s of v.stops) {
        if (s.lat === null || s.lon === null) continue;
        const key = `${s.lat},${s.lon}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const zone2 = s.zone === '2';
        L.circleMarker([s.lat, s.lon], {
          radius: 4,
          color,
          weight: 2,
          fillColor: zone2 ? color : WHITE,
          fillOpacity: 1,
        })
          .bindTooltip(escapeHtml(zone2 ? t('routes.tip.zone2', { stop: s.name }) : s.name))
          .addTo(layers);
        bounds.extend([s.lat, s.lon]);
      }
    }
    // Every depot's area, the one this route's operator runs from named.
    const own = detail.operator?.code;
    for (const d of detail.depots) {
      for (const ring of d.outlines) {
        const area = L.polygon(ring, {
          color: INK,
          weight: d.code === own ? 2.5 : 1.5,
          fillColor: depotColor,
          fillOpacity: d.code === own ? 0.6 : 0.35,
        })
          .bindTooltip(escapeHtml(`${d.name}${d.address ? ', ' + d.address : ''}`), {
            permanent: d.code === own && ring === d.outlines[0],
            direction: 'right',
            className: 'depot-label',
          })
          .addTo(layers);
        if (d.code === own) ring.forEach((p) => bounds.extend(p));
        if (d.code !== own) area.bringToBack();
      }
    }
    // The way between the depot and where brigades start or end their day: along the streets, dashed.
    for (const l of detail.depotLinks) {
      const out = l.kind === 'pull_out';
      const depot = detail.depots.find((d) => d.code === l.depot)?.name ?? l.depot;
      L.polyline(l.path, { color: depotColor, weight: 3, dashArray: '8 6', opacity: 0.95 })
        .bindTooltip(
          escapeHtml(
            t(out ? 'routes.tip.pullOut' : 'routes.tip.pullIn', {
              brigades: tn('routes.tip.brigades', l.brigades),
              depot,
              stop: l.stop,
            }) + (l.routed ? '' : ' ' + t('routes.tip.straight')),
          ),
          { sticky: true },
        )
        .addTo(layers);
      L.circleMarker([l.lat, l.lon], {
        radius: 6,
        color: depotColor,
        weight: 3,
        fillColor: WHITE,
        fillOpacity: 1,
      })
        .bindTooltip(escapeHtml(t(out ? 'routes.tip.enter' : 'routes.tip.leave', { stop: l.stop })))
        .addTo(layers);
      l.path.forEach((p) => bounds.extend(p));
    }
    // The map may just have been shown again (it is hidden for routes without a timetable).
    this.host.map.invalidateSize();
    if (bounds.isValid()) this.host.map.fitBounds(bounds, { padding: [24, 24] });
  }
  /** Chooses a recorded variant in the list (again: none); the map highlights it and moves to it. */
  protected chooseVariant(id: number): void {
    this.chosenVariant.set(this.chosenVariant() === id ? null : id);
    this.drawRecorded(true);
  }

  /**
   * A route without a timetable: where its buses went, from their recorded positions. Each variant in its colour,
   * the most driven on top, rare ones thin and dashed; a hollow circle where runs start and a filled one where they
   * end. A chosen variant is drawn thick, the others faded.
   */
  private drawRecorded(move = false): void {
    const layers = this.host.layer;
    layers.clearLayers();
    const r = this.recorded();
    if (!r) return;
    const chosen = this.chosenVariant();
    const bounds = L.latLngBounds([]);
    const chosenBounds = L.latLngBounds([]);
    // The least driven first, so the main ones lie on top; the chosen one last of all.
    const ordered = [...r.variants]
      .reverse()
      .sort((a, b) => Number(a.id === chosen) - Number(b.id === chosen));
    for (const v of ordered) {
      if (!v.path.length) continue;
      const faded = chosen !== null && v.id !== chosen;
      const tip =
        `<strong>${escapeHtml(v.headsign)}</strong><br>` +
        `${escapeHtml(v.from ?? '?')} → ${escapeHtml(v.to ?? '?')}<br>` +
        escapeHtml(tn('routes.tip.driven', v.runs, { km: decimal(v.km) }));
      L.polyline(v.path, {
        color: v.color,
        weight: v.id === chosen ? 7 : v.rare ? 2 : 4,
        opacity: faded ? 0.25 : 0.9,
        dashArray: v.rare && v.id !== chosen ? '6 5' : undefined,
      })
        .bindTooltip(tip, { sticky: true })
        .on('click', () => this.chooseVariant(v.id))
        .addTo(layers);
      const end = (at: [number, number], filled: boolean) =>
        L.circleMarker(at, {
          radius: 5,
          color: v.color,
          weight: 2,
          opacity: faded ? 0.25 : 1,
          fillColor: filled ? v.color : WHITE,
          fillOpacity: faded ? 0.25 : 1,
        })
          .bindTooltip(
            escapeHtml(
              t(filled ? 'routes.tip.runsEnd' : 'routes.tip.runsStart', { headsign: v.headsign }),
            ),
          )
          .addTo(layers);
      end(v.path[0], false);
      end(v.path[v.path.length - 1], true);
      v.path.forEach((p) => bounds.extend(p));
      if (v.id === chosen) v.path.forEach((p) => chosenBounds.extend(p));
    }
    this.host.map.invalidateSize();
    const frame = chosenBounds.isValid() ? chosenBounds : bounds;
    if ((move || !chosenBounds.isValid()) && frame.isValid()) {
      this.host.map.fitBounds(frame, { padding: [24, 24] });
    }
  }
}

function variantLabel(v: RouteVariant): string {
  const kind =
    v.kind === 'main' || v.kind === 'depot'
      ? variantKindLabel(v.kind)
      : t('routes.tip.variantOf', { kind: variantKindLabel(v.kind) });
  return t('routes.tip.variant', {
    kind,
    headsign: v.headsign,
    km: decimal(v.km),
    trips: v.tripsPerDay,
  });
}
