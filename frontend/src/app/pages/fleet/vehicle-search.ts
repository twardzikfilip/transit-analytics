import { Component, computed, input, output, signal, viewChild } from '@angular/core';
import { MatAutocomplete, MatAutocompleteTrigger } from '@angular/material/autocomplete';
import { MatOption } from '@angular/material/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { VehicleUsage } from '../../core/models/models';
import { searchVehicles } from './fleet-format';
import { t } from '../../core/i18n/t';
import { decimal } from '../../shared/format/number';

/**
 * Find a bus by number or model among the fleet's buses (Material's autocomplete); choosing one, or Enter for the best
 * match, emits its id.
 */
@Component({
  selector: 'app-vehicle-search',
  imports: [MatFormField, MatLabel, MatInput, MatAutocomplete, MatAutocompleteTrigger, MatOption],
  templateUrl: './vehicle-search.html',
  styleUrl: './vehicle-search.scss',
})
export class VehicleSearch {
  protected readonly t = t;
  protected readonly decimal = decimal;
  /** The fleet's buses with their hours in the window. */
  readonly usage = input.required<VehicleUsage[]>();
  readonly choose = output<number>();

  protected readonly search = signal('');
  private readonly trigger = viewChild(MatAutocompleteTrigger);
  /** With the suggestions open, Enter picks the active one (Material's); closed, the best match. */
  protected readonly panelOpen = () => this.trigger()?.panelOpen ?? false;
  protected readonly matches = computed(() => searchVehicles(this.usage(), this.search()));

  protected pick(id: number): void {
    this.search.set('');
    this.trigger()?.closePanel();
    this.choose.emit(id);
  }

  /** Enter picks the best match. */
  protected chooseFirst(): void {
    const first = this.matches()[0];
    if (first) this.pick(first.vehicle.id);
  }

  protected trackUsage(u: VehicleUsage): number {
    return u.vehicle.id;
  }
}
