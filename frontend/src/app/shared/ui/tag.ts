import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { MatChip } from '@angular/material/chips';

export type TagTone = 'plain' | 'warning' | 'danger' | 'depot' | 'accent';

/**
 * A small status label (a Material chip, not interactive): e.g. "Depot run" or a trip's kind. The tone adds colour,
 * never the meaning alone: the text always says it. Pages may set `--tag-bg` and `--tag-fg` for their own kinds.
 * `wrap` lets a long label run onto more lines (in a narrow column) instead of spilling out.
 */
@Component({
  selector: 'app-tag',
  imports: [MatChip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-tone]': 'tone()', '[class.wrap]': 'wrap()' },
  template: `<mat-chip [disableRipple]="true"><ng-content /></mat-chip>`,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
      --mat-chip-container-height: 1.3rem;
      --mat-chip-label-text-size: 0.75rem;
      --mat-chip-label-text-weight: 600;
      --mat-chip-container-shape-radius: 4px;
      --mat-chip-with-icon-icon-size: 0.9rem;
      --mat-chip-elevated-container-color: var(--tag-bg, var(--hover));
      --mat-chip-label-text-color: var(--tag-fg, var(--fg));
      --mat-chip-outline-width: 0;
    }
    :host([data-tone='warning']),
    :host([data-tone='depot']) {
      --tag-bg: var(--depot);
      --tag-fg: #1f2933;
    }
    :host([data-tone='danger']) {
      --tag-bg: var(--danger);
      --tag-fg: #fff;
    }
    :host([data-tone='accent']) {
      --tag-bg: var(--accent-soft);
    }
    mat-chip {
      white-space: nowrap;
    }
    :host(.wrap) {
      --mat-chip-container-height: auto;
    }
    :host(.wrap) mat-chip {
      max-width: 100%;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    :host(.wrap) mat-chip ::ng-deep .mdc-evolution-chip__cell,
    :host(.wrap) mat-chip ::ng-deep .mdc-evolution-chip__action--primary,
    :host(.wrap) mat-chip ::ng-deep .mdc-evolution-chip__text-label {
      white-space: normal;
      overflow: visible;
      height: auto;
    }
    :host(.wrap) mat-chip ::ng-deep .mdc-evolution-chip__action--primary {
      padding-top: 1px;
      padding-bottom: 1px;
    }
    mat-chip ::ng-deep .mdc-evolution-chip__action--primary {
      padding: 0 0.45rem;
    }
  `,
})
export class Tag {
  readonly tone = input<TagTone>('plain');
  readonly wrap = input(false, { transform: booleanAttribute });
}
