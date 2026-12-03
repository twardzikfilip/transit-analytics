import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { storyProviders } from '../../testing/story-providers';
import { Login } from './login';

const auth = (loading: boolean) => ({ auth: { session: null, loading, error: null } });

const meta: Meta<Login> = {
  title: 'Pages/Login',
  component: Login,
  parameters: { layout: 'fullscreen' },
  decorators: [applicationConfig({ providers: storyProviders({ state: auth(false) }) })],
};
export default meta;

type Story = StoryObj<Login>;

export const Form: Story = {};
export const SigningIn: Story = {
  decorators: [applicationConfig({ providers: storyProviders({ state: auth(true) }) })],
};
