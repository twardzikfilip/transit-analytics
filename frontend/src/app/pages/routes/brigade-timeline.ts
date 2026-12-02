import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { serviceDayOf } from '../../shared/brigade/brigade-schedules';
import { hostWidth } from '../../shared/host-width';
import { Brigade, RouteVariant } from '../../core/models/models';
import { clock, duration, hourTickStep } from '../../shared/format/time';
import { hourRange } from './format';
import { t as tr } from '../../core/i18n/t';
import { Legend, LegendItem } from '../../shared/ui';

const ROW = 26;
const BAR = 12;
const TOP = 22;
const LABEL = 72;
const RIGHT = 12;
let nextId = 0;

/** The two directions: BKM's light blue and green (styles.scss). */
export const DIRECTION_COLORS = ['var(--lightblue-bkm)', 'var(--green-bkm)'];

/**
 * Trips on one of a brigade's trips today: today's service day (03:00 to 03:00) as the window, the brigade as the
 * search, and the trip open (`?trip=<id>@<day>`, as the trip list keys it).
 */
export function tripsToday(
  brigade: string,
  trip: string | null,
  now = new Date(),
): Record<string, string> {
  const day = serviceDayOf(now);
  const next = new Date(`${day}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const params: Record<string, string> = {
    from: `${day}T03:00`,
    to: `${next.toISOString().slice(0, 10)}T03:00`,
    q: brigade,
  };
  if (trip) params['trip'] = `${trip}@${day}`;
  return params;
}

interface Hover {
  x: number;
  y: number;
  title: string;
  detail: string;
  left: boolean;
}

/**
 * The day's brigades as a timeline: one row per bus, a bar per run (coloured by direction, yellow for a depot run,
 * hatched for a variant other than the base route), breaks of 30 minutes or more as a dashed, labelled gap, and the times the bus leaves
 * and returns to the depot at the row's ends. A brigade's name opens its page for today, and a run Trips on that trip
 * today.
 */
@Component({
  selector: 'app-brigade-timeline',
  imports: [Legend, LegendItem],
  templateUrl: './brigade-timeline.html',
  styleUrl: '../../shared/timeline/timeline.scss',
})
export class BrigadeTimeline {
  protected readonly tr = tr;
  readonly brigades = input.required<Brigade[]>();
  /** Base routes of the directions, for the legend. */
  readonly mains = input<RouteVariant[]>([]);

  protected readonly width = hostWidth(800, 320);
  protected readonly hatchId = `hatch-${nextId++}`;
  protected readonly colors = DIRECTION_COLORS;
  protected readonly hover = signal<Hover | null>(null);
  protected readonly clock = clock;
  private readonly router = inject(Router);

  private readonly range = computed(() =>
    hourRange(this.brigades().flatMap((b) => [b.start, b.end])),
  );
  protected readonly height = computed(() => TOP + this.brigades().length * ROW + 4);
  protected readonly label = LABEL;
  protected readonly top = TOP;

  protected x(seconds: number): number {
    const { from, to } = this.range();
    return LABEL + ((seconds / 3600 - from) / (to - from)) * (this.width() - LABEL - RIGHT);
  }

  protected readonly ticks = computed(() => {
    const { from, to } = this.range();
    const step = hourTickStep(to - from, Math.max(2, Math.floor((this.width() - LABEL) / 56)));
    const ticks: { x: number; text: string }[] = [];
    for (let h = Math.ceil(from / step) * step; h <= to; h += step)
      ticks.push({ x: this.x(h * 3600), text: clock(h * 3600) });
    return ticks;
  });

  protected readonly rows = computed(() =>
    this.brigades().map((b, i) => {
      const mid = TOP + i * ROW + ROW / 2;
      return {
        b,
        mid,
        barY: mid - BAR / 2,
        startX: this.x(b.start),
        endX: this.x(b.end),
        hours: duration((b.end - b.start) / 60),
        runs: b.runs.map((r) => ({
          r,
          x: this.x(r.from),
          w: Math.max(1, this.x(r.to) - this.x(r.from) - 1),
          color: r.depot ? 'var(--depot)' : DIRECTION_COLORS[r.direction % 2],
        })),
        breaks: b.breaks.map((k) => ({
          k,
          x1: this.x(k.from),
          x2: this.x(k.to),
          text: duration((k.to - k.from) / 60),
        })),
      };
    }),
  );

  /** The brigade's page, for today. */
  protected openBrigade(b: Brigade): void {
    void this.router.navigate(['/brigades', b.name]);
  }

  /** Trips, on this run's trip today. */
  protected openRun(b: Brigade, r: Brigade['runs'][number]): void {
    void this.router.navigate(['/trips'], { queryParams: tripsToday(b.name, r.trip) });
  }

  protected showRun(b: Brigade, r: Brigade['runs'][number], x: number, y: number): void {
    const kind = r.depot
      ? r.depot === 'pull_out'
        ? tr('depot.tl.pullOut')
        : tr('depot.tl.pullIn')
      : r.kind === 'main'
        ? ''
        : tr('depot.tl.variant', { kind: tr(`depot.kind.${r.kind}`) });
    this.hover.set({
      x,
      y,
      title: `${b.name}: ${clock(r.from)}–${clock(r.to)} (${duration((r.to - r.from) / 60)})`,
      detail: tr('depot.tl.towards', { to: r.headsign ?? '—' }) + kind,
      left: x > this.width() * 0.6,
    });
  }

  protected showBreak(b: Brigade, k: Brigade['breaks'][number], x: number, y: number): void {
    this.hover.set({
      x,
      y,
      title: tr('depot.tl.breakTitle', { brigade: b.name, time: duration((k.to - k.from) / 60) }),
      detail: tr('depot.tl.breakDetail', { from: clock(k.from), to: clock(k.to) }),
      left: x > this.width() * 0.6,
    });
  }

  protected showBrigade(b: Brigade, x: number, y: number): void {
    this.hover.set({
      x,
      y,
      title: tr('depot.tl.brigadeTitle', {
        brigade: b.name,
        runs: b.runs.length,
        time: duration((b.end - b.start) / 60),
      }),
      detail: tr('depot.tl.brigadeDetail', { start: clock(b.start), end: clock(b.end) }),
      left: x > this.width() * 0.6,
    });
  }
}
