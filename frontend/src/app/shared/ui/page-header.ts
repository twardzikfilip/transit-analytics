import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The row at the top of a page under the header: what the page shows (projected text) and, on the right, its actions
 * (`[header-actions]`, e.g. "New user"). Wraps on narrow screens.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="text"><ng-content /></div>
    <div class="actions"><ng-content select="[header-actions]" /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .text {
      color: var(--muted);
    }
    .actions:empty,
    .text:empty {
      display: none;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      margin-left: auto;
    }
  `,
})
export class PageHeader {}
