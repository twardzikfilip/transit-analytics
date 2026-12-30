import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { t } from '../../core/i18n/t';

/** The shape of what is loading; it sets the space kept for it, so the page doesn't jump when the data arrives. */
export type LoadingKind = 'tiles' | 'chart' | 'map' | 'table' | 'lines' | 'chips' | 'card';

/** Space kept per kind, besides an explicit `height`. Tables and lines grow with `count` rows. */
const ROW_REM = { table: 2.3, lines: 1.5 } as const;
const BOX: Record<LoadingKind, boolean> = {
  tiles: true,
  chart: true,
  map: false,
  table: true,
  lines: false,
  chips: true,
  card: true,
};

/**
 * Shown while a part of a page loads for the first time: Material's progress bar at the top of a box the size of the
 * coming content (a card for tiles, charts, tables and cards; bare for maps and text). Announced once to screen
 * readers as "Loading" (or `label`). Never a loading text on the page.
 */
@Component({
  selector: 'app-loading',
  imports: [MatProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'status',
    'aria-busy': 'true',
    '[attr.aria-label]': "label() || t('nav.loading')",
    '[class.box]': 'box()',
    '[style.min-height]': 'minHeight()',
  },
  template: `<mat-progress-bar mode="indeterminate" aria-hidden="true" />`,
  styles: `
    :host {
      display: block;
      position: relative;
      overflow: hidden;
      margin-bottom: 1rem;
      border-radius: var(--radius);
    }
    :host(.box) {
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    mat-progress-bar {
      position: absolute;
      inset: 0 0 auto;
    }
  `,
})
export class Loading {
  protected readonly t = t;
  readonly kind = input<LoadingKind>('lines');
  /** How many rows (tables, lines) or items the coming content has. */
  readonly count = input(4);
  /** Height of a chart, map or card body, e.g. '360px'. */
  readonly height = input('');
  /** What is loading, for screen readers. */
  readonly label = input('');

  protected readonly box = computed(() => BOX[this.kind()]);
  protected readonly minHeight = computed(() => {
    const kind = this.kind();
    const height = this.height();
    switch (kind) {
      case 'table':
      case 'lines':
        return `${(this.count() + (kind === 'table' ? 2 : 0)) * ROW_REM[kind]}rem`;
      case 'tiles':
        return '6.5rem';
      case 'chips':
        return '3.5rem';
      case 'map':
        return height || 'var(--map-lg)';
      default:
        return `calc(${height || '220px'} + 4rem)`;
    }
  });
}
