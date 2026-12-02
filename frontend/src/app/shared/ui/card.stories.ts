import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Card } from './card';

const meta: Meta<Card> = {
  title: 'Building blocks/Card',
  component: Card,
  args: {
    heading: 'Buses in peak hours',
    intro: 'How many buses pass each stretch between stops, both directions together.',
    flush: false,
  },
  render: (args) => ({
    props: args,
    template: `<app-card [heading]="heading" [intro]="intro" [flush]="flush">
      <p style="margin: 0">The card's content: a chart, a table or a map.</p>
    </app-card>`,
  }),
};
export default meta;

type Story = StoryObj<Card>;

export const WithHeading: Story = {};

export const Plain: Story = { args: { heading: '', intro: '' } };

/** Content runs to the card's edges (a map, a table); the heading keeps its padding. */
export const Flush: Story = {
  args: { flush: true },
  render: (args) => ({
    props: args,
    template: `<app-card [heading]="heading" [intro]="intro" flush>
      <div style="height: 160px; background: var(--hover)"></div>
    </app-card>`,
  }),
};

export const WithActions: Story = {
  render: (args) => ({
    props: args,
    template: `<app-card [heading]="heading">
      <a card-actions href="#">See all</a>
      <p style="margin: 0">A heading with a link on its right.</p>
    </app-card>`,
  }),
};

export const LongText: Story = {
  args: {
    heading:
      'A heading long enough to wrap onto a second line on a narrow screen, as some translations are',
    intro:
      'An intro of several sentences. Pages explain what a section shows and how it is measured here, so it can run long. It wraps within the card.',
  },
};
