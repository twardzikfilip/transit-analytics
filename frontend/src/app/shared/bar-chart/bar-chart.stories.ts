import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Bar, BarChart } from './bar-chart';

const bars: Bar[] = Array.from({ length: 24 }, (_, i) => ({
  key: 200 + i,
  label: String(200 + i),
  value: Math.round((110 - i * 4.2 + (i % 3) * 3) * 10) / 10,
  title: `Bus ${200 + i}`,
  detail: `${Math.round(110 - i * 4.2)} h in service`,
  marked: i === 5,
}));

const meta: Meta<BarChart> = {
  title: 'Charts/Bar chart',
  component: BarChart,
  args: { bars, label: 'Hours in service per bus', selectable: true, selected: null },
};
export default meta;

type Story = StoryObj<BarChart>;

export const HoursPerBus: Story = {};
export const OneChosen: Story = { args: { selected: 203 } };
export const Empty: Story = { args: { bars: [] } };
