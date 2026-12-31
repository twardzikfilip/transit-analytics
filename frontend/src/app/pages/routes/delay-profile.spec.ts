import { Component } from '@angular/core';
import { DelayProfile, DelayProfileVariant } from '../../core/models/models';
import { renderPage, useSvgMaps } from '../../testing/page-testing';
import { DELAY_FLOW, NEUTRAL_GREY, delayFlowColor } from '../../shared/palette';
import { DelayProfileSection, signedSeconds } from './delay-profile';
import { profileParts, worstParts } from './delay-profile-parts';

const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Eight segments in a row; stops at 0, 3 and 7. */
const variant = (over: Partial<DelayProfileVariant> = {}): DelayProfileVariant => ({
  direction: 0,
  shapeId: 'S1',
  headsign: 'Pętla',
  kind: 'main',
  firstStop: 'Centrum',
  lastStop: 'Pętla',
  km: 0.4,
  segments: Array.from({ length: 8 }, (_, i): [number, number][] => [
    [53.13, 23.16 + i * 0.001],
    [53.13, 23.161 + i * 0.001],
  ]),
  runs: [
    [100, 100, 100, 100, 100, 100, 100, 4],
    [20, 20, 20, 20, 20, 20, 20, 0],
  ],
  gain: [
    [0, -2, -3, 15, -1, -1, 6, 8],
    [0, 0, 0, 30, 0, 0, 0, null],
  ],
  stops: [
    { name: 'Centrum', lat: 53.13, lon: 23.16, segment: 0 },
    { name: 'Rynek', lat: 53.13, lon: 23.1635, segment: 3 },
    { name: 'Pętla', lat: 53.13, lon: 23.168, segment: 7 },
  ],
  ...over,
});

const profile = (variants: DelayProfileVariant[]): DelayProfile => ({
  route: '103',
  days: variants.length ? 60 : 0,
  first: variants.length ? '2026-11-01' : null,
  last: variants.length ? '2026-12-30' : null,
  segmentMeters: 50,
  bands: [
    { key: 'all', label: 'All day' },
    { key: 'am-peak', label: 'Morning peak' },
  ],
  variants,
});

let shown: DelayProfile;

/** The section as the route's page has it. */
@Component({
  imports: [DelayProfileSection],
  template: '<app-delay-profile [profile]="profile" />',
})
class Host {
  protected readonly profile = shown;
}

describe('Where buses gain or lose delay', () => {
  it('names each 50 m by the stops around it, or the stop in it', () => {
    const parts = profileParts(variant(), 0, 'segment');
    expect(parts).toHaveLength(8);
    expect(parts[1]).toMatchObject({ from: 'Centrum', to: 'Rynek', seconds: -2, past: 1 });
    expect(parts[3]).toMatchObject({ from: 'Rynek', to: null, seconds: 15, past: null });
  });

  it('adds segments up from just past one stop to just past the next', () => {
    const legs = profileParts(variant(), 0, 'leg');
    expect(legs.map((l) => [l.from, l.to, l.seconds])).toEqual([
      ['Centrum', 'Rynek', 9],
      ['Rynek', 'Pętla', 5],
    ]);
    expect(legs.flatMap((l) => l.points)).toHaveLength(10);
  });

  it('makes no leg between stops in one segment', () => {
    const stops = variant().stops;
    const v = variant({ stops: [stops[0], stops[1], { ...stops[1], name: 'Rynek II' }, stops[2]] });
    const legs = profileParts(v, 0, 'leg');
    expect(legs.map((l) => l.to)).toEqual(['Rynek', 'Pętla']);
    expect(legs.reduce((sum, l) => sum + l.seconds!, 0)).toBe(14);
  });

  it('lists the parts that lose the most, without those hardly driven', () => {
    const worst = worstParts(profileParts(variant(), 0, 'segment'), 5);
    expect(worst.map((p) => p.seconds)).toEqual([15, 6]);
  });

  it('blends green, grey and red, and signs the seconds', () => {
    expect(delayFlowColor(0, 15)).toBe(DELAY_FLOW.steady);
    expect(delayFlowColor(-40, 15)).toBe(DELAY_FLOW.recovers);
    expect(delayFlowColor(15, 15)).toBe(DELAY_FLOW.loses);
    expect(delayFlowColor(7, 15)).not.toBe(DELAY_FLOW.loses);
    expect(signedSeconds(12.66)).toBe('+12.7 s');
    expect(signedSeconds(-3)).toBe('−3.0 s');
    expect(signedSeconds(-0.01)).toBe('0.0 s');
  });

  const render = (p: DelayProfile) => {
    shown = p;
    return renderPage(Host, {});
  };

  it('draws the chosen variant, part of the day and step from the URL', async () => {
    useSvgMaps();
    const back = variant({ direction: 1, shapeId: 'S2', firstStop: 'Pętla', lastStop: 'Centrum' });
    const { el, fixture, setQuery } = render(profile([back, variant()]));
    await fixture.whenStable();
    fixture.detectChanges();
    const strokes = [...el.querySelectorAll('.leaflet-overlay-pane path')].map((p) =>
      p.getAttribute('stroke'),
    );
    expect(strokes).toContain(DELAY_FLOW.loses);
    expect(strokes).toContain(DELAY_FLOW.steady);
    expect(strokes, 'too few runs').toContain(NEUTRAL_GREY);
    expect(text(el.querySelector('.variant'))).toContain('Centrum → Pętla');
    expect(text(el.querySelector('app-ranked-item'))).toBe('Rynek (at the stop) +15.0 s');
    expect(text(el.querySelector('.note'))).toContain('60 days');

    setQuery({ per: 'leg', part: 'am-peak', variant: '1-S2' });
    fixture.detectChanges();
    expect(text(el.querySelector('.variant'))).toContain('Pętla → Centrum');
    expect(text(el.querySelector('app-ranked-item'))).toBe('Centrum → Rynek +30.0 s');
  });

  it('says so when nothing was measured yet', () => {
    useSvgMaps();
    const { el } = render(profile([]));
    expect(text(el.querySelector('app-empty-state'))).toContain('Nothing measured');
    expect(el.querySelector('.controls')).toBeNull();
  });
});
