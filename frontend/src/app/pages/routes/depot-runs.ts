import { MatTableModule } from '@angular/material/table';
import { Tag } from '../../shared/ui';
import { Component, input } from '@angular/core';
import { DepotRun } from '../../core/models/models';
import { clock } from '../../shared/format/time';
import { t } from '../../core/i18n/t';

/** The route's depot runs (pull-outs and pull-ins) with their brigades, in yellow with a label. */
@Component({
  selector: 'app-depot-runs',
  imports: [MatTableModule, Tag],
  templateUrl: './depot-runs.html',
  styleUrl: './depot-runs.scss',
})
export class DepotRuns {
  protected readonly columns = ['brigade', 'run', 'time', 'fromTo', 'length'];
  protected readonly t = t;
  readonly depotRuns = input.required<DepotRun[]>();
  protected readonly clock = clock;
}
