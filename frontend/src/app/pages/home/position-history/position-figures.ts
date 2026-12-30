import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { t } from '../../../core/i18n/t';
import { formatDelay } from '../../../shared/format/time';
import { LocalDatePipe, LocalNumberPipe } from '../../../shared/i18n/locale-pipes';
import { Loading, SectionHeader, StatTile, TileGrid } from '../../../shared/ui';
import { positionHistoryFeature } from '../../../store/position-history/position-history.reducer';
import { injectMapChoices } from './map-choices';

/**
 * Today's recorded positions in four figures, at the top of the Dashboard: running now, most at once, different
 * vehicles, mean delay; for the operators and lines chosen on the map (named under the heading). It only shows them:
 * PositionHistory, further down the page, loads them.
 */
@Component({
  selector: 'app-position-figures',
  imports: [Loading, LocalDatePipe, LocalNumberPipe, SectionHeader, StatTile, TileGrid],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-section-header [heading]="t('history.title')" [note]="coverage()">
      @if (series()?.summary?.last; as last) {
        <span section-actions class="muted last">{{
          t('history.lastRecorded', { when: last | date: 'medium' })
        }}</span>
      }
    </app-section-header>
    @if (series()?.summary; as s) {
      <app-tile-grid min="15rem" class="figures" [class.loading]="loading()">
        <app-stat-tile
          icon="fleet"
          [label]="t('history.runningNow')"
          [value]="s.latestVehicles | number"
          [note]="
            s.latestPoll
              ? t('history.inPoll', { time: s.latestPoll | date: 'HH:mm' })
              : t('history.noPoll')
          "
        />
        <app-stat-tile
          icon="dashboard"
          tone="violet"
          [label]="t('history.mostAtOnce')"
          [value]="s.peakVehicles | number"
          [note]="t('history.largestPoll')"
        />
        <app-stat-tile
          icon="brigades"
          tone="green"
          [label]="t('history.differentVehicles')"
          [value]="s.vehicles | number"
          [note]="t('history.wholeWindow')"
        />
        <app-stat-tile
          icon="delayGeneration"
          tone="rouge"
          [label]="t('history.meanDelay')"
          [value]="formatDelay(s.meanDelaySeconds)"
          [note]="t('history.overReports', { count: s.samples | number })"
        />
      </app-tile-grid>
    } @else if (loading()) {
      <app-loading kind="tiles" [count]="4" [label]="t('history.loadingRecorded')" />
    }
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 1rem;
    }
    .last {
      font-size: var(--text-sm);
    }
    .figures {
      transition: opacity 0.15s;
    }
    .figures.loading {
      opacity: 0.55;
    }
  `,
})
export class PositionFigures {
  protected readonly t = t;
  protected readonly formatDelay = formatDelay;
  private readonly store = inject(Store);
  protected readonly series = this.store.selectSignal(positionHistoryFeature.selectSeries);
  protected readonly loading = this.store.selectSignal(positionHistoryFeature.selectLoadingSeries);
  protected readonly coverage = injectMapChoices().coverage;
}
