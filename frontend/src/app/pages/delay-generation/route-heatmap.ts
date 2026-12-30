import { MatTableModule } from '@angular/material/table';
import { Component, computed, input, output } from '@angular/core';
import { DelayRouteStretch } from '../../core/models/models';
import { changeClass, lateOrEarlyText, signedChange } from './delay-scale';
import { percent } from '../../shared/format/number';
import { t } from '../../core/i18n/t';

/** A heatmap cell: whole seconds with a sign, "+31", "−6", "0" (never "−0"). */
export function cellText(seconds: number): string {
  const r = Math.round(seconds);
  return r === 0 ? '0' : r > 0 ? `+${r}` : `−${-r}`;
}

/** The hours (0–23) with a figure on any stretch, so empty night hours take no room. */
export function activeHours(stretches: DelayRouteStretch[]): number[] {
  const hours: number[] = [];
  for (let h = 0; h < 24; h++) {
    if (stretches.some((s) => s.byHour[h] !== null)) hours.push(h);
  }
  return hours;
}

/**
 * One direction of a route: its stretches in route order (rows) with their figures, and the average change in delay
 * by hour of the day (columns, coloured on the diverging scale with the number in each cell). Click a row to see the
 * runs that gained the most there.
 */
@Component({
  selector: 'app-route-heatmap',
  imports: [MatTableModule],
  template: `
    <div class="scroll">
      <table mat-table class="heatmap" [dataSource]="stretches()" [trackBy]="trackStretch">
        <ng-container matColumnDef="stretch">
          <th mat-header-cell *matHeaderCellDef>{{ t('delayGen.col.stretch') }}</th>
          <td mat-cell *matCellDef="let s" class="stretch">
            {{ s.from }} <span class="muted">→</span> {{ s.to }}
            <div class="muted note">
              {{
                t('delayGen.heat.note', {
                  buses: s.runs,
                  leaving: lateOrEarlyText(s.delayBefore),
                  median: signed(s.medianSeconds),
                })
              }}
            </div>
          </td>
        </ng-container>
        <ng-container matColumnDef="average">
          <th
            mat-header-cell
            *matHeaderCellDef
            class="num"
            [title]="t('delayGen.heat.averageTitle')"
          >
            {{ t('delayGen.heat.average') }}
          </th>
          <td mat-cell *matCellDef="let s" class="num">
            <span
              class="chip"
              [style.background]="color(s.meanSeconds)"
              [class.light-text]="darkCell(s.meanSeconds)"
              >{{ signed(s.meanSeconds) }}</span
            >
          </td>
        </ng-container>
        <ng-container matColumnDef="p90">
          <th mat-header-cell *matHeaderCellDef class="num" [title]="t('delayGen.heat.p90Title')">
            {{ t('delayGen.heat.p90') }}
          </th>
          <td mat-cell *matCellDef="let s" class="num">{{ signed(s.p90Seconds) }}</td>
        </ng-container>
        <ng-container matColumnDef="over1">
          <th mat-header-cell *matHeaderCellDef class="num" [title]="t('delayGen.heat.over1Title')">
            {{ t('delayGen.heat.over1') }}
          </th>
          <td mat-cell *matCellDef="let s" class="num">{{ wholePercent(s.gainingShare) }}</td>
        </ng-container>
        @for (h of hours(); track h) {
          <ng-container [matColumnDef]="'h' + h">
            <th
              mat-header-cell
              *matHeaderCellDef
              class="hour"
              [title]="h + ':00–' + (h + 1) + ':00'"
            >
              {{ h }}
            </th>
            <td
              mat-cell
              *matCellDef="let s"
              class="cell"
              [class.empty]="s.byHour[h] === null || s.byHour[h] === undefined"
              [style.background]="
                s.byHour[h] === null || s.byHour[h] === undefined ? null : color(s.byHour[h])
              "
              [class.light-text]="!!s.byHour[h] && darkCell(s.byHour[h])"
              [attr.title]="
                s.byHour[h]
                  ? h + ':00–' + (h + 1) + ':00: ' + signed(s.byHour[h]) + ' per bus'
                  : null
              "
            >
              {{ s.byHour[h] ? cellText(s.byHour[h]) : s.byHour[h] === 0 ? '0' : '' }}
            </td>
          </ng-container>
        }
        <tr mat-header-row *matHeaderRowDef="columns()"></tr>
        <tr
          mat-row
          *matRowDef="let s; columns: columns(); let i = index"
          [class.selected]="selected() === i"
          [attr.aria-selected]="selected() === i"
          tabindex="0"
          (click)="choose.emit(i)"
          (keydown.enter)="choose.emit(i)"
        ></tr>
      </table>
    </div>
  `,
  styles: `
    .heatmap tbody tr {
      cursor: pointer;

      &:hover td.stretch {
        background: var(--hover);
      }

      &.selected td.stretch {
        background: var(--accent-soft);
        box-shadow: inset 3px 0 0 var(--accent);
      }

      &:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
      }
    }

    .stretch {
      min-width: 15rem;
    }

    .note {
      font-size: var(--text-sm);
    }

    .scroll {
      overflow-x: auto;
    }

    th.mat-mdc-header-cell.hour,
    td.mat-mdc-cell.cell {
      width: 2rem;
      padding: 0.35rem 0.1rem;
      text-align: center;
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    td.mat-mdc-cell.cell {
      border-bottom: 1px solid var(--surface);
      border-right: 1px solid var(--surface);
    }

    td.mat-mdc-cell.cell.empty {
      background: transparent;
    }

    .chip {
      display: inline-block;
      min-width: 3.4rem;
      padding: 0.05rem 0.35rem;
      border-radius: var(--radius-sm);
      text-align: right;
      color: var(--ink);
    }

    .light-text {
      color: var(--on-fill) !important;
    }
  `,
})
export class RouteHeatmap {
  protected readonly t = t;
  readonly stretches = input.required<DelayRouteStretch[]>();
  /** Index of the chosen stretch, or null. */
  readonly selected = input<number | null>(null);
  readonly choose = output<number>();

  protected readonly hours = computed(() => activeHours(this.stretches()));
  protected readonly columns = computed(() => [
    'stretch',
    'average',
    'p90',
    'over1',
    ...this.hours().map((h) => 'h' + h),
  ]);
  protected readonly trackStretch = (_: number, s: DelayRouteStretch) => s.from + s.to;
  protected readonly signed = signedChange;
  /** A share in whole percent, "42%". */
  protected readonly wholePercent = (share: number) => percent(share, { digits: 0 });
  protected readonly lateOrEarlyText = lateOrEarlyText;

  /** Whole seconds with a sign: "+31", "−6", "0" (never "−0"). */
  protected cellText(seconds: number): string {
    return cellText(seconds);
  }

  protected color(seconds: number): string {
    return changeClass(seconds).color;
  }

  protected darkCell(seconds: number): boolean {
    return changeClass(seconds).dark;
  }
}
