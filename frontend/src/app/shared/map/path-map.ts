import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { createBaseMap } from './base-map';
import { WHITE } from '../palette';
import { t } from '../../core/i18n/t';
import { Legend, LegendItem } from '../ui';

/** A line on a {@link PathMap}: points [lat, lon] in order, its colour (a CSS colour) and its name in the legend. */
export interface PathLine {
  points: [number, number][];
  color: string;
  label: string;
  /** Default 3. */
  weight?: number;
  opacity?: number;
  /** A dot on every point (e.g. each recorded report). */
  dots?: boolean;
  /** A ring on the last point, e.g. where a bus was last seen; its tooltip. */
  end?: string;
}

/**
 * Lines on a small map (routes, buses' paths), zoomed to fit them all, with a legend naming each. Scrolling the page
 * doesn't zoom it.
 */
@Component({
  selector: 'app-path-map',
  imports: [Legend, LegendItem],
  template: `
    <div #map class="map" role="img" [attr.aria-label]="label() || t('charts.map')"></div>
    <app-legend class="legend">
      @for (l of lines(); track l.label) {
        <app-legend-item shape="none">
          <span
            class="key"
            [style.border-color]="l.color"
            [style.border-top-width.px]="l.weight ?? 3"
          ></span>
          {{ l.label }}
        </app-legend-item>
      }
    </app-legend>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.35rem;
      max-width: 48rem;
    }

    .map {
      height: 280px;
      border-radius: var(--radius);
      border: 1px solid var(--border);
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      margin: 0;
      padding: 0;
      font-size: var(--text-sm);
      color: var(--muted);
    }

    .key {
      display: inline-block;
      width: 1.4rem;
      height: 0;
      border-top: 3px solid;
    }
  `,
})
export class PathMap {
  protected readonly t = t;
  readonly lines = input.required<PathLine[]>();
  readonly label = input('');

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');

  constructor() {
    let map: L.Map | undefined;
    inject(DestroyRef).onDestroy(() => map?.remove());
    afterNextRender(() => {
      map = createBaseMap(this.mapEl().nativeElement);
      map.scrollWheelZoom.disable();
      let bounds: L.LatLngBounds | null = null;
      for (const line of this.lines()) {
        if (!line.points.length) continue;
        const drawn = L.polyline(line.points, {
          color: line.color,
          weight: line.weight ?? 3,
          opacity: line.opacity ?? 1,
          interactive: false,
        }).addTo(map);
        bounds = bounds ? bounds.extend(drawn.getBounds()) : drawn.getBounds();
        if (line.dots) {
          for (const p of line.points) {
            L.circleMarker(p, {
              radius: 3,
              color: line.color,
              fillColor: line.color,
              fillOpacity: 1,
              weight: 1,
              interactive: false,
            }).addTo(map);
          }
        }
        if (line.end) {
          L.circleMarker(line.points[line.points.length - 1], {
            radius: 7,
            color: line.color,
            weight: 3,
            fillColor: WHITE,
            fillOpacity: 1,
          })
            .bindTooltip(line.end)
            .addTo(map);
        }
      }
      if (bounds) map.fitBounds(bounds, { padding: [20, 20], maxZoom: 17 });
    });
  }
}
