import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { UsersActions } from '../../store/users/users.actions';
import { usersFeature } from '../../store/users/users.reducer';
import { signedIn, stateAfter } from '../../testing/page-testing';
import { storyProviders } from '../../testing/story-providers';
import { Users } from './users';

const meta: Meta<Users> = {
  title: 'Pages/Users',
  component: Users,
  decorators: [
    applicationConfig({
      providers: storyProviders({
        state: {
          ...signedIn('ADMIN'),
          ...stateAfter(
            usersFeature,
            UsersActions.loadSuccess({
              users: [
                { username: 'ann', role: 'ADMIN', createdAt: '2026-11-16T13:42:00Z' },
                { username: 'guest', role: 'GUEST', createdAt: '2026-11-16T13:42:00Z' },
                { username: 'kmkm01', role: 'GUEST', createdAt: '2026-11-28T18:12:00Z' },
              ],
            }),
          ),
        },
      }),
    }),
  ],
};
export default meta;

type Story = StoryObj<Users>;

/** Every user; no delete button for yourself (ann). */
export const List: Story = {};
