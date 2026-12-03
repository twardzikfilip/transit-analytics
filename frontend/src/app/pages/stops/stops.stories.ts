import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { Stop } from '../../core/models/models';
import { StopsActions } from '../../store/stops/stops.actions';
import { stopsFeature } from '../../store/stops/stops.reducer';
import { stateAfter } from '../../testing/page-testing';
import { storyProviders } from '../../testing/story-providers';
import { Stops } from './stops';

const stop = (id: number, name: string, zoneId = '1', feed = 'bialystok'): Stop =>
  ({
    id,
    feed,
    gtfsId: `${id}`,
    code: `${id}`,
    name,
    zoneId,
    latitude: 53.13,
    longitude: 23.16,
  }) as Stop;

const STOPS = [
  stop(497, '1000-lecia PP/Bitwy Białostockiej'),
  stop(500, '1000-lecia PP/Gen. Maczka NŻ'),
  stop(898, '11 Listopada/Kampus UwB'),
  stop(1201, 'Kulikówka', '2', 'wschodexpress'),
];

const meta: Meta<Stops> = {
  title: 'Pages/Stops',
  component: Stops,
  decorators: [
    applicationConfig({
      providers: storyProviders({
        state: stateAfter(
          stopsFeature,
          StopsActions.loadSuccess({
            result: {
              content: STOPS,
              page: { number: 0, size: 50, totalElements: 1083, totalPages: 22 },
            },
          }),
        ),
      }),
    }),
  ],
};
export default meta;

type Story = StoryObj<Stops>;

export const List: Story = {};

export const Loading: Story = {
  decorators: [
    applicationConfig({
      providers: storyProviders({
        state: stateAfter(
          stopsFeature,
          StopsActions.load({ query: { page: 0, size: 50, filters: {} } }),
        ),
      }),
    }),
  ],
};

export const NothingFound: Story = {
  decorators: [
    applicationConfig({
      providers: storyProviders({
        query: { q: 'xyz' },
        state: stateAfter(
          stopsFeature,
          StopsActions.loadSuccess({
            result: { content: [], page: { number: 0, size: 50, totalElements: 0, totalPages: 0 } },
          }),
        ),
      }),
    }),
  ],
};
