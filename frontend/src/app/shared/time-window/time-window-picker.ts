import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { toLocalInput } from '../format/time';
import { QueryChanges, injectSetQuery } from '../url-query';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatOption } from '@angular/material/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { AgencyOption, AgencyPicker } from './agency-picker';
import {
  WINDOW_PRESETS,
  customParams,
  presetParams,
  readAgencies,
  readWindow,
} from './time-window';
import { t } from '../../core/i18n/t';

/**
 * The time window (and operators) of a report page, in the URL: from/to pickers in the first row; below, the
 * presets (1 min to 1 month, and all time) and, when the page passes operators, a dropdown to choose them. Whatever
 * the page projects (e.g. a route filter, a loading note) follows on the second row. Changing the window clears the
 * `reset` parameters (e.g. a page number).
 */
@Component({
  selector: 'app-time-window',
  imports: [
    AgencyPicker,
    MatFormField,
    MatLabel,
    MatInput,
    MatSelect,
    MatOption,
    MatButtonToggleGroup,
    MatButtonToggle,
  ],
  template: `
    <div class="row">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ t('time.from') }}</mat-label>
        <input
          matInput
          type="datetime-local"
          [value]="fromInput()"
          (change)="setCustom('from', $any($event.target).value)"
        />
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ t('time.to') }}</mat-label>
        <input
          matInput
          type="datetime-local"
          [value]="toInput()"
          (change)="setCustom('to', $any($event.target).value)"
        />
      </mat-form-field>
      @if (!window().from) {
        <span class="muted all">{{ t('time.fromFirst') }}</span>
      }
    </div>
    <div class="row">
      <!-- On a phone the eleven buttons don't fit in a row: one dropdown instead. -->
      <mat-form-field class="preset-select" appearance="outline" subscriptSizing="dynamic">
        <mat-label>{{ t('time.window') }}</mat-label>
        <mat-select
          class="window-preset"
          [value]="window().preset ?? ''"
          (selectionChange)="setPreset($event.value)"
        >
          @if (!window().preset) {
            <mat-option value="" disabled>{{ t('time.custom') }}</mat-option>
          }
          @for (p of presets; track p.key) {
            <mat-option [value]="p.key">{{ t(p.label) }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-button-toggle-group
        class="presets"
        hideSingleSelectionIndicator
        [value]="window().preset"
        [attr.aria-label]="t('time.timeWindow')"
      >
        @for (p of presets; track p.key) {
          <mat-button-toggle [value]="p.key" (change)="setPreset(p.key)">
            {{ t(p.label) }}
          </mat-button-toggle>
        }
      </mat-button-toggle-group>
      @if (agencies(); as options) {
        <app-agency-picker
          [options]="options"
          [selected]="selectedAgencies()"
          (changed)="setAgencies($event)"
        />
      }
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-bottom: 1rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--surface);
      box-shadow: var(--shadow);
    }

    /* On the page itself the filters are a panel; inside a card the card is it. */
    :host-context(app-card) {
      padding: 0;
      border: none;
      box-shadow: none;
    }

    .row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
    }

    .presets {
      max-width: 100%;
      overflow-x: auto;
      --mat-button-toggle-label-text-size: 0.85rem;
      --mat-button-toggle-height: 2.25rem;
    }

    .all {
      font-size: var(--text-sm);
    }

    .preset-select {
      display: none;
    }

    /* A phone: From and To one under the other, as wide as the screen; the window as a dropdown. */
    @media (max-width: 600px) {
      .row mat-form-field {
        flex: 1 1 100%;
      }

      .presets {
        display: none;
      }

      .row .preset-select {
        display: block;
      }
    }
  `,
})
export class TimeWindowPicker {
  protected readonly t = t;
  private readonly setQuery = injectSetQuery();
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });

  /** The page's preset when the URL names none. */
  readonly defaultPreset = input('24h');
  /** Operators to choose from; the dropdown is shown only when given. */
  readonly agencies = input<AgencyOption[] | null>(null);
  /** Query parameters cleared whenever the window or operators change, e.g. a page number. */
  readonly reset = input<string[]>([]);

  protected readonly presets = WINDOW_PRESETS;
  protected readonly window = computed(() => readWindow(this.params(), this.defaultPreset()));
  protected readonly selectedAgencies = computed(() => readAgencies(this.params()));
  protected readonly fromInput = computed(() => {
    const from = this.window().from;
    return from ? toLocalInput(from) : '';
  });
  protected readonly toInput = computed(() => toLocalInput(this.window().to));

  protected setPreset(key: string): void {
    if (!key || key === this.window().preset) return;
    this.navigate(presetParams(key));
  }

  protected setCustom(which: 'from' | 'to', value: string): void {
    const params = customParams(this.window(), which, value);
    if (params) this.navigate(params);
  }

  protected setAgencies(agencies: string[]): void {
    this.navigate({ agency: agencies.length ? agencies : null });
  }

  private navigate(changes: QueryChanges): void {
    const cleared = Object.fromEntries(this.reset().map((k) => [k, null]));
    this.setQuery({ ...cleared, ...changes });
  }
}
