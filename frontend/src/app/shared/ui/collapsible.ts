import { booleanAttribute, ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import {
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from '@angular/material/expansion';

/**
 * Content folded under a title (a Material expansion panel): "How this is calculated", "Show as a table". Closed
 * unless `expanded`. A title with markup goes in `[collapsible-title]`. `framed` makes it a card of its own (a
 * section of the page); without it, it sits inside a card.
 */
@Component({
  selector: 'app-collapsible',
  imports: [MatExpansionPanel, MatExpansionPanelHeader, MatExpansionPanelTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.framed]': 'framed()' },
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
      padding: 0.375rem 0;
      font-size: var(--text-md);
      font-weight: 600;
      color: var(--fg);
    }
    :host(.framed) {
      margin: 0 0 1rem;
    }
    /* Titled as the cards beside it. */
    :host(.framed) mat-panel-title {
      font-size: var(--text-lg);
    }
    :host(.framed) mat-expansion-panel {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow) !important;
      background: var(--surface);
    }
    :host(.framed) mat-expansion-panel ::ng-deep .mat-expansion-panel-header {
      padding: 0 1.25rem;
    }
    :host(.framed) mat-expansion-panel ::ng-deep .mat-expansion-panel-body {
      padding: 0 1.25rem 1rem;
    }
    /* As tall as its title: on a phone a long one takes two lines. */
    mat-expansion-panel ::ng-deep .mat-expansion-panel-header {
      height: auto;
      min-height: 2.5rem;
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
  readonly framed = input(false, { transform: booleanAttribute });
}
