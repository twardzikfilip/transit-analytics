import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatOption, MatSelect } from '@angular/material/select';
import { ActivatedRoute } from '@angular/router';
import * as L from 'leaflet';
import { t, tn } from '../../core/i18n/t';
import { DelayProfile, DelayProfileVariant } from '../../core/models/models';
import { dayPartLabel } from '../../shared/format/day-part';
import { escapeHtml } from '../../shared/format/html';
import { decimal, km } from '../../shared/format/number';
import { LocalDatePipe } from '../../shared/i18n/locale-pipes';
import { leafletHost } from '../../shared/map/leaflet-host';
import { DELAY_FLOW, INK, NEUTRAL_GREY, WHITE, delayFlowColor } from '../../shared/palette';
import { EmptyState, Legend, LegendItem, RankedItem, RankedList } from '../../shared/ui';
import { injectSetQuery } from '../../shared/url-query';
import {
  FULL_SECONDS,
  ProfilePart,
  ProfileStep,
  profileParts,
  worstParts,
} from './delay-profile-parts';
import { variantKindLabel } from './format';

/** How many of the worst parts are listed. */
const WORST = 5;

/** A mean change in delay with its sign: "+12.7 s", "−3.0 s", "0.0 s". */
export function signedSeconds(seconds: number): string {
  const text = decimal(Math.abs(seconds));
  const sign = text === decimal(0) ? '' : seconds > 0 ? '+' : '−';
  return `${sign}${text} s`;
}

/** What a variant is called in the URL. */
export function variantKey(v: DelayProfileVariant): string {
  return `${v.direction}-${v.shapeId}`;
}

/**
 * Where along the route its buses gain or lose delay: the route on a grey map, each part coloured from green (delay
 * shrinks) through grey (as scheduled) to red (delay grows), and the parts that lose the most. One variant at a time,
 * as both directions share streets; the choices are in the URL (`variant`, `part`, `per`).
 */
@Component({
  selector: 'app-delay-profile',
  imports: [
    EmptyState,
    Legend,
    LegendItem,
    LocalDatePipe,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatFormField,
    MatLabel,
    MatOption,
    MatSelect,
    RankedItem,
    RankedList,
  ],
  templateUrl: './delay-profile.html',
  styleUrl: './delay-profile.scss',
})
export class DelayProfileSection {
  protected readonly t = t;
  protected readonly tn = tn;
  protected readonly km = km;
  protected readonly signed = signedSeconds;
  protected readonly variantKey = variantKey;
  protected readonly variantKindLabel = variantKindLabel;
  protected readonly dayPartLabel = dayPartLabel;
  protected readonly gradient = `linear-gradient(to right, ${DELAY_FLOW.recovers}, ${DELAY_FLOW.steady}, ${DELAY_FLOW.loses})`;
  protected readonly fewColor = NEUTRAL_GREY;

  readonly profile = input.required<DelayProfile>();

  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly setQuery = injectSetQuery();

  /** The base routes first, then the variants most driven. */
  protected readonly variants = computed(() =>
    [...this.profile().variants].sort(
      (a, b) =>
        Number(b.kind === 'main') - Number(a.kind === 'main') ||
        (a.kind === 'main' ? a.direction - b.direction : most(b) - most(a)),
    ),
  );
  protected readonly variant = computed(
    () =>
      this.variants().find((v) => variantKey(v) === this.query().get('variant')) ??
      this.variants()[0] ??
      null,
  );
  /** The part of the day: its index in the profile's bands, 0 the whole day. */
  protected readonly band = computed(() =>
    Math.max(
      0,
      this.profile().bands.findIndex((b) => b.key === this.query().get('part')),
    ),
  );
  protected readonly step = computed((): ProfileStep =>
    this.query().get('per') === 'leg' ? 'leg' : 'segment',
  );
  protected readonly full = computed(() => FULL_SECONDS[this.step()]);
  /** The scale's ends, "−10 s" and "+10 s". */
  protected readonly ends = computed(() => [`−${this.full()} s`, `+${this.full()} s`]);

  protected readonly parts = computed(() => {
    const v = this.variant();
    return v ? profileParts(v, this.band(), this.step()) : [];
  });
  protected readonly worst = computed(() => worstParts(this.parts(), WORST));

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');
  private readonly host = leafletHost(() => this.mapEl().nativeElement, {
    canvas: true,
    grey: true,
  });
  /** The variant the map was last fitted to: another part of the day or step keeps the view. */
  private fitted: string | null = null;

  constructor() {
    effect(() => {
      this.parts();
      if (this.host.ready()) untracked(() => this.draw());
    });
  }

  protected where(p: ProfilePart): string {
    if (p.to === null) return t('routes.profile.atStop', { stop: p.from });
    const way = `${p.from} → ${p.to}`;
    // Several segments lie between two stops: how far along tells them apart.
    return p.past === null
      ? way
      : t('routes.profile.pastStop', { way, m: p.past * this.profile().segmentMeters });
  }

  /** Moves the map to a part. */
  protected show(p: ProfilePart): void {
    this.host.map.fitBounds(L.latLngBounds(p.points), { padding: [48, 48], maxZoom: 17 });
    this.mapEl().nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }

  private draw(): void {
    const layer = this.host.layer;
    layer.clearLayers();
    const v = this.variant();
    this.host.map.invalidateSize();
    if (!v) return;
    const parts = this.parts();
    const route = parts.flatMap((p) => p.points);
    // White under the colours, so the route stands out from the streets.
    L.polyline(route, { color: WHITE, weight: 10, opacity: 0.9, interactive: false }).addTo(layer);
    // The stops lie under the route and show at its sides: on top they would hide the colours, strongest just there.
    for (const s of v.stops) {
      L.circleMarker([s.lat, s.lon], {
        radius: 6,
        color: INK,
        weight: 1.5,
        fillColor: WHITE,
        fillOpacity: 1,
      })
        .bindTooltip(escapeHtml(s.name))
        .addTo(layer);
    }
    // Zoomed out, the parts are shorter than the line is wide and overlap: small changes first, the strongest on top.
    const few = (p: ProfilePart) => p.few || p.seconds === null;
    const strength = (p: ProfilePart) => (few(p) ? -1 : Math.abs(p.seconds!));
    for (const p of [...parts].sort((a, b) => strength(a) - strength(b))) {
      L.polyline(p.points, {
        color: few(p) ? NEUTRAL_GREY : delayFlowColor(p.seconds!, this.full()),
        weight: few(p) ? 2 : 6,
        dashArray: few(p) ? '3 5' : undefined,
      })
        .bindTooltip(this.tip(p, few(p)), { sticky: true })
        .addTo(layer);
    }
    const key = variantKey(v);
    if (this.fitted !== key && route.length) {
      this.fitted = key;
      this.host.map.fitBounds(L.latLngBounds(route), { padding: [24, 24] });
    }
  }

  private tip(p: ProfilePart, few: boolean): string {
    const what = few
      ? t('routes.profile.fewRuns')
      : t('routes.profile.perBus', { change: signedSeconds(p.seconds!) });
    return (
      `<strong>${escapeHtml(this.where(p))}</strong><br>` +
      `${escapeHtml(what)}<br>${escapeHtml(tn('delayGen.runs', p.runs))}`
    );
  }
}

/** How many runs a variant has where it was driven the most. */
function most(v: DelayProfileVariant): number {
  return Math.max(0, ...v.runs[0]);
}
