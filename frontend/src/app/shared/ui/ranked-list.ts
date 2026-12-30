import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
} from '@angular/core';

/**
 * A ranking (a top 10): `app-ranked-item`s numbered in their order; `split` sets it in two columns where there is room.
 */
@Component({
  selector: 'app-ranked-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'list', '[class.split]': 'split()' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: block;
      counter-reset: rank;
    }
    @media (min-width: 1100px) {
      :host(.split) {
        columns: 2;
        column-gap: 2rem;
      }
    }
  `,
})
export class RankedList {
  readonly split = input(false, { transform: booleanAttribute });
}

/**
 * One row of a ranking: its number, what it is (projected: a badge, a name), its value at the right and, with
 * `share` (0 to 1, of the longest bar), a thin bar under them that shows the value's size. The bar only repeats the
 * value, so screen readers skip it.
 */
@Component({
  selector: 'app-ranked-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'listitem' },
  template: `
    <span class="what"><ng-content /></span>
    <strong class="value">{{ value() }}</strong>
    @if (width() !== null) {
      <span class="bar" aria-hidden="true"><span [style.width.%]="width()"></span></span>
    }
  `,
  styles: `
    :host {
      counter-increment: rank;
      display: grid;
      grid-template-columns: 1.5rem minmax(0, 1fr) auto;
      align-items: center;
      gap: 0.25rem 0.5rem;
      padding: 0.35rem 0;
      break-inside: avoid;
    }
    :host(:not(:last-child)) {
      border-bottom: 1px solid var(--border);
    }
    :host::before {
      content: counter(rank);
      color: var(--muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
    }
    .what {
      min-width: 0;
    }
    .value {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .bar {
      grid-column: 2 / -1;
      height: 4px;
      border-radius: 999px;
      background: var(--hover);
      overflow: hidden;
    }
    .bar span {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: var(--brand);
    }
  `,
})
export class RankedItem {
  readonly value = input.required<string | number>();
  readonly share = input<number | null>(null);
  protected readonly width = computed(() => {
    const share = this.share();
    return share === null ? null : Math.min(1, Math.max(0, share)) * 100;
  });
}
