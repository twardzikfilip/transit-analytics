import type { Meta, StoryObj } from '@storybook/angular-vite';
import { MatButton } from '@angular/material/button';
import { SectionHeader } from './section-header';

const meta: Meta<SectionHeader> = {
  title: 'Building blocks/Section header',
  component: SectionHeader,
  args: { heading: 'Lines by delay', note: 'Lines with at least 50 reports today', level: 2 },
};
export default meta;

type Story = StoryObj<SectionHeader>;

export const Plain: Story = {};

export const WithAction: Story = {
  render: () => ({
    moduleMetadata: { imports: [MatButton] },
    template: `<app-section-header heading="Vehicles and delay" note="Every minute, all lines">
      <button matButton="outlined" section-actions>Show as a table</button>
    </app-section-header>`,
  }),
};
