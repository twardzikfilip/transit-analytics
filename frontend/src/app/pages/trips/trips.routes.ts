import { Routes } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideState } from '@ngrx/store';
import * as tripRunsEffects from '../../store/trip-runs/trip-runs.effects';
import { tripRunsFeature } from '../../store/trip-runs/trip-runs.reducer';
import { Trips } from './trips';
import { TripPage } from './trip-page';

/** Trips, with its store slice, loaded on first visit, and one trip's own page. */
export const TRIPS_ROUTES: Routes = [
  {
    path: '',
    providers: [provideState(tripRunsFeature), provideEffects(tripRunsEffects)],
    component: Trips,
  },
  {
    path: ':day/:brigade/:trip',
    title: (route) => `titles.trip:${route.paramMap.get('brigade')}`,
    component: TripPage,
  },
];
