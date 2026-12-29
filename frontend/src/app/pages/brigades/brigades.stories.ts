import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { BrigadesActions } from '../../store/brigades/brigades.actions';
import { brigadesFeature } from '../../store/brigades/brigades.reducer';
import { stateAfter } from '../../testing/page-testing';
import { storyProviders } from '../../testing/story-providers';
import { BrigadesPage } from './brigades';

const brigades = ['1', '2', '3', '16', '103'].flatMap((route) =>
  Array.from({ length: 6 }, (_, i) => ({
    brigade: `${route.padStart(3, '0')}-0${i + 1}`,
    routes: [route],
  })),
);

const meta: Meta<BrigadesPage> = {
  title: 'Pages/Brigades',
  component: BrigadesPage,
  decorators: [
    applicationConfig({
      providers: storyProviders({
        state: stateAfter(
          brigadesFeature,
          BrigadesActions.loadListSuccess({
            list: {
              agency: 'BKM',
              agencies: [
                { id: 'BKM', name: 'BKM' },
                { id: 'wschodexpress', name: 'Wschód Express' },
              ],
              brigades,
            },
          }),
        ),
      }),
    }),
  ],
};
export default meta;

type Story = StoryObj<BrigadesPage>;

/** Every brigade, a row per line; choosing one opens its day. */
export const List: Story = {};
