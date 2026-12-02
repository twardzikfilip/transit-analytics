import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { signedIn } from '../../testing/page-testing';
import { storyProviders } from '../../testing/story-providers';
import { Shell } from './shell';

/** The frame of every page: the sidebar, the header with the page's title and the menu. */
const meta: Meta<Shell> = {
  title: 'Layout/Shell',
  component: Shell,
  parameters: { layout: 'fullscreen' },
  decorators: [applicationConfig({ providers: storyProviders({ state: signedIn('ADMIN') }) })],
};
export default meta;

type Story = StoryObj<Shell>;

export const Admin: Story = {};

export const Guest: Story = {
  decorators: [applicationConfig({ providers: storyProviders({ state: signedIn('GUEST') }) })],
};

/** A phone: the sidebar hidden until the header's button shows it. */
export const Phone: Story = { globals: { viewport: { value: 'mobile1' } } };
