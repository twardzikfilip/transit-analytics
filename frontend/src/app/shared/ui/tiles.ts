import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { Icon } from '../icons/icon';
import { IconName } from '../icons/icons';

/** The tint of a tile's icon: it groups figures, the label says what they are. */
export type TileTone = 'teal' | 'green' | 'violet' | 'rouge';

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
      gap: 1rem;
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
 * A figure in a Material card: a label, the figure in large type and a note under it, with an optional `icon` in a
 * tinted square (`tone`). Anything projected follows the note (e.g. a meter). `alert` shows the figure in the danger
 * colour (a count of problems above zero).
 */
@Component({
  selector: 'app-stat-tile',
  imports: [MatCard, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.alert]': 'alert()', '[attr.data-tone]': 'tone()' },
  template: `
    <mat-card appearance="outlined">
      <span class="top">
        <span class="label">{{ label() }}</span>
        @if (icon(); as name) {
          <span class="icon"><app-icon [name]="name" /></span>
        }
      </span>
      <strong class="value"><ng-content select="[tile-value]" />{{ value() }}</strong>
      @if (note()) {
        <span class="note">{{ note() }}</span>
      }
      <ng-content />
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
      --tone: var(--link);
      --tone-soft: var(--accent-soft);
    }
    :host([data-tone='green']) {
      --tone: var(--green);
      --tone-soft: var(--green-soft);
    }
    :host([data-tone='violet']) {
      --tone: var(--violet);
      --tone-soft: var(--violet-soft);
    }
    :host([data-tone='rouge']),
    :host(.alert) {
      --tone: var(--rouge);
      --tone-soft: var(--rouge-soft);
    }
    mat-card {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 1rem 1.25rem;
      box-shadow: var(--shadow);
      color: var(--fg);
    }
    .top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .label {
      color: var(--muted);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .icon {
      display: grid;
      place-items: center;
      flex: none;
      width: 2rem;
      height: 2rem;
      border-radius: var(--radius);
      background: var(--tone-soft);
      color: var(--tone);
    }
    .value {
      font-size: var(--text-figure);
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    :host(.alert) .value {
      color: var(--danger);
    }
    .note {
      color: var(--muted);
      font-size: var(--text-sm);
    }
    @media (max-width: 600px) {
      mat-card {
        padding: 0.75rem 1rem;
      }
    }
    /* A narrow tile (many in a row, or a phone): a smaller figure, so it stays on one line. */
    @container (max-width: 14rem) {
      .value {
        font-size: var(--text-xl);
      }
    }
  `,
})
export class StatTile {
  readonly label = input('');
  readonly value = input<string | number | null>('');
  readonly note = input('');
  readonly icon = input<IconName | null>(null);
  readonly tone = input<TileTone>('teal');
  readonly alert = input(false, { transform: booleanAttribute });
}
