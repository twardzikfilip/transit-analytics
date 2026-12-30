import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { Loading } from './loading';

/**
 * The frame of a data table (a Material table projected inside): a card that scrolls sideways when the table is
 * wider than the screen, a progress bar while the first rows load, the `empty` text when there are no rows, and a
 * fade while newer rows load over the shown ones. Paging goes under it (app-pager).
 */
@Component({
  selector: 'app-table-card',
  imports: [MatCard, Loading],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-card appearance="outlined" [class.reloading]="loading() && rows() > 0">
      <ng-content select="[table-title]" />
      <div class="scroll" tabindex="0"><ng-content /></div>
      @if (rows() === 0) {
        @if (loading()) {
          <app-loading kind="lines" [count]="loadingRows()" [label]="loadingLabel()" />
        } @else if (empty()) {
          <p class="empty">{{ empty() }}</p>
        }
      }
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1rem;
    }
    mat-card {
      padding: 0;
      overflow: hidden;
      box-shadow: var(--shadow);
      color: var(--fg);
    }
    :host ::ng-deep [table-title] {
      margin: 0;
      padding: 1rem 1.25rem 0.75rem;
    }
    .reloading .scroll {
      opacity: var(--faded);
    }
    .empty {
      margin: 0;
      padding: 0.75rem 1rem;
      color: var(--muted);
    }
    app-loading {
      margin: 0 1rem 1rem;
    }
  `,
})
export class TableCard {
  /** How many rows the table shows; 0 shows the loading bar or the empty text. */
  readonly rows = input(0);
  readonly loading = input(false);
  readonly empty = input('');
  readonly loadingRows = input(10);
  readonly loadingLabel = input('');
}
