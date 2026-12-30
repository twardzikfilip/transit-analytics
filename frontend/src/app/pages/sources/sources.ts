import { Component } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { t } from '../../core/i18n/t';
import { TableCard } from '../../shared/ui';

/**
 * A source: its id (its texts are `sources.<id>.name`, `.gives`, `.usedOn`, `.refreshed`, and `.detail` when
 * `detail` is set) and its address.
 */
interface Source {
  id: string;
  url: string | null;
  detail?: boolean;
}

/** Where the app's data comes from, one route each. */
@Component({
  selector: 'app-sources',
  imports: [TableCard, MatTableModule],
  template: `
    <app-table-card [rows]="sources.length">
      <table mat-table [dataSource]="sources">
        <ng-container matColumnDef="source">
          <th mat-header-cell *matHeaderCellDef>{{ t('sources.col.source') }}</th>
          <td mat-cell *matCellDef="let s" class="name">
            @if (s.url) {
              <a [href]="s.url" target="_blank" rel="noopener">{{
                t('sources.' + s.id + '.name')
              }}</a>
            } @else {
              {{ t('sources.' + s.id + '.name') }}
            }
          </td>
        </ng-container>
        <ng-container matColumnDef="gives">
          <th mat-header-cell *matHeaderCellDef>{{ t('sources.col.gives') }}</th>
          <td mat-cell *matCellDef="let s" class="gives">
            {{ t('sources.' + s.id + '.gives') }}
            @if (s.detail) {
              <p class="muted detail" [innerHTML]="t('sources.' + s.id + '.detail')"></p>
            }
          </td>
        </ng-container>
        <ng-container matColumnDef="usedOn">
          <th mat-header-cell *matHeaderCellDef>{{ t('sources.col.usedOn') }}</th>
          <td mat-cell *matCellDef="let s" class="used-on">
            {{ t('sources.' + s.id + '.usedOn') }}
          </td>
        </ng-container>
        <ng-container matColumnDef="updated">
          <th mat-header-cell *matHeaderCellDef>{{ t('sources.col.updated') }}</th>
          <td mat-cell *matCellDef="let s" class="muted">
            {{ t('sources.' + s.id + '.refreshed') }}
          </td>
        </ng-container>
        <tr mat-header-row *matHeaderRowDef="columns"></tr>
        <tr mat-row *matRowDef="let row; columns: columns"></tr>
      </table>
    </app-table-card>
    <p class="muted note" [innerHTML]="t('sources.note')"></p>
  `,
  styles: `
    td {
      vertical-align: top;
    }
    .name {
      font-weight: 600;
      white-space: nowrap;
    }
    /* Readable columns on a phone, where the table scrolls sideways. */
    .gives {
      min-width: 18rem;
    }
    .used-on {
      min-width: 14rem;
    }
    @media (max-width: 600px) {
      .name {
        min-width: 8rem;
        white-space: normal;
      }
    }
    .detail {
      margin: 0.4rem 0 0;
      font-size: var(--text-sm);
    }
    .note {
      margin-top: 0.75rem;
      font-size: var(--text-sm);
    }
  `,
})
export class Sources {
  protected readonly t = t;
  protected readonly columns = ['source', 'gives', 'usedOn', 'updated'];
  protected readonly sources: Source[] = [
    { id: 'zbiorkom', url: 'https://zbiorkom.live', detail: true },
    { id: 'bkm', url: 'https://komunikacja.bialystok.pl' },
    { id: 'pks', url: 'https://files.girlc.at/gtfs/pks_nova_suprasl.zip' },
    { id: 'wschodexpress', url: 'https://files.girlc.at/gtfs/wschod_express.zip' },
    { id: 'turosn', url: 'https://files.girlc.at/gtfs/turosn_koscielna.zip' },
    { id: 'rail', url: 'https://mkuran.pl/gtfs/' },
    { id: 'osm', url: 'https://www.openstreetmap.org' },
    { id: 'worldcover', url: 'https://esa-worldcover.org' },
    { id: 'osrm', url: 'https://router.project-osrm.org' },
    { id: 'city', url: null },
    { id: 'census', url: null },
    { id: 'operators', url: 'https://komunikacja.bialystok.pl/pl/informacje/kontakt/' },
    {
      id: 'loginPhoto',
      url: 'https://www.radio.bialystok.pl/src/554/29835ad8dd6adff2b387270f27862b0e',
    },
    { id: 'models', url: null },
    { id: 'routeTypes', url: 'https://alternativetransport.wordpress.com/2017/12/07/route-types/' },
  ];
}
