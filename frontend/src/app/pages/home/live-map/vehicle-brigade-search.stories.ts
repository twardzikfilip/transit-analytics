import type { Meta, StoryObj } from '@storybook/angular-vite';
import { LivePosition } from '../../../core/models/models';
import { VehicleBrigadeSearch } from './vehicle-brigade-search';

const bus = (vehicleNumber: string, routeName: string, brigade: string): LivePosition => ({
  vehicleId: 1,
  vehicleNumber,
  type: 'BUS',
  agency: 'BKM',
  model: 'Solaris Urbino 12',
  routeName,
  brigade,
  headsign: null,
  latitude: 53.13,
  longitude: 23.16,
  bearing: null,
  delaySeconds: 0,
  timestamp: null,
  upcomingStops: [],
  subtype: 'urban',
});

const meta: Meta<VehicleBrigadeSearch> = {
  title: 'Dashboard/Vehicle or brigade search',
  component: VehicleBrigadeSearch,
  args: {
    positions: [
      bus('230', '103', '103-05'),
      bus('1030', '10', '010-02'),
      bus('512', '2', '002-01'),
    ],
    chosen: null,
  },
};
export default meta;

type Story = StoryObj<VehicleBrigadeSearch>;

/** Empty: typing suggests the vehicles and brigades on the map now. */
export const Empty: Story = {};

/** A brigade chosen: the field shows it, with a button to clear it. */
export const Chosen: Story = { args: { chosen: { kind: 'brigade', id: '103-05' } } };
