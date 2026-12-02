import { KeyValuePipe, formatDate } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { HasRoleDirective } from '../../core/auth/has-role.directive';
import { authFeature } from '../../store/auth/auth.reducer';
import { GtfsImportActions } from '../../store/gtfs-import/gtfs-import.actions';
import { gtfsImportFeature } from '../../store/gtfs-import/gtfs-import.reducer';
import { VersionsActions } from '../../store/versions/versions.actions';
import { versionsFeature } from '../../store/versions/versions.reducer';
import { APP_RELEASED, APP_VERSION } from '../../core/version';
import { MatButton } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { Card, Loading } from '../../shared/ui';
import { ThemeSwitch } from './theme-switch';
import { angularLocale, t } from '../../core/i18n/t';
import { LocalDatePipe, LocalNumberPipe } from '../../shared/i18n/locale-pipes';
import { LanguagePicker } from './language-picker';
import { GtfsFeed } from '../../core/models/models';

@Component({
  selector: 'app-settings',
  imports: [
    HasRoleDirective,
    LocalNumberPipe,
    LocalDatePipe,
    KeyValuePipe,
    ThemeSwitch,
    LanguagePicker,
    Loading,
    Card,
    MatButton,
    MatTableModule,
  ],
  template: `
    <app-card class="account">
      <dl>
        <dt>{{ t('settings.username') }}</dt>
        <dd>{{ username() }}</dd>
        <dt>{{ t('settings.role') }}</dt>
        <dd>{{ role() }}</dd>
        <dt>{{ t('settings.theme') }}</dt>
        <dd><app-theme-switch /></dd>
        <dt id="language-label">{{ t('settings.language') }}</dt>
        <dd><app-language-picker /></dd>
      </dl>
      <p class="muted">{{ t('settings.remembered') }}</p>
    </app-card>

    <app-card class="versions" [heading]="t('settings.versions')">
      <dl>
        <dt>{{ t('settings.versionApp') }}</dt>
        <dd>{{ appVersion }} · {{ released(appReleased) }}</dd>
        @if (versions(); as v) {
          @if (v.backend.version !== appVersion) {
            <dt>{{ t('settings.versionServer') }}</dt>
            <dd>{{ v.backend.version }} · {{ t('settings.versionReload') }}</dd>
          }
          <dt>{{ t('settings.versionRecorder') }}</dt>
          <dd>
            @if (v.recorder; as r) {
              {{ r.version }}
              @if (r.released) {
                · {{ released(r.released) }}
              }
            } @else {
              {{ t('settings.versionUnknown') }}
            }
          </dd>
        } @else if (loadingVersions()) {
          <dt>{{ t('settings.versionRecorder') }}</dt>
          <dd><app-loading kind="lines" [count]="1" /></dd>
        }
      </dl>
    </app-card>

    <app-card
      *appHasRole="'ADMIN'"
      class="gtfs"
      [heading]="t('settings.gtfsTitle')"
      [intro]="t('settings.gtfsIntro')"
    >
      @if (feeds(); as list) {
        <table mat-table class="feeds" [dataSource]="list">
          <ng-container matColumnDef="feed">
            <th mat-header-cell *matHeaderCellDef>{{ t('settings.feed') }}</th>
            <td mat-cell *matCellDef="let f">{{ feedName(f) }}</td>
          </ng-container>
          <ng-container matColumnDef="last">
            <th mat-header-cell *matHeaderCellDef>{{ t('settings.lastImport') }}</th>
            <td mat-cell *matCellDef="let f">
              @if (f.last; as last) {
                {{ last.importedAt | date: 'medium' }}
              } @else {
                <span class="muted">{{ t('settings.never') }}</span>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="import">
            <th mat-header-cell *matHeaderCellDef>
              <span class="sr-only">{{ t('settings.import') }}</span>
            </th>
            <td mat-cell *matCellDef="let f" class="action">
              <button
                matButton="filled"
                type="button"
                class="import"
                [disabled]="running() !== null"
                (click)="importFeed(f.key)"
              >
                {{ t(running() === f.key ? 'settings.importing' : 'settings.import') }}
              </button>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="feedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: feedColumns"></tr>
        </table>
      } @else {
        <app-loading kind="lines" [count]="5" />
      }

      @if (result(); as r) {
        <div class="result" role="status">
          @if (r.unchanged) {
            <p>
              {{
                t('settings.unchanged', {
                  feed: feedNameOf(r.feed),
                  when: r.importedAt | date: 'medium',
                })
              }}
            </p>
          } @else {
            <p class="feed-name">{{ feedNameOf(r.feed) }}</p>
            <p>
              {{
                t('settings.imported', {
                  when: r.importedAt | date: 'medium',
                  seconds: r.durationMs / 1000 | number: '1.0-1',
                  mb: r.downloadedBytes / 1048576 | number: '1.1-1',
                })
              }}
            </p>
            <table mat-table [dataSource]="r.rows | keyvalue: keepOrder">
              <ng-container matColumnDef="table">
                <td mat-cell *matCellDef="let row">{{ label(row.key) }}</td>
              </ng-container>
              <ng-container matColumnDef="rows">
                <td mat-cell *matCellDef="let row" class="num">{{ row.value | number }}</td>
              </ng-container>
              <tr mat-row *matRowDef="let row; columns: resultColumns"></tr>
            </table>
            @for (s of r.skipped | keyvalue; track s.key) {
              <p class="muted">
                {{ t('settings.skipped', { count: s.value | number, table: s.key }) }}
              </p>
            }
            @if (r.ignoredFiles.length) {
              <p class="muted">
                {{ t('settings.notLoaded', { files: r.ignoredFiles.join(', ') }) }}
              </p>
            }
          }
        </div>
      }
    </app-card>
  `,
  styles: `
    dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.5rem 1.5rem;
      align-items: center;
      margin: 0 0 1rem;
    }
    dt {
      color: var(--muted);
    }
    dd {
      margin: 0;
    }
    .versions dl {
      margin-bottom: 0;
    }
    .feeds {
      max-width: 48rem;
      .action {
        text-align: right;
        white-space: nowrap;
      }
    }
    .feed-name {
      font-weight: 600;
    }
    .result {
      margin-top: 1rem;
      max-width: 28rem;
      td.num {
        text-align: right;
      }
    }
  `,
})
export class Settings {
  private readonly store = inject(Store);
  protected readonly t = t;
  protected readonly feedColumns = ['feed', 'last', 'import'];
  protected readonly resultColumns = ['table', 'rows'];
  protected readonly username = this.store.selectSignal(authFeature.selectUsername);
  protected readonly role = this.store.selectSignal(authFeature.selectRole);

  protected readonly appVersion = APP_VERSION;
  protected readonly appReleased = APP_RELEASED;
  protected readonly versions = this.store.selectSignal(versionsFeature.selectVersions);
  protected readonly loadingVersions = this.store.selectSignal(versionsFeature.selectLoading);

  protected readonly feeds = this.store.selectSignal(gtfsImportFeature.selectFeeds);
  protected readonly running = this.store.selectSignal(gtfsImportFeature.selectRunning);
  protected readonly result = this.store.selectSignal(gtfsImportFeature.selectResult);

  constructor() {
    this.store.dispatch(VersionsActions.load());
    // Only admins see the import.
    if (this.role() === 'ADMIN') {
      this.store.dispatch(GtfsImportActions.loadFeeds());
    }
  }

  /** Keep the server's table order instead of sorting by name. */
  protected readonly keepOrder = () => 0;

  /** "released Nov 24, 2026", in the language shown. */
  protected released(day: string): string {
    return t('settings.released', { date: formatDate(day, 'mediumDate', angularLocale()) });
  }

  protected importFeed(feed: string): void {
    this.store.dispatch(GtfsImportActions.importFeed({ feed }));
  }

  /** A feed's name in the language shown; the server's name, or its key, for a feed the app doesn't know. */
  protected feedName(feed: GtfsFeed): string {
    const name = t(`settings.feeds.${feed.key}`);
    return name === `settings.feeds.${feed.key}` ? (feed.name ?? feed.key) : name;
  }

  protected feedNameOf(key: string): string {
    const feed = this.feeds()?.find((f) => f.key === key);
    return this.feedName(feed ?? { key, name: null, source: '', last: null });
  }

  /** A table's name, as shown to people; as the server names it when not known. */
  protected label(table: string): string {
    const name = t(`settings.tables.${table}`);
    return name === `settings.tables.${table}` ? table : name;
  }
}
