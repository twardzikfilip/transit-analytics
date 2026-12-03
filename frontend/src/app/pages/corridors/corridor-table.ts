import { Component, computed, input, signal } from '@angular/core';
import { MatSort, MatSortHeader } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { TableCard, Tag } from '../../shared/ui';
import { Corridor } from '../../core/models/models';
import { regularityGrade, regularityMeaning } from '../../shared/regularity';
import { CorridorSortKey, DEFAULT_SORT, nextCorridorSort, sortCorridors } from './sort';
import { LocalNumberPipe } from '../../shared/i18n/locale-pipes';
import { t } from '../../core/i18n/t';
import { RouteBadge } from '../../shared/route-kind/route-kinds';

/**
 * The corridors in a sortable table (busiest first): stops (expandable), routes (outlined when running only part of
 * the corridor), length, buses, and interval and regularity in peak and off-peak hours.
 */
@Component({
  selector: 'app-corridor-table',
  imports: [
    RouteBadge,
    LocalNumberPipe,
    RouterLink,
    TableCard,
    Tag,
    MatTableModule,
    MatSort,
    MatSortHeader,
    MatTooltip,
  ],
  templateUrl: './corridor-table.html',
  styleUrl: './corridor-table.scss',
})
export class CorridorTable {
  protected readonly t = t;
  readonly corridors = input.required<Corridor[]>();
  readonly loading = input(false);

  protected readonly sort = signal(DEFAULT_SORT);
  protected readonly sorted = computed(() => sortCorridors(this.corridors(), this.sort()));
  protected readonly regularityGrade = regularityGrade;
  protected readonly regularityMeaning = regularityMeaning;
  protected readonly trackCorridor = (_: number, c: Corridor) => c.from + c.to + c.routes.join();

  /** The interval and regularity columns, each in peak and off-peak hours, under a heading of two columns. */
  protected readonly intervals = [
    { key: 'peakIntervalMin', label: 'corridors.col.peak' },
    { key: 'offPeakIntervalMin', label: 'corridors.col.offPeak' },
  ] as const;
  protected readonly regularities = [
    { key: 'peakCv', label: 'corridors.col.peak' },
    { key: 'offPeakCv', label: 'corridors.col.offPeak' },
  ] as const;
  protected readonly groupColumns = [
    'rank',
    'from',
    'stops',
    'lines',
    'km',
    'buses',
    'interval',
    'regularity',
  ];
  protected readonly periodColumns = [
    'peakIntervalMin',
    'offPeakIntervalMin',
    'peakCv',
    'offPeakCv',
  ];
  protected readonly columns = [...this.groupColumns.slice(0, 6), ...this.periodColumns];

  /** A header clicked: the table's own rule picks the direction (counts start high), not Material's cycle. */
  protected sortBy(key: CorridorSortKey): void {
    this.sort.set(nextCorridorSort(this.sort(), key));
  }
}
