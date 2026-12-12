import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { APP_VERSION } from '../../core/version';
import { GtfsImportActions } from '../../store/gtfs-import/gtfs-import.actions';
import { gtfsImportFeature } from '../../store/gtfs-import/gtfs-import.reducer';
import { VersionsActions } from '../../store/versions/versions.actions';
import { versionsFeature } from '../../store/versions/versions.reducer';
import { signedIn, stateAfter } from '../../testing/page-testing';
import { storyProviders } from '../../testing/story-providers';
import { Settings } from './settings';

const feeds = [
  {
    key: 'bialystok',
    name: null,
    source: 'https://example.org/gtfs.zip',
    last: { fingerprint: 'f', importedAt: '2026-11-16T10:00:00Z', downloadedBytes: 1 },
  },
  { key: 'rail', name: 'Trains', source: 'https://example.org/rail.zip', last: null },
];

const state = (role: 'ADMIN' | 'GUEST') => ({
  ...signedIn(role),
  ...stateAfter(
    versionsFeature,
    VersionsActions.loadSuccess({
      versions: {
        backend: { version: APP_VERSION, released: '2026-11-29' },
        recorder: { version: '1.0.3', released: '2026-11-20' },
      },
    }),
  ),
  ...stateAfter(gtfsImportFeature, GtfsImportActions.loadFeedsSuccess({ feeds })),
});

const meta: Meta<Settings> = {
  title: 'Pages/Settings',
  component: Settings,
  decorators: [applicationConfig({ providers: storyProviders({ state: state('ADMIN') }) })],
};
export default meta;

type Story = StoryObj<Settings>;

/** An admin: the timetable import too. */
export const Admin: Story = {};
export const Guest: Story = {
  decorators: [applicationConfig({ providers: storyProviders({ state: state('GUEST') }) })],
};
