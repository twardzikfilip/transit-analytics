import type { Meta, StoryObj } from '@storybook/angular-vite';
import { HourChart, HourSeries } from './hour-chart';

const hours = Array.from({ length: 19 }, (_, i) => 5 + i);
const lanes: HourSeries = {
  label: 'On bus lanes',
  color: 'var(--chart-line)',
  points: hours.map((x) => ({ x, y: 22 - Math.abs(x - 12) * 0.4 })),
};
const elsewhere: HourSeries = {
  label: 'Elsewhere',
  color: 'var(--chart-series-2)',
  points: hours.map((x) => ({ x, y: 19 - Math.abs(x - 15) * 0.3 })),
};

const meta: Meta<HourChart> = {
  title: 'Charts/Hour chart',
  component: HourChart,
  args: { series: [lanes, elsewhere], from: 5, to: 24, unit: 'km/h', label: 'Speed by hour' },
};
export default meta;

type Story = StoryObj<HourChart>;

export const TwoSeries: Story = {};

/** A range (shortest–longest) behind a line, and a reference value. */
export const BandAndReference: Story = {
  args: {
    series: [{ ...lanes, label: 'Median' }],
    band: {
      label: 'Shortest–longest',
      color: 'var(--chart-line)',
      points: hours.map((x) => ({
        x,
        lo: 18 - Math.abs(x - 12) * 0.4,
        hi: 26 - Math.abs(x - 12) * 0.3,
      })),
    },
    refs: [{ label: 'Scheduled', value: 21 }],
    unit: 'min',
    label: 'Travel time by hour',
  },
};

export const NoData: Story = { args: { series: [], empty: 'No runs recorded.' } };
