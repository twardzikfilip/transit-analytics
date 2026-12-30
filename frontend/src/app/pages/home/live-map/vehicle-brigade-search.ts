import { Component, computed, input, output, signal } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatOptgroup, MatOption } from '@angular/material/core';
import { MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { LivePosition } from '../../../core/models/models';
import { t } from '../../../core/i18n/t';
import { Icon } from '../../../shared/icons/icon';
import { LiveTarget } from './live-filters';

/** Suggestions per group, so the list stays short. */
const MAX_MATCHES = 8;

/**
 * Finds one bus on the live map by its number or its brigade (Material's autocomplete over the vehicles reporting
 * now). Once one is chosen, the field shows it, with a button to clear it.
 */
@Component({
  selector: 'app-vehicle-brigade-search',
  imports: [
    MatFormField,
    MatLabel,
    MatInput,
    MatSuffix,
    MatIconButton,
    MatAutocomplete,
    MatAutocompleteTrigger,
    MatOptgroup,
    MatOption,
    Icon,
  ],
  template: `
    <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic">
      <mat-label>{{ t('live.search') }}</mat-label>
      @if (chosen(); as c) {
        <input
          matInput
          readonly
          class="chosen"
          [value]="t(c.kind === 'vehicle' ? 'live.vehicle' : 'live.brigade', { id: c.id })"
        />
      } @else {
        <input
          matInput
          type="search"
          [placeholder]="t('live.searchPlaceholder')"
          [value]="query()"
          [matAutocomplete]="suggestions"
          (input)="query.set($any($event.target).value)"
        />
      }
      @if (chosen()) {
        <button
          matIconButton
          matSuffix
          type="button"
          class="clear"
          [attr.aria-label]="t('live.clearSearch')"
          (click)="cleared.emit()"
        >
          <app-icon name="close" />
        </button>
      }
      <mat-autocomplete
        #suggestions="matAutocomplete"
        class="live-matches"
        [autoActiveFirstOption]="true"
        (optionSelected)="pick($event.option.value)"
      >
        @if (vehicles().length) {
          <mat-optgroup [label]="t('live.vehiclesGroup')">
            @for (p of vehicles(); track p.vehicleNumber) {
              <mat-option [value]="{ kind: 'vehicle', id: p.vehicleNumber }">
                <strong>{{ p.vehicleNumber }}</strong>
                <span class="muted">{{ describe(p, p.brigade) }}</span>
              </mat-option>
            }
          </mat-optgroup>
        }
        @if (brigades().length) {
          <mat-optgroup [label]="t('live.brigadesGroup')">
            @for (p of brigades(); track p.brigade) {
              <mat-option [value]="{ kind: 'brigade', id: p.brigade }">
                <strong>{{ p.brigade }}</strong>
                <span class="muted">{{ describe(p, p.vehicleNumber) }}</span>
              </mat-option>
            }
          </mat-optgroup>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
  styles: `
    mat-form-field {
      width: 14rem;
    }
    .muted {
      margin-left: 0.5rem;
      font-size: var(--text-sm);
    }
  `,
})
export class VehicleBrigadeSearch {
  protected readonly t = t;
  /** The vehicles reporting now. */
  readonly positions = input.required<LivePosition[]>();
  /** The bus chosen; null when none. */
  readonly chosen = input<LiveTarget | null>(null);
  readonly choose = output<LiveTarget>();
  readonly cleared = output<void>();

  protected readonly query = signal('');
  private readonly needle = computed(() => this.query().trim().toLowerCase());

  /** Vehicles whose number holds the text, those starting with it first. */
  protected readonly vehicles = computed(() =>
    matching(this.positions(), (p) => p.vehicleNumber, this.needle()),
  );
  /** Brigades holding the text, one entry each. */
  protected readonly brigades = computed(() =>
    matching(
      this.positions().filter((p) => !!p.brigade),
      (p) => p.brigade!,
      this.needle(),
    ),
  );

  protected pick(target: LiveTarget): void {
    this.query.set('');
    this.choose.emit(target);
  }

  /** "Line 103 · 230": the bus's line and the other way to know it. */
  protected describe(p: LivePosition, other: string | null): string {
    return [p.routeName && t('live.line', { line: p.routeName }), other]
      .filter(Boolean)
      .join(' · ');
  }
}

function matching(
  positions: LivePosition[],
  key: (p: LivePosition) => string,
  needle: string,
): LivePosition[] {
  if (!needle) return [];
  const seen = new Set<string>();
  return positions
    .filter((p) => {
      const k = key(p);
      if (seen.has(k) || !k.toLowerCase().includes(needle)) return false;
      seen.add(k);
      return true;
    })
    .sort(
      (a, b) =>
        Number(key(b).toLowerCase().startsWith(needle)) -
          Number(key(a).toLowerCase().startsWith(needle)) ||
        key(a).localeCompare(key(b), undefined, { numeric: true }),
    )
    .slice(0, MAX_MATCHES);
}
