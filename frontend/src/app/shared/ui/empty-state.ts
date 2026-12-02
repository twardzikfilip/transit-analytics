import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The text a list, table or chart shows when it has nothing to show: muted, in the content's place. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />`,
  styles: `
    :host {
      display: block;
      padding: 0.75rem 0;
      color: var(--muted);
    }
  `,
})
export class EmptyState {}
