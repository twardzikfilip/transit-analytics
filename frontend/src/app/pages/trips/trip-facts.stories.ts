import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { storyProviders } from '../../testing/story-providers';
import { testTripDetail, testTripRun } from '../../testing/trip-testing';
import { TripFacts } from './trip-facts';

const meta: Meta<TripFacts> = {
  title: 'Pages/Trip/Trip facts',
  component: TripFacts,
  decorators: [applicationConfig({ providers: storyProviders() })],
  args: { run: testTripRun(), detail: testTripDetail() },
};
export default meta;

type Story = StoryObj<TripFacts>;

/** In the list of trips: with links to the trip's own page and its brigade's day. */
export const InTheList: Story = { args: { pageLink: true } };

/** On a brigade's day, before the detail is in: no halts yet, and no link to the day itself. */
export const OnABrigadesDay: Story = {
  args: { pageLink: true, brigadeLink: false, detail: null },
};
