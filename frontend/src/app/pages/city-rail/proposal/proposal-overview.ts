import { Component, computed, inject } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { t } from '../../../core/i18n/t';
import { LocalDatePipe, LocalNumberPipe } from '../../../shared/i18n/locale-pipes';
import { VARIANT_COLORS } from '../../../shared/palette';
import { Loading } from '../../../shared/ui/loading';
import { cityRailFeature } from '../../../store/city-rail/city-rail.reducer';
import { MapLine, MapStation, ProposalMap } from './proposal-map';
import { NEW_STATION_COLOR } from '../../../shared/palette';
import { Card, Legend, LegendItem, Tag } from '../../../shared/ui';

/**
 * Proposal no. 1, its overview: the five railways on the map (the one to Henrykowo, unused today, dashed) with their
 * stations; then each railway's stations, what every timetable keeps to, and the two solutions.
 */
@Component({
  selector: 'app-proposal-overview',
  imports: [
    LocalDatePipe,
    LocalNumberPipe,
    ProposalMap,
    RouterLink,
    Loading,
    Legend,
    LegendItem,
    Card,
    Tag,
    MatTableModule,
  ],
  templateUrl: './proposal-overview.html',
  styleUrl: './proposal-pages.scss',
})
export class ProposalOverview {
  protected readonly t = t;
  protected readonly newColor = NEW_STATION_COLOR;
  private readonly store = inject(Store);
  protected readonly proposal = this.store.selectSignal(cityRailFeature.selectProposal);
  protected readonly loading = this.store.selectSignal(cityRailFeature.selectProposalLoading);
  private readonly report = this.store.selectSignal(cityRailFeature.selectReport);
  protected readonly railways = computed(() => this.report()?.railways ?? []);

  /** The railways, each in its colour, named from Białystok to its end. */
  protected readonly corridors = computed(() =>
    (this.proposal()?.corridors ?? []).map((c, i) => {
      const stations = c.stations;
      return {
        ...c,
        color: VARIANT_COLORS[i % VARIANT_COLORS.length],
        name: `${stations[0].name} – ${stations[stations.length - 1].name}`,
        km: stations[stations.length - 1].km,
        fresh: stations.filter((s) => s.kind === 'new').length,
        // Between the stations the city trains call at.
        spacing:
          stations[stations.length - 1].km /
          Math.max(1, stations.filter((s) => s.kind !== 'passed').length - 1),
      };
    }),
  );

  protected readonly routes = computed<MapLine[]>(() =>
    this.corridors().map((c) => ({
      id: c.id,
      color: c.color,
      points: c.points,
      name: t('cityRail.proposal.corridorName', { name: c.name, ref: c.ref }),
      badges: [],
      dashed: !c.served,
    })),
  );

  /** Every station once (Białystok and Zielone Wzgórza are on several railways). */
  protected readonly stations = computed<MapStation[]>(() => {
    const all = new Map<string, MapStation>();
    for (const c of this.proposal()?.corridors ?? [])
      for (const s of c.stations) all.set(s.name, s);
    return [...all.values()];
  });

  /** The rules, for the text. */
  protected readonly rules = computed(() => this.proposal()?.rules);

  /** The railways' stations, one row each, a railway's first station marked to head its rows. */
  protected readonly networkRows = computed(() =>
    this.corridors().flatMap((corridor) =>
      corridor.stations.map((station, i) => ({ corridor, station, first: i === 0 })),
    ),
  );
  protected readonly networkColumns = ['railway', 'station', 'km', 'kind'];
}
