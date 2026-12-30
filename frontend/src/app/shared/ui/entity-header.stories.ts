import type { Meta, StoryObj } from '@storybook/angular-vite';
import { EntityHeader } from './entity-header';

const meta: Meta<EntityHeader> = {
  title: 'Building blocks/Entity header',
  component: EntityHeader,
  args: {
    badge: '103',
    color: 'var(--line-suburban)',
    heading: 'Piastowska ⇄ Choroszcz/Cmentarz',
    subtitle: 'Suburban line',
    logo: '/images/operators/kzk.png',
    logoName: 'KZK',
  },
};
export default meta;

type Story = StoryObj<EntityHeader>;

export const Route: Story = {};

export const Bus: Story = {
  args: {
    badge: '230',
    color: 'var(--primary)',
    heading: 'Solaris Urbino 12',
    subtitle: 'BKM · 82.5 h in service on 6 days',
    logo: null,
  },
};
