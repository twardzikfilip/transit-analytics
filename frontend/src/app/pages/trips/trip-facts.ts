import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TripRun, TripRunDetail } from '../../core/models/models';
import { phrasesText } from '../../shared/i18n/phrases';
import { formatDelay, localTime } from '../../shared/format/time';
import { departureDelayText } from '../brigades/brigade-format';
import { delaySummary, longestHalts, tripEvents } from './trip-layout';
import { t } from '../../core/i18n/t';

/** A trip's own page: /trips/{service day}/{brigade}/{trip id}. */
export function tripPage(serviceDay: string, brigade: string, tripId: string): string[] {
  return ['/trips', serviceDay, brigade, tripId];
}

function tripLink(r: TripRun): string[] {
  return tripPage(r.serviceDay, r.brigade, r.trip.tripId);
}

/**
 * What happened on a trip, in words: its delays, average speed, longest halts, the parts not run or not seen, the
 * stands and bus changes on the way, and links to its own page and its brigade's day.
 */
@Component({
  selector: 'app-trip-facts',
  imports: [RouterLink],
  templateUrl: './trip-facts.html',
  styleUrl: './trip-facts.scss',
})
export class TripFacts {
  readonly run = input.required<TripRun>();
  /** The trip in detail, for its halts; undefined or null while it isn't there. */
  readonly detail = input<TripRunDetail | null | undefined>(null);
  /** Whether to link to the brigade's day (not on that page itself). */
  readonly brigadeLink = input(true);
  /** Whether to link to the trip's own page (not on that page itself). */
  readonly pageLink = input(false);

  protected readonly t = t;
  protected readonly time = localTime;
  protected readonly delayText = departureDelayText;
  protected readonly delaySummary = delaySummary;
  protected readonly events = tripEvents;
  protected readonly halts = longestHalts;
  protected readonly minutes = formatDelay;
  protected readonly phrasesText = phrasesText;
  protected readonly tripLink = tripLink;
}
