import { Component } from '@angular/core';
import { Card } from '../../shared/ui';
import { FaultyTrackers } from './faulty-trackers';
import { LiveMap } from './live-map/live-map';
import { PositionFigures } from './position-history/position-figures';
import { PositionHistory } from './position-history/position-history';
import { TimetableWarning } from './timetable-warning';
import { t } from '../../core/i18n/t';

/**
 * The Dashboard (the start page): timetables about to end, today in four figures, the live map (vehicles now, with
 * their delays), today's recorded positions in detail and, at the bottom, buses whose tracker probably fails (to check
 * regularly). The operators and lines chosen on the map count for the figures and the recorded positions too.
 */
@Component({
  selector: 'app-home',
  imports: [TimetableWarning, FaultyTrackers, LiveMap, PositionFigures, PositionHistory, Card],
  template: `
    <app-timetable-warning />
    <app-position-figures />
    <app-card class="live" [attr.aria-label]="t('live.title')">
      <app-live-map />
    </app-card>
    <section class="history" [attr.aria-label]="t('history.title')">
      <app-position-history />
    </section>
    <app-faulty-trackers />
  `,
})
export class Home {
  protected readonly t = t;
}
