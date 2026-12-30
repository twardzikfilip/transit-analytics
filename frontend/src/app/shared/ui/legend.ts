import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A legend under a chart or map: items in a row that wraps. `inset` adds a card's side padding (edge-to-edge maps). */
@Component({
  selector: 'app-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'list', '[class.inset]': 'inset()' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 1rem;
      padding: 0.6rem 0 0;
      font-size: var(--text-sm);
    }
    :host(.inset) {
      padding: 0.6rem 1.25rem;
    }
  `,
})
export class Legend {
  readonly inset = input(false, { transform: booleanAttribute });
}

/**
 * One legend entry: a swatch (a filled box), a line (a boundary, solid or dashed) or nothing in `color`, then the
 * label. A glyph of its own (an SVG, a badge) is projected as `[legend-glyph]`.
 */
@Component({
  selector: 'app-legend-item',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'listitem' },
  template: `
    @switch (shape()) {
      @case ('swatch') {
        <span class="swatch" [style.background]="color()" aria-hidden="true"></span>
      }
      @case ('line') {
        <span
          class="line"
          [style.border-top-color]="color()"
          [style.border-top-style]="dashed() ? 'dashed' : 'solid'"
          aria-hidden="true"
        ></span>
      }
    }
    <ng-content select="[legend-glyph]" />
    <ng-content />
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }
    .swatch {
      display: inline-block;
      flex: none;
      width: 1rem;
      height: 0.8rem;
      border-radius: var(--radius-sm);
      box-shadow: inset 0 0 0 1px var(--badge-edge, transparent);
    }
    .line {
      display: inline-block;
      width: 1.4rem;
      height: 0;
      border-top-width: 3px;
    }
  `,
})
export class LegendItem {
  readonly color = input('');
  readonly shape = input<'swatch' | 'line' | 'none'>('swatch');
  readonly dashed = input(false, { transform: booleanAttribute });
}
