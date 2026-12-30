import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Loading } from './loading';

const meta: Meta<Loading> = {
  title: 'Building blocks/Loading',
  component: Loading,
  args: { kind: 'table', count: 5, height: '', label: 'Loading stops' },
  argTypes: {
    kind: {
      control: 'select',
      options: ['tiles', 'chart', 'map', 'table', 'lines', 'chips', 'card'],
    },
  },
};
export default meta;

type Story = StoryObj<Loading>;

export const Table: Story = {};
export const Tiles: Story = { args: { kind: 'tiles' } };
export const Chart: Story = { args: { kind: 'chart', height: '160px' } };
export const Map: Story = { args: { kind: 'map', height: '240px' } };
export const Lines: Story = { args: { kind: 'lines', count: 3 } };
export const Chips: Story = { args: { kind: 'chips', count: 24 } };
export const Card: Story = { args: { kind: 'card', height: '160px' } };
