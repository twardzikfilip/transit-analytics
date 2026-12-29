import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { GtfsFeed, GtfsImportResult } from '../../core/models/models';

export const GtfsImportActions = createActionGroup({
  source: 'GTFS Import',
  events: {
    'Load Feeds': emptyProps(),
    'Load Feeds Success': props<{ feeds: GtfsFeed[] }>(),
    'Load Feeds Failure': props<{ error: string }>(),
    'Import Feed': props<{ feed: string }>(),
    'Import Feed Success': props<{ result: GtfsImportResult }>(),
    'Import Feed Failure': props<{ error: string }>(),
  },
});
