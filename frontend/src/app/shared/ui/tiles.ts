import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { MatCard } from '@angular/material/card';

/** A row of figure tiles that wraps; `min` is the narrowest a tile may get (two side by side on a phone). */
@Component({
  selector: 'app-tile-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--tile-min]': 'min()' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--tile-min, 12rem)), 1fr));
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    @media (max-width: 600px) {
      :host {
        --tile-min: 9rem !important;
      }
    }
  `,
})
export class TileGrid {
  readonly min = input('12rem');
}

/**
 * A figure in a Material card: a label, the figure in large type and a note under it. Anything projected follows
 * the note (e.g. a meter). `alert` shows the figure in the danger colour (a count of problems above zero).
 */
@Component({
  selector: 'app-stat-tile',
  imports: [MatCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.alert]': 'alert()' },
  template: `
    <mat-card appearance="outlined">
      <span class="label">{{ label() }}</span>
      <strong class="value"><ng-content select="[tile-value]" />{{ value() }}</strong>
      @if (note()) {
        <span class="note">{{ note() }}</span>
      }
      <ng-content />
    </mat-card>
  `,
  styles: `
    mat-card {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding: 1rem 1.25rem;
      box-shadow: var(--shadow);
      color: var(--fg);
    }
    .label {
      color: var(--muted);
    }
    .value {
      font-size: 1.6rem;
      font-variant-numeric: tabular-nums;
    }
    :host(.alert) .value {
      color: var(--danger);
    }
    .note {
      color: var(--muted);
      font-size: 0.8rem;
    }
  `,
})
export class StatTile {
  readonly label = input('');
  readonly value = input<string | number | null>('');
  readonly note = input('');
  readonly alert = input(false, { transform: booleanAttribute });
}
