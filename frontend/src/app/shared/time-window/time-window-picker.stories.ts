import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { storyProviders } from '../../testing/story-providers';
import { TimeWindowPicker } from './time-window-picker';

const meta: Meta<TimeWindowPicker> = {
  title: 'Building blocks/Time window',
  component: TimeWindowPicker,
  decorators: [applicationConfig({ providers: storyProviders({ query: { range: '24h' } }) })],
  args: {
    defaultPreset: '24h',
    agencies: [
      { name: 'BKM', vehicles: 262 },
      { name: 'TUROSN', vehicles: 3 },
      { name: 'WSCHODEXPRESS', vehicles: 31 },
    ],
  },
};
export default meta;

type Story = StoryObj<TimeWindowPicker>;

export const WithOperators: Story = {};
export const WithoutOperators: Story = { args: { agencies: null } };

/** A custom window in the URL: no preset chosen. */
export const CustomWindow: Story = {
  decorators: [
    applicationConfig({
      providers: storyProviders({ query: { from: '2026-11-16T05:00', to: '2026-11-16T17:00' } }),
    }),
  ],
};
