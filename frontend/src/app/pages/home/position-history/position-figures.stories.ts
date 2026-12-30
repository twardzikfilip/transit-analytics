import type { Meta, StoryObj } from '@storybook/angular-vite';
import { applicationConfig } from '@storybook/angular-vite';
import { stateAfter } from '../../../testing/page-testing';
import { storyProviders } from '../../../testing/story-providers';
import { PositionHistoryActions } from '../../../store/position-history/position-history.actions';
import { positionHistoryFeature } from '../../../store/position-history/position-history.reducer';
import { PositionFigures } from './position-figures';

const from = '2026-11-16T02:20:00Z';
const to = '2026-11-16T12:00:00Z';

const meta: Meta<PositionFigures> = {
  title: 'Pages/Dashboard figures',
  component: PositionFigures,
  decorators: [
    applicationConfig({
      providers: storyProviders({
        query: { mapRoute: ['2', '10'], mapAgency: 'BKM' },
        state: stateAfter(
          positionHistoryFeature,
          PositionHistoryActions.loadTodaySuccess({
            today: { day: '2026-11-16', from, end: '2026-11-16T23:14:00Z' },
          }),
          PositionHistoryActions.loadFleetSuccess({
            series: {
              from,
              to,
              stepSeconds: 60,
              route: null,
              points: [],
              summary: {
                samples: 1500,
                vehicles: 230,
                peakVehicles: 210,
                latestVehicles: 158,
                latestPoll: to,
                meanDelaySeconds: 44,
                first: from,
                last: to,
              },
            },
          }),
        ),
      }),
    }),
  ],
};
export default meta;

export const Today: StoryObj<PositionFigures> = {};
