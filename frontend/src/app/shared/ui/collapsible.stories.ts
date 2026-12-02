import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Collapsible } from './collapsible';

const meta: Meta<Collapsible> = {
  title: 'Building blocks/Collapsible',
  component: Collapsible,
  args: { title: 'How this is calculated', expanded: false, framed: true },
  render: (args) => ({
    props: args,
    template: `<app-collapsible [title]="title" [expanded]="expanded" [framed]="framed">
      <ul>
        <li>A stretch is a pair of consecutive stops.</li>
        <li>Delay gained is the change in delay between them.</li>
      </ul>
    </app-collapsible>`,
  }),
};
export default meta;

type Story = StoryObj<Collapsible>;

/** A section of its own, at a page's foot. */
export const Framed: Story = {};
export const Open: Story = { args: { expanded: true } };
/** Inside a card ("Show as a table"). */
export const InACard: Story = { args: { framed: false, title: 'Show as a table' } };
