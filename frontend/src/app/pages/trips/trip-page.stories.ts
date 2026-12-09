import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { of } from 'rxjs';
import { TripRunApi } from '../../core/api/api.services';
import { storyProviders } from '../../testing/story-providers';
import { testTripDetail } from '../../testing/trip-testing';
import { TripPage } from './trip-page';

const meta: Meta<TripPage> = {
  title: 'Pages/Trip',
  component: TripPage,
  decorators: [
    applicationConfig({
      providers: [
        ...storyProviders({ path: { day: '2026-11-23', brigade: '103-05', trip: 't1' } }),
        { provide: TripRunApi, useValue: { trip: () => of(testTripDetail()) } },
      ],
    }),
  ],
};
export default meta;

type Story = StoryObj<TripPage>;

/** One trip on its own page: its delay and speed, its map and what happened. */
export const Trip: Story = {};
