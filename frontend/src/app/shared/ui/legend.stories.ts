import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Legend, LegendItem } from './legend';

const meta: Meta<Legend> = {
  title: 'Building blocks/Legend',
  component: Legend,
  args: { inset: false },
  decorators: [(story) => ({ ...story(), moduleMetadata: { imports: [LegendItem] } })],
  render: (args) => ({
    props: args,
    template: `<app-legend [inset]="inset">
      <app-legend-item color="#4b2a9b">Urban</app-legend-item>
      <app-legend-item color="#1b7f37">Suburban</app-legend-item>
      <app-legend-item shape="line" color="var(--muted)">Railway</app-legend-item>
      <app-legend-item shape="line" color="var(--muted)" [dashed]="true">City limits</app-legend-item>
      <app-legend-item shape="none"><svg legend-glyph width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="#1c5cab" /></svg>A glyph of its own</app-legend-item>
    </app-legend>`,
  }),
};
export default meta;

type Story = StoryObj<Legend>;

export const UnderAChart: Story = {};

/** Under a map that runs to a card's edges: the card's side padding. */
export const Inset: Story = { args: { inset: true } };
