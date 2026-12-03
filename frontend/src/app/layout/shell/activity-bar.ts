import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatProgressBar } from '@angular/material/progress-bar';
import { t } from '../../core/i18n/t';

/**
 * Material's progress bar along the bottom of the header while the app waits for the backend (see
 * core/api/activity.ts). It appears after 300 ms, so quick answers don't make it flicker.
 */
@Component({
  selector: 'app-activity-bar',
  imports: [MatProgressBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<mat-progress-bar mode="query" [attr.aria-label]="label()" />`,
  styles: `
    :host {
      display: block;
      position: relative;
      flex-shrink: 0;
      height: 3px;
      margin-top: -3px;
      overflow: hidden;
      z-index: 2;
      opacity: 0;
      animation: appear 0s linear 300ms forwards;
      --mat-progress-bar-track-height: 3px;
      --mat-progress-bar-active-indicator-height: 3px;
      --mat-progress-bar-track-color: transparent;
    }
    @keyframes appear {
      to {
        opacity: 1;
      }
    }
  `,
})
export class ActivityBar {
  protected readonly label = () => t('nav.loadingData');
}
