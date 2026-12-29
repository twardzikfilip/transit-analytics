import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  CityRailProposal,
  CityRailReport,
  ProposalVariant,
  RailBusComparison,
} from '../../core/models/models';

export const CityRailActions = createActionGroup({
  source: 'City rail',
  events: {
    Load: emptyProps(),
    'Load Success': props<{ report: CityRailReport }>(),
    'Load Failure': props<{ error: string }>(),
    'Load Comparison': emptyProps(),
    'Load Comparison Success': props<{ comparison: RailBusComparison }>(),
    'Load Comparison Failure': props<{ error: string }>(),
    'Load Proposal': emptyProps(),
    'Load Proposal Success': props<{ proposal: CityRailProposal }>(),
    'Load Proposal Failure': props<{ error: string }>(),
    'Load Variant': props<{ solution: string; frequency: string }>(),
    'Load Variant Success': props<{ solution: string; variant: ProposalVariant }>(),
    'Load Variant Failure': props<{ error: string }>(),
  },
});
