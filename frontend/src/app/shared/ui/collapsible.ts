import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import {
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from '@angular/material/expansion';

/**
 * Content folded under a title (a Material expansion panel): "How this is calculated", "Show as a table". Closed
 * unless `expanded`; the content is rendered only when opened. A title with markup goes in `[collapsible-title]`.
 */
@Component({
  selector: 'app-collapsible',
  imports: [MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-expansion-panel [(expanded)]="expanded" [hideToggle]="false">
      <mat-expansion-panel-header>
        <mat-panel-title>{{ title() }}<ng-content select="[collapsible-title]" /></mat-panel-title>
      </mat-expansion-panel-header>
      <ng-content />
    </mat-expansion-panel>
  `,
  styles: `
    :host {
      display: block;
      margin: 0.5rem 0;
      --mat-expansion-container-elevation-shadow: none;
      --mat-expansion-header-collapsed-state-height: 2.5rem;
      --mat-expansion-header-expanded-state-height: 2.5rem;
    }
    mat-expansion-panel {
      box-shadow: none !important;
      overflow-x: auto;
    }
    mat-panel-title {
      font-weight: 600;
    }
    mat-expansion-panel ::ng-deep .mat-expansion-panel-header {
      padding: 0 0.25rem;
    }
    mat-expansion-panel ::ng-deep .mat-expansion-panel-body {
      padding: 0 0.25rem 0.75rem;
    }
  `,
})
export class Collapsible {
  readonly title = input('');
  readonly expanded = model(false);
}
