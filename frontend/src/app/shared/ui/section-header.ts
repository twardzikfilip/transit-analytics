import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The heading of a section: its title, a note under it and, on the right, its actions (`[section-actions]`, e.g. a
 * toggle). `level` keeps the page's outline right: 2 for a section of the page, 3 for a part of one.
 */
@Component({
  selector: 'app-section-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="text">
      @if (level() === 3) {
        <h3>{{ heading() }}</h3>
      } @else {
        <h2>{{ heading() }}</h2>
      }
      @if (note()) {
        <p>{{ note() }}</p>
      }
    </div>
    <ng-content select="[section-actions]" />
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      margin-bottom: 0.75rem;
    }
    .text {
      min-width: 0;
    }
    h2,
    h3 {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    h3 {
      font-size: var(--text-md);
    }
    p {
      margin: 0.15rem 0 0;
      color: var(--muted);
      font-size: var(--text-sm);
    }
  `,
})
export class SectionHeader {
  readonly heading = input.required<string>();
  readonly note = input('');
  readonly level = input<2 | 3>(2);
}
