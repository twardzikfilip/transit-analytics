import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icon } from '../icons/icon';

/** The app's mark: a white bus on a teal square, beside the app's name (the sidebar, the login form). Decorative. */
@Component({
  selector: 'app-brand-mark',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-icon name="fleet" />`,
  styles: `
    :host {
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 2rem;
      height: 2rem;
      border-radius: var(--radius);
      background: var(--primary);
      color: var(--on-fill);
      font-size: var(--text-lg);
    }
  `,
})
export class BrandMark {}
