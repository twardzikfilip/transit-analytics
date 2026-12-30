import { provideEffects } from '@ngrx/effects';
import { provideState } from '@ngrx/store';
import * as fleetEffects from '../../store/fleet/fleet.effects';
import { fleetFeature } from '../../store/fleet/fleet.reducer';
import { inject } from '@angular/core';
import { Route, Router, Routes, UrlSegment } from '@angular/router';
import { Fleet } from './fleet';
import { VehiclePage } from './vehicle';
import { openFormerQueryLink } from '../../shared/url-query';

/** Fleet overview and one bus's page, sharing the store slice loaded on first visit. */
export const FLEET_ROUTES: Routes = [
  {
    path: '',
    providers: [provideState(fleetFeature), provideEffects(fleetEffects)],
    children: [
      {
        path: '',
        title: 'titles.fleetOverview',
        component: Fleet,
        canActivate: [openFormerQueryLink('vehicle', ['/vehicles'])],
      },
      {
        path: ':id',
        // Only a number is a bus's id; anything else goes to the overview (no request for it).
        canMatch: [
          (_route: Route, segments: UrlSegment[]) =>
            /^\d+$/.test(segments[0]?.path ?? '') || inject(Router).createUrlTree(['/vehicles']),
        ],
        // With the bus's number once the page has it.
        title: 'titles.vehicleUnknown',
        component: VehiclePage,
      },
    ],
  },
];
