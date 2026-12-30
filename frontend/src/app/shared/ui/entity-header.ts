import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The top of one thing's page (a route, a bus), inside a card: its number on a large badge in its colour, the logo of
 * the company running it, a heading and a subtitle; more facts are projected under them, links (`[entity-links]`) at
 * the right.
 */
@Component({
  selector: 'app-entity-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mark">
      <span class="badge" [style.background]="color()">{{ badge() }}</span>
      @if (logo(); as src) {
        <span class="operator-logo"
          ><img [src]="src" [alt]="logoName()" [title]="logoName()"
        /></span>
      }
    </div>
    <div class="facts">
      <h2>{{ heading() }}</h2>
      @if (subtitle()) {
        <span class="muted">{{ subtitle() }}</span>
      }
      <ng-content />
    </div>
    <ng-content select="[entity-links]" />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 0.75rem 1rem;
    }
    .mark {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-shrink: 0;
    }
    .badge {
      display: grid;
      place-items: center;
      min-width: 3.5rem;
      height: 3.5rem;
      padding: 0 0.5rem;
      border-radius: var(--radius);
      box-shadow: inset 0 0 0 1px var(--badge-edge, transparent);
      color: var(--on-fill);
      font-size: var(--text-xl);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    /* The logos are drawn for a white background. */
    .operator-logo {
      display: flex;
      align-items: center;
      height: 3.5rem;
      padding: 0.375rem 0.5rem;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--on-fill);
    }
    img {
      display: block;
      height: 100%;
      width: auto;
    }
    .facts {
      flex: 1 1 18rem;
      min-width: 0;
    }
    h2 {
      margin: 0;
      font-size: var(--text-xl);
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.02em;
    }
  `,
})
export class EntityHeader {
  readonly badge = input.required<string>();
  /** The badge's colour, dark enough for white text. */
  readonly color = input('var(--primary)');
  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly logo = input<string | null>(null);
  readonly logoName = input('');
}
