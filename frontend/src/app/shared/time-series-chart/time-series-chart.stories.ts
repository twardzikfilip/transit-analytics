import type { Meta, StoryObj } from '@storybook/angular-vite';
import { TimeSeriesChart } from './time-series-chart';

const from = Date.UTC(2026, 10, 16, 0, 0);
const step = 15 * 60_000;
const points = Array.from({ length: 96 }, (_, i) => ({
  time: from + i * step,
  value: Math.round(Math.max(0, 230 * Math.sin((Math.PI * (i - 20)) / 76))),
}));

const meta: Meta<TimeSeriesChart> = {
  title: 'Charts/Time series',
  component: TimeSeriesChart,
  args: {
    points,
    from,
    to: from + 96 * step,
    stepMs: step,
    unit: 'vehicles',
    label: 'Vehicles running over the day',
    loading: false,
  },
};
export default meta;

type Story = StoryObj<TimeSeriesChart>;

export const VehiclesRunning: Story = {};
/** Newer data loading over the shown one. */
export const Reloading: Story = { args: { loading: true } };
