import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { t } from '../../core/i18n/t';

/** The shape of what is loading; it sets the space kept for it, so the page doesn't jump when the data arrives. */
export type LoadingKind = 'tiles' | 'chart' | 'map' | 'table' | 'lines' | 'chips' | 'card';

/** Space kept per kind, besides an explicit `height`. Tables and lines grow with `count` rows. */
const ROW_REM = { table: 2.3, lines: 1.5 } as const;

/**
 * Shown while a part of a page loads for the first time: still grey shapes of the coming content, in the space it will
 * take. They don't move: the bar under the header (layout/shell/activity-bar.ts) is the one moving sign of loading.
 * Like it, they appear after 300 ms, so quick answers don't flash. Announced once to screen readers as "Loading" (or
 * `label`). Never a loading text on the page.
 */
@Component({
  selector: 'app-loading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'status',
    'aria-busy': 'true',
    '[attr.aria-label]': "label() || t('nav.loading')",
    '[style.min-height]': 'minHeight()',
    '[style.--tile-min]': 'tileMin()',
  },
  template: `
    <div class="shape" [class]="'of-' + kind()" aria-hidden="true">
      @switch (kind()) {
        @case ('tiles') {
          @for (i of items(); track i) {
            <div class="card">
              <span class="line short"></span>
              <span class="line figure"></span>
            </div>
          }
        }
        @case ('map') {
          <span class="fill"></span>
        }
        @case ('lines') {
          @for (i of items(); track i) {
            <span class="line"></span>
          }
        }
        @case ('chips') {
          <div class="card">
            @for (i of items(); track i) {
              <span class="chip"></span>
            }
          </div>
        }
        @case ('table') {
          <div class="card">
            <span class="line short"></span>
            @for (i of items(); track i) {
              <span class="line"></span>
            }
          </div>
        }
        @default {
          <div class="card">
            <span class="line short"></span>
            <span class="fill"></span>
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      margin-bottom: 1rem;
    }
    .shape {
      display: grid;
      gap: 1rem;
      min-width: 0;
      opacity: 0;
      animation: appear 0s linear 300ms forwards;
    }
    @keyframes appear {
      to {
        opacity: 1;
      }
    }
    .of-tiles {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--tile-min)), 1fr));
      grid-auto-rows: 1fr;
    }
    .of-lines {
      align-content: space-around;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1.25rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
    }
    .of-table .card {
      justify-content: space-between;
    }
    .of-chips .card {
      flex-flow: row wrap;
      gap: 0.5rem;
    }
    /* Inside a card already: only the shapes. */
    :host-context(mat-card) .card {
      padding: 0;
      background: none;
      border: 0;
      box-shadow: none;
    }
    .line,
    .fill,
    .chip {
      border-radius: var(--radius-sm);
      background: var(--placeholder);
    }
    .line {
      height: 0.75rem;
    }
    .short {
      width: 40%;
      max-width: 12rem;
    }
    .figure {
      width: 60%;
      height: 1.75rem;
    }
    .fill {
      flex: 1;
      border-radius: var(--radius);
    }
    .chip {
      width: 2.5rem;
      height: 1.75rem;
    }
    @media (max-width: 600px) {
      :host {
        --tile-min: 9rem !important;
      }
    }
  `,
})
export class Loading {
  protected readonly t = t;
  readonly kind = input<LoadingKind>('lines');
  /** How many rows (tables, lines) or items the coming content has. */
  readonly count = input(4);
  /** The narrowest a tile gets, as `min` of app-tile-grid. */
  readonly tileMin = input('12rem');
  /** Height of a chart, map or card body, or of a table (else by its rows), e.g. '360px'. */
  readonly height = input('');
  /** What is loading, for screen readers. */
  readonly label = input('');

  protected readonly items = computed(() => Array.from({ length: this.count() }, (_, i) => i));
  protected readonly minHeight = computed(() => {
    const kind = this.kind();
    const height = this.height();
    switch (kind) {
      case 'table':
        return height || `${(this.count() + 2) * ROW_REM.table}rem`;
      case 'lines':
        return `${this.count() * ROW_REM.lines}rem`;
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
