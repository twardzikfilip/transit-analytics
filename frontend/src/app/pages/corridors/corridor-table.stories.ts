import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { Corridor } from '../../core/models/models';
import { storyProviders } from '../../testing/story-providers';
import { CorridorTable } from './corridor-table';

const corridor = (
  from: string,
  to: string,
  buses: number,
  km: number,
  oneWay = false,
): Corridor => ({
  from,
  to,
  stops: [from, 'Lipowa', 'Rynek Kościuszki', to],
  routes: ['1', '2', '4', '103'],
  throughRoutes: ['1', '2'],
  km,
  buses,
  oneWay,
  peakIntervalMin: 2.7,
  offPeakIntervalMin: 3.4,
  peakCv: 0.86,
  offPeakCv: 0.41,
});

const meta: Meta<CorridorTable> = {
  title: 'Pages/Corridors/Corridor table',
  component: CorridorTable,
  decorators: [applicationConfig({ providers: storyProviders() })],
  args: {
    corridors: [
      corridor('Hetmańska/Gen. Fieldorfa „Nila”', 'Kolejowa/Dworzec PKP', 735, 3.2),
      corridor('Kolejowa/Dworzec PKP', 'Hetmańska/Promienna', 708, 2.9, true),
      corridor('al. Piłsudskiego/Rzeka Biała', 'Zwycięstwa/Prowiantowa', 693, 2.9),
    ],
    loading: false,
  },
};
export default meta;

type Story = StoryObj<CorridorTable>;

/** The busiest first; sort by any column with a header button. */
export const Busiest: Story = {};
export const Loading: Story = { args: { corridors: [], loading: true } };
export const None: Story = { args: { corridors: [] } };
