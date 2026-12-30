import type { Meta, StoryObj } from '@storybook/angular-vite';
import { StatTile, TileGrid } from './tiles';

const meta: Meta<StatTile> = {
  title: 'Building blocks/Stat tile',
  component: StatTile,
  args: { label: 'Run in full', value: '3971', note: '98% of judged', alert: false },
  decorators: [(story) => ({ ...story(), moduleMetadata: { imports: [TileGrid] } })],
};
export default meta;

type Story = StoryObj<StatTile>;

export const Figure: Story = {};

/** A count of problems above zero: the figure in the danger colour. */
export const Alert: Story = { args: { label: 'Not as scheduled', value: 7, alert: true } };

export const Grid: Story = {
  render: () => ({
    template: `<app-tile-grid>
      <app-stat-tile icon="trips" label="Scheduled" value="4161" note="4049 judged · 7 not recorded" />
      <app-stat-tile icon="stopTimes" tone="green" label="Run in full" value="3971" note="98% of judged" />
      <app-stat-tile icon="tripAnomalies" label="Lost" value="3" note="0.1% of judged" [alert]="true" />
      <app-stat-tile icon="fleet" tone="violet" label="Buses" value="211, 486" note="the bus changed during the day" />
    </app-tile-grid>`,
  }),
};
