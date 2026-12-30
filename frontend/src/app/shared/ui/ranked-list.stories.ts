import type { Meta, StoryObj } from '@storybook/angular-vite';
import { RankedItem, RankedList } from './ranked-list';

const meta: Meta<RankedList> = {
  title: 'Building blocks/Ranked list',
  component: RankedList,
  decorators: [(story) => ({ ...story(), moduleMetadata: { imports: [RankedItem] } })],
};
export default meta;

type Story = StoryObj<RankedList>;

/** Each value with a bar of its size. */
export const WithBars: Story = {
  render: () => ({
    template: `<app-ranked-list style="max-width: 24rem">
      <app-ranked-item value="4:10" [share]="1"><span class="route-badge">103</span></app-ranked-item>
      <app-ranked-item value="3:05" [share]="0.74"><span class="route-badge">10</span></app-ranked-item>
      <app-ranked-item value="1:40" [share]="0.4"><span class="route-badge">2</span></app-ranked-item>
    </app-ranked-list>`,
  }),
};

export const ValuesOnly: Story = {
  render: () => ({
    template: `<app-ranked-list style="max-width: 24rem">
      <app-ranked-item value="48 s">Dworzec PKP</app-ranked-item>
      <app-ranked-item value="41 s">Rynek Kościuszki</app-ranked-item>
    </app-ranked-list>`,
  }),
};
