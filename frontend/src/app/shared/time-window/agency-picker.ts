import { Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatOption } from '@angular/material/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatSelect, MatSelectTrigger } from '@angular/material/select';
import { t } from '../../core/i18n/t';
/** An operator to choose, with how many vehicles it has. */
export interface AgencyOption {
  name: string;
  vehicles: number;
}

/** "All operators", "BKM" or "2 of 3 operators": the picker's button text. */
export function pickerLabel(options: AgencyOption[], selected: string[]): string {
  if (!selected.length || options.every((o) => selected.includes(o.name)))
    return t('time.allOperators');
  return selected.length === 1
    ? selected[0]
    : t('time.someOperators', { count: selected.length, total: options.length });
}

/**
 * The selection after ticking or unticking an operator. Empty means all; ticking the last one back gives empty
 * again, so the URL stays clean when everything is chosen.
 */
export function toggleAgency(options: AgencyOption[], selected: string[], name: string): string[] {
  const current = selected.length ? selected : options.map((o) => o.name);
  const next = current.includes(name) ? current.filter((n) => n !== name) : [...current, name];
  const all = options.every((o) => next.includes(o.name));
  return all ? [] : options.map((o) => o.name).filter((n) => next.includes(n));
}

/**
 * A Material multiple select, one option per operator with its vehicle count, choosing whose vehicles the page
 * includes. At least one stays chosen (the last one can't be unticked); "All operators" chooses them all again.
 */
@Component({
  selector: 'app-agency-picker',
  imports: [MatFormField, MatLabel, MatSelect, MatSelectTrigger, MatOption, MatButton],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>{{ t('time.operators') }}</mat-label>
      <mat-select
        multiple
        [value]="chosen()"
        [aria-label]="t('time.operatorsToInclude')"
        (selectionChange)="choose($event.value)"
      >
        <mat-select-trigger>{{ label() }}</mat-select-trigger>
        @for (o of options(); track o.name) {
          <mat-option [value]="o.name" [disabled]="isChosen(o.name) && chosenCount() === 1">
            <span class="name">{{ o.name }}</span> <span class="count">{{ o.vehicles }}</span>
          </mat-option>
        }
      </mat-select>
    </mat-form-field>
    @if (selected().length) {
      <button matButton type="button" class="all" (click)="changed.emit([])">
        {{ t('time.selectAll') }}
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }
    mat-form-field {
      width: 13rem;
    }
    .count {
      margin-left: 0.5rem;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class AgencyPicker {
  protected readonly t = t;

  /** Operators to choose from, with their vehicle counts. */
  readonly options = input.required<AgencyOption[]>();
  /** The chosen operators; empty for all. */
  readonly selected = input.required<string[]>();
  readonly changed = output<string[]>();

  protected readonly label = computed(() => pickerLabel(this.options(), this.selected()));
  /** The ticked options: all of them when none is chosen. */
  protected readonly chosen = computed(() =>
    this.selected().length ? this.selected() : this.options().map((o) => o.name),
  );
  protected readonly chosenCount = computed(() => this.chosen().length);

  protected isChosen(name: string): boolean {
    return this.chosen().includes(name);
  }

  /** The ticked operators after a change: empty (all) when every one is ticked. */
  protected choose(names: string[]): void {
    if (!names.length) return;
    const all = this.options().every((o) => names.includes(o.name));
    this.changed.emit(
      all
        ? []
        : this.options()
            .map((o) => o.name)
            .filter((n) => names.includes(n)),
    );
  }
}
