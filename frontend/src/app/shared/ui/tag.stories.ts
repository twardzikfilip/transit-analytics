import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Tag } from './tag';

const meta: Meta<Tag> = {
  title: 'Building blocks/Tag',
  component: Tag,
  args: { tone: 'plain', wrap: false },
  argTypes: {
    tone: { control: 'select', options: ['plain', 'warning', 'danger', 'depot', 'accent'] },
  },
  render: (args) => ({
    props: args,
    template: `<app-tag [tone]="tone" [wrap]="wrap">Bus changed</app-tag>`,
  }),
};
export default meta;

type Story = StoryObj<Tag>;

export const Plain: Story = {};
export const Warning: Story = { args: { tone: 'warning' } };
export const Danger: Story = { args: { tone: 'danger' } };
export const Depot: Story = { args: { tone: 'depot' } };

export const AllTones: Story = {
  render: () => ({
    template: `<div style="display: flex; gap: 0.5rem">
      <app-tag>Upcoming</app-tag>
      <app-tag tone="warning">3 days left</app-tag>
      <app-tag tone="danger">Ended</app-tag>
      <app-tag tone="depot">Depot run</app-tag>
      <app-tag tone="accent">Unserved</app-tag>
    </div>`,
  }),
};

/** In a narrow column a long label wraps instead of spilling out. */
export const Wrapping: Story = {
  args: { wrap: true },
  render: (args) => ({
    props: args,
    template: `<div style="width: 9rem"><app-tag [wrap]="wrap">Old bus stood 34 min, then went silent</app-tag></div>`,
  }),
};
