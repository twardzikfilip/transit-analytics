import type { Meta, StoryObj } from '@storybook/angular-vite';
import { Icon } from './icon';
import { ICONS, IconName } from './icons';

const meta: Meta<Icon> = {
  title: 'Building blocks/Icon',
  component: Icon,
  args: { name: 'home' },
  argTypes: { name: { control: 'select', options: Object.keys(ICONS) } },
};
export default meta;

type Story = StoryObj<Icon>;

export const One: Story = {};

/** Every icon of the app (Bootstrap Icons, filled), at the text's size. */
export const All: Story = {
  render: () => ({
    props: { names: Object.keys(ICONS) as IconName[] },
    template: `<div style="display: grid; grid-template-columns: repeat(auto-fill, 8rem); gap: 0.75rem; font-size: 1.4rem">
      @for (n of names; track n) {
        <span style="display: flex; align-items: center; gap: 0.5rem"><app-icon [name]="n" /><small style="font-size: 0.75rem">{{ n }}</small></span>
      }
    </div>`,
  }),
};
