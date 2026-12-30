import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCard } from '@angular/material/card';

/**
 * A section of a page in a Material card: an optional heading with actions on its right (`[card-actions]`), an
 * optional intro under it, then the content. A heading with markup of its own is projected as `[card-title]`.
 * `flush` drops the padding, for a table or map that runs to the card's edges.
 */
@Component({
  selector: 'app-card',
  imports: [MatCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.flush]': 'flush()' },
  template: `
    <mat-card appearance="outlined">
      @if (heading()) {
        <div class="head">
          <h2>{{ heading() }}</h2>
          <ng-content select="[card-actions]" />
        </div>
      } @else {
        <ng-content select="[card-title]" />
      }
      @if (intro()) {
        <p class="intro">{{ intro() }}</p>
      }
      <ng-content />
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1rem;
    }
    :host([hidden]) {
      display: none;
    }
    mat-card {
      padding: 1.25rem;
      box-shadow: var(--shadow);
      color: var(--fg);
      overflow: hidden;
    }
    :host(.flush) mat-card {
      padding: 0;
    }
    :host(.flush) .head,
    :host(.flush) .intro {
      padding: 1rem 1.25rem 0;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      margin-bottom: 0.5rem;
    }
    h2 {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .intro {
      margin: 0 0 0.75rem;
      color: var(--muted);
      font-size: var(--text-sm);
    }
    @media (max-width: 600px) {
      mat-card {
        padding: 1rem;
      }
    }
  `,
})
export class Card {
  readonly heading = input('');
  readonly intro = input('');
  readonly flush = input(false, { transform: booleanAttribute });
}
