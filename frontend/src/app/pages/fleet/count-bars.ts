import { Component, computed, input } from '@angular/core';
import { ModelCount } from '../../core/models/models';

/**
 * Buses per kind (model, size class or make): a bar per kind, the fleet's buses in grey and those in use over them in the
 * app's teal, both fully rounded, with "in use/fleet" beside. Every kind is listed, in `--count-columns` columns (1).
 */
@Component({
  selector: 'app-count-bars',
  template: `
    <ul class="model-bars">
      @for (m of counts(); track m.model) {
        <li [title]="label()(m.model) + ': ' + m.inUse + ' of ' + m.fleet + ' in use'">
          <span class="name">{{ label()(m.model) }}</span>
          <span class="track">
            <span class="fleet" [style.width.%]="(m.fleet / max()) * 100"></span>
            <span class="used" [style.width.%]="(m.inUse / max()) * 100"></span>
          </span>
          <span class="num">{{ m.inUse }}/{{ m.fleet }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    .model-bars {
      margin: 0;
      padding: 0;
      list-style: none;
      columns: var(--count-columns, 1);
      column-gap: 2rem;
      font-size: var(--text-sm);

      /* Name and count on one line, the bar across the tile below them. */
      li {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 0.125rem 0.5rem;
        padding-bottom: 0.5rem;
        break-inside: avoid;
      }

      .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .track {
        grid-column: 1 / -1;
        grid-row: 2;
        position: relative;
        height: 8px;
      }

      .fleet,
      .used {
        position: absolute;
        left: 0;
        top: 0;
        height: 100%;
        border-radius: var(--radius-pill);
      }

      .fleet {
        background: var(--progress-rest);
      }

      .used {
        background: var(--brand);
      }

      .num {
        font-variant-numeric: tabular-nums;
        text-align: right;
      }
    }
  `,
})
export class CountBars {
  readonly counts = input.required<ModelCount[]>();
  /** How a kind is named; as given by default. */
  readonly label = input<(kind: string) => string>((kind) => kind);
  protected readonly max = computed(() => Math.max(1, ...this.counts().map((m) => m.fleet)));
}
