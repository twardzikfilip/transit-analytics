import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { DelayProfile } from '../../core/models/models';
import { storyProviders } from '../../testing/story-providers';
import { DelayProfileSection } from './delay-profile';

const SEGMENTS = 40;
const stops = ['Piastowska/Pętla', 'Piastowska/Towarowa', 'Rynek Kościuszki', 'Centralny Szpital'];
const stopAt = (i: number) => Math.round((i * (SEGMENTS - 1)) / (stops.length - 1));

const profile: DelayProfile = {
  route: '103',
  days: 60,
  first: '2026-11-01',
  last: '2026-12-30',
  segmentMeters: 50,
  bands: [
    { key: 'all', label: 'All day' },
    { key: 'pm-peak', label: 'Afternoon peak' },
  ],
  variants: [
    {
      direction: 0,
      shapeId: 'S1',
      headsign: stops[3],
      kind: 'main',
      firstStop: stops[0],
      lastStop: stops[3],
      km: 2,
      segments: Array.from({ length: SEGMENTS }, (_, i): [number, number][] => [
        [53.13, 23.14 + i * 0.00075],
        [53.13, 23.14 + (i + 1) * 0.00075],
      ]),
      // The last segments are hardly measured.
      runs: [1, 0.2].map((share) =>
        Array.from({ length: SEGMENTS }, (_, i) => (i > 37 ? 3 : Math.round(900 * share))),
      ),
      gain: [1, 1.8].map((k) =>
        Array.from({ length: SEGMENTS }, (_, i) =>
          stops.some((_s, n) => stopAt(n) === i) ? 14 * k : i > 14 && i < 19 ? 6 * k : -2.5,
        ),
      ),
      stops: stops.map((name, i) => ({
        name,
        lat: 53.13,
        lon: 23.14 + (stopAt(i) + 0.5) * 0.00075,
        segment: stopAt(i),
      })),
    },
  ],
};

const meta: Meta<DelayProfileSection> = {
  title: 'Pages/Routes/Where buses gain or lose delay',
  component: DelayProfileSection,
  decorators: [applicationConfig({ providers: storyProviders() })],
  args: { profile },
};
export default meta;

type Story = StoryObj<DelayProfileSection>;

/** Red at the stops and in a queue, slightly green between; hardly measured parts thin and dashed. */
export const EveryFiftyMetres: Story = {};
export const StopToStop: Story = {
  decorators: [
    applicationConfig({ providers: storyProviders({ query: { per: 'leg', part: 'pm-peak' } }) }),
  ],
};
export const NothingMeasured: Story = {
  args: { profile: { ...profile, days: 0, first: null, last: null, variants: [] } },
};
