import { of, Subject, throwError } from 'rxjs';
import { TripRunApi } from '../../core/api/api.services';
import { TripRunDetail } from '../../core/models/models';
import { PageBack } from '../../core/title/page-back';
import { renderPage, text, useSvgMaps } from '../../testing/page-testing';
import { testTripDetail } from '../../testing/trip-testing';
import { TripPage } from './trip-page';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

const PATH = { day: '2026-11-23', brigade: '103-05', trip: 't1' };

describe('TripPage', () => {
  it('shows one trip from its address: what it is, its charts, its map and what happened', () => {
    useSvgMaps();
    const trip = vi.fn(() => of(testTripDetail()));
    const { el } = renderPage(
      TripPage,
      {},
      {},
      [{ provide: TripRunApi, useValue: { trip } }],
      PATH,
    );
    expect(trip).toHaveBeenCalledWith('2026-11-23', '103-05', 't1');
    expect(text(el.querySelector('h3'))).toBe('→ Choroszcz');
    expect(text(el.querySelector('.header'))).toContain('Brigade 103-05');
    expect(el.querySelector('app-trip-detail')).not.toBeNull();
    expect(
      el.querySelector('app-trip-map .leaflet-map'),
      'the map is shown at first',
    ).not.toBeNull();
    expect(text(el.querySelector('.facts .halts'))).toContain('Lipowa 0:45');
    expect(el.querySelector('.facts a.page-link'), 'no link to this very page').toBeNull();
    expect(el.querySelector('.facts a.brigade-link')!.getAttribute('href')).toBe(
      '/brigades/103-05?date=2026-11-23',
    );
  });

  it('hides the map with ?map=0', () => {
    useSvgMaps();
    const { el } = renderPage(
      TripPage,
      {},
      { map: '0' },
      [{ provide: TripRunApi, useValue: { trip: () => of(testTripDetail()) } }],
      PATH,
    );
    expect(el.querySelector('app-trip-map')).toBeNull();
    expect(el.querySelector('.map-button')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows a loading bar while it loads, and nothing after a failure (a toast says why)', () => {
    const answer = new Subject<TripRunDetail>();
    const { el, render } = renderPage(
      TripPage,
      {},
      {},
      [{ provide: TripRunApi, useValue: { trip: () => answer } }],
      PATH,
    );
    expect(el.querySelector('app-loading')).not.toBeNull();
    answer.error(new Error('500'));
    render();
    expect(el.querySelector('app-loading')).toBeNull();
    expect(el.querySelector('app-card')).toBeNull();
  });

  it("goes back to the brigade's day with the trip open there", () => {
    const { render } = renderPage(
      TripPage,
      {},
      {},
      [{ provide: TripRunApi, useValue: { trip: () => throwError(() => new Error('500')) } }],
      PATH,
    );
    render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(PageBack).link()!.go();
    expect(navigate).toHaveBeenCalledWith(['/brigades', '103-05'], {
      queryParams: { date: '2026-11-23', trip: 't1@2026-11-23' },
    });
  });
});
