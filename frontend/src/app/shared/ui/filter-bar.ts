import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * A row of filters above a list or chart: Material form fields (search, selects) and toggles, wrapping on narrow
 * screens. Form fields inside drop the space Material keeps for hints, so the row stays compact.
 */
@Component({
  selector: 'app-filter-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group' },
  template: `<ng-content />`,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      margin-bottom: 1rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--surface);
      box-shadow: var(--shadow);
    }

    /* On the page itself the filters are a panel; inside a card the card is it. */
    :host-context(app-card) {
      padding: 0;
      border: none;
      box-shadow: none;
    }
    :host ::ng-deep .mat-mdc-form-field {
      min-width: 11rem;
    }
    :host ::ng-deep .mat-mdc-form-field-subscript-wrapper {
      display: none;
    }
  `,
})
export class FilterBar {}
