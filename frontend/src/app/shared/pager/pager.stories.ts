import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Pager } from './pager';

const meta: Meta<Pager> = {
  title: 'Building blocks/Pager',
  component: Pager,
  args: {
    page: { number: 1, size: 50, totalElements: 1083, totalPages: 22 },
    noun: 'pager.stops',
  },
};
export default meta;

type Story = StoryObj<Pager>;

export const ManyPages: Story = {};
/** One page: only the count. */
export const OnePage: Story = {
  args: { page: { number: 0, size: 50, totalElements: 12, totalPages: 1 } },
};
