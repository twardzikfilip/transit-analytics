import { Component } from '@angular/core';
import { renderPage, text } from '../../testing/page-testing';
import { RankedItem, RankedList } from './ranked-list';
import { SectionHeader } from './section-header';

@Component({
  imports: [RankedItem, RankedList, SectionHeader],
  template: `
    <app-section-header heading="Lines" note="Today" [level]="3">
      <button section-actions>Most</button>
    </app-section-header>
    <app-ranked-list>
      <app-ranked-item value="4:10" [share]="1.5">103</app-ranked-item>
      <app-ranked-item value="1:00" [share]="0.25">2</app-ranked-item>
      <app-ranked-item [value]="0">5</app-ranked-item>
    </app-ranked-list>
  `,
})
class Host {}

describe('ranked list and section header', () => {
  it('shows a heading of the asked level with its note and actions', () => {
    const { el } = renderPage(Host, {});
    expect(text(el.querySelector('app-section-header h3'))).toBe('Lines');
    expect(el.querySelector('app-section-header h2')).toBeNull();
    expect(text(el.querySelector('app-section-header p'))).toBe('Today');
    expect(text(el.querySelector('app-section-header button'))).toBe('Most');
  });

  it('shows each value, with a bar only where a share is given, never past the end', () => {
    const { el } = renderPage(Host, {});
    const items = [...el.querySelectorAll('[role="list"] > [role="listitem"]')];
    expect(items.map((i) => text(i.querySelector('.value')))).toEqual(['4:10', '1:00', '0']);
    expect(items.map((i) => i.querySelector<HTMLElement>('.bar span')?.style.width)).toEqual([
      '100%',
      '25%',
      undefined,
    ]);
  });
});
