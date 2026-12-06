import { Component } from '@angular/core';
import { Card } from '../../shared/ui';
import { FaultyTrackers } from './faulty-trackers';
import { LiveMap } from './live-map/live-map';
import { PositionHistory } from './position-history/position-history';
import { TimetableWarning } from './timetable-warning';
import { t } from '../../core/i18n/t';

/**
 * The Dashboard (the start page): timetables about to end, the live map (vehicles now, with their delays), the recorded
 * positions over a chosen time window and, at the bottom, buses whose tracker probably fails (to check regularly). The time
 * window, route and operator filters belong to the recorded positions only.
 */
@Component({
  selector: 'app-home',
  imports: [TimetableWarning, FaultyTrackers, LiveMap, PositionHistory, Card],
  template: `
    <app-timetable-warning />
    <app-card class="live" [attr.aria-label]="t('live.title')">
      <app-live-map />
    </app-card>
    <section class="history" [attr.aria-label]="t('history.title')">
      <app-position-history />
    </section>
    <app-faulty-trackers />
  `,
  styles: `
    .live {
      margin-bottom: 1.5rem;
    }
  `,
})
export class Home {
  protected readonly t = t;
}
