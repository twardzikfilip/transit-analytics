import { Component } from '@angular/core';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { renderPage, text } from '../../testing/page-testing';
import { AgencyOption, pickerLabel, toggleAgency } from './agency-picker';
import { TimeWindowPicker } from './time-window-picker';

const OPTIONS: AgencyOption[] = [
  { name: 'BKM', vehicles: 262 },
  { name: 'TUROSN', vehicles: 3 },
  { name: 'WSCHODEXPRESS', vehicles: 31 },
];

@Component({
  imports: [TimeWindowPicker],
  template: `<app-time-window defaultPreset="1w" [agencies]="options" [reset]="['page']">
    <span class="extra">Line</span>
  </app-time-window>`,
})
class Host {
  options = OPTIONS;
}

@Component({
  imports: [TimeWindowPicker],
  template: `<app-time-window />`,
})
class Plain {}

const presets = (fixture: ComponentFixture<unknown>) =>
  TestbedHarnessEnvironment.loader(fixture).getHarness(
    MatButtonToggleGroupHarness.with({ selector: '.presets' }),
  );
const checked = async (fixture: ComponentFixture<unknown>) => {
  const toggles = await (await presets(fixture)).getToggles({ checked: true });
  return toggles.length ? toggles[0].getText() : null;
};

describe('time window picker', () => {
  it('shows the window in the URL, presets, operators and what the page adds', async () => {
    const { el, fixture } = renderPage(
      Host,
      {},
      { from: '2026-11-16T05:00', to: '2026-11-16T17:00' },
    );
    const inputs = [...el.querySelectorAll('input[type=datetime-local]')] as HTMLInputElement[];
    expect(inputs.map((i) => i.value)).toEqual(['2026-11-16T05:00', '2026-11-16T17:00']);
    expect(await (await presets(fixture)).getToggles()).toHaveLength(11);
    expect(await checked(fixture)).toBeNull();
    expect(text(el.querySelector('app-agency-picker'))).toContain('All operators');
    expect(text(el.querySelector('.extra'))).toBe('Line');
  });

  it("marks the page's default preset, and all time has no start", async () => {
    const { el, fixture, setQuery } = renderPage(Host, {});
    expect(await checked(fixture)).toBe('1 week');
    setQuery({ range: 'all' });
    expect(await checked(fixture)).toBe('All time');
    expect((el.querySelector('input[type=datetime-local]') as HTMLInputElement).value).toBe('');
    expect(text(el)).toContain('From the first recording');
  });

  it('offers the same presets as a dropdown for phones, showing Custom for a custom window', async () => {
    const { fixture, setQuery } = renderPage(
      Host,
      {},
      { from: '2026-11-16T05:00', to: '2026-11-16T17:00' },
    );
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const select = () => loader.getHarness(MatSelectHarness.with({ selector: '.window-preset' }));
    expect(await (await select()).getValueText()).toBe('Custom');
    await (await select()).open();
    expect(await (await select()).getOptions()).toHaveLength(12);
    await (await select()).close();

    setQuery({ range: '24h' });
    expect(await (await select()).getValueText()).toBe('24 h');
    await (await select()).open();
    expect(await (await select()).getOptions()).toHaveLength(11);

    const navigate = vi
      .spyOn(fixture.debugElement.injector.get(Router), 'navigate')
      .mockResolvedValue(true);
    await (await select()).clickOptions({ text: '3 days' });
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { page: null, range: '3d', from: null, to: null },
      queryParamsHandling: 'merge',
    });
  });

  it('puts presets, a custom window and operators in the URL, clearing the reset parameters', async () => {
    const { el, fixture } = renderPage(Host, {}, { range: '1h' });
    const navigate = vi
      .spyOn(fixture.debugElement.injector.get(Router), 'navigate')
      .mockResolvedValue(true);
    const merge = (queryParams: Record<string, unknown>) => [
      [],
      { queryParams, queryParamsHandling: 'merge' },
    ];

    const toggles = await (await presets(fixture)).getToggles();
    await toggles[10].check();
    expect(navigate).toHaveBeenLastCalledWith(
      ...merge({ page: null, range: 'all', from: null, to: null }),
    );

    const to = el.querySelectorAll('input[type=datetime-local]')[1] as HTMLInputElement;
    to.value = '2026-11-16T12:00';
    to.dispatchEvent(new Event('change'));
    expect(navigate).toHaveBeenLastCalledWith(
      ...merge({ page: null, range: null, from: expect.any(String), to: '2026-11-16T12:00' }),
    );
    const calls = navigate.mock.calls.length;
    to.value = '';
    to.dispatchEvent(new Event('change'));
    expect(navigate.mock.calls).toHaveLength(calls);

    const operators = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ selector: 'app-agency-picker mat-select' }),
    );
    await operators.open();
    const options = await operators.getOptions();
    expect(await Promise.all(options.map((o) => o.isSelected()))).toEqual([true, true, true]);
    await options[1].click();
    expect(navigate).toHaveBeenLastCalledWith(
      ...merge({ page: null, agency: ['BKM', 'WSCHODEXPRESS'] }),
    );
  });

  it('has no operator dropdown unless the page gives operators', async () => {
    const { el, fixture } = renderPage(Plain, {});
    expect(el.querySelector('app-agency-picker')).toBeNull();
    expect(await checked(fixture)).toBe('24 h');
  });
});

describe('operator dropdown', () => {
  it('labels the choice and toggles operators, all being none chosen', () => {
    expect(pickerLabel(OPTIONS, [])).toBe('All operators');
    expect(pickerLabel(OPTIONS, ['BKM'])).toBe('BKM');
    expect(pickerLabel(OPTIONS, ['BKM', 'TUROSN'])).toBe('2 of 3 operators');
    expect(pickerLabel(OPTIONS, ['BKM', 'TUROSN', 'WSCHODEXPRESS'])).toBe('All operators');
    expect(toggleAgency(OPTIONS, [], 'TUROSN')).toEqual(['BKM', 'WSCHODEXPRESS']);
    expect(toggleAgency(OPTIONS, ['BKM', 'WSCHODEXPRESS'], 'TUROSN')).toEqual([]);
    expect(toggleAgency(OPTIONS, ['BKM'], 'TUROSN')).toEqual(['BKM', 'TUROSN']);
  });

  it('keeps one operator chosen and selects all again', async () => {
    const { el, fixture } = renderPage(Host, {}, { agency: 'BKM' });
    const navigate = vi
      .spyOn(fixture.debugElement.injector.get(Router), 'navigate')
      .mockResolvedValue(true);
    const operators = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({ selector: 'app-agency-picker mat-select' }),
    );
    expect(await operators.getValueText()).toBe('BKM');
    await operators.open();
    const options = await operators.getOptions();
    expect(await options[0].isDisabled()).toBe(true);
    expect(await options[1].isDisabled()).toBe(false);
    await operators.close();
    (el.querySelector('app-agency-picker .all') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenLastCalledWith([], {
      queryParams: { page: null, agency: null },
      queryParamsHandling: 'merge',
    });
  });
});
