import { BreakpointObserver } from '@angular/cdk/layout';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { MatSidenavHarness } from '@angular/material/sidenav/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthActions } from '../../store/auth/auth.actions';
import { renderPage, signedIn, text } from '../../testing/page-testing';
import { ApiActivity } from '../../core/api/activity';
import { PageBack } from '../../core/title/page-back';
import { PageTitle } from '../../core/title/page-title';
import { APP_VERSION } from '../../core/version';
import { Shell } from './shell';

/** A screen as narrow as a phone's, or a desktop's. */
const screen = (phone: boolean) => ({
  provide: BreakpointObserver,
  useValue: { observe: () => of({ matches: phone, breakpoints: {} }) },
});

const menu = (fixture: ComponentFixture<unknown>) =>
  TestbedHarnessEnvironment.loader(fixture).getHarness(MatMenuHarness);

describe('Shell', () => {
  it('shows the user, every page in the sidebar, and a menu of settings, users, data sources and logout', async () => {
    const { el, fixture, store } = renderPage(Shell, signedIn('ADMIN'));

    expect(text(el.querySelector('.user'))).toBe('ann ADMIN');
    expect([...el.querySelectorAll('aside nav a')].map((a) => a.getAttribute('href'))).toContain(
      '/corridors',
    );
    expect(text(el.querySelector('aside .version'))).toBe(`v${APP_VERSION}`);

    const trigger = await menu(fixture);
    expect(await (await trigger.host()).getAttribute('aria-label')).toBe('Open menu');
    await trigger.open();
    const items = await trigger.getItems();
    expect(await Promise.all(items.map((i) => i.getText()))).toEqual([
      'Settings',
      'Users',
      'Data sources',
      'Logout',
    ]);
    expect(
      await Promise.all(items.map(async (i) => (await i.host()).getAttribute('href'))),
    ).toEqual(['/settings', '/users', '/sources', null]);
    const icons = [...document.querySelectorAll('.mat-mdc-menu-panel app-icon mat-icon svg')];
    expect(icons.length).toBe(4);

    await items[3].click();
    expect(store.dispatch).toHaveBeenCalledWith(AuthActions.logout());
    expect(await trigger.isOpen()).toBe(false);
  });

  it('shows Users in the menu to admins only', async () => {
    const { fixture } = renderPage(Shell, signedIn('GUEST'));
    const trigger = await menu(fixture);
    await trigger.open();
    expect(await Promise.all((await trigger.getItems()).map((i) => i.getText()))).toEqual([
      'Settings',
      'Data sources',
      'Logout',
    ]);
  });

  it('closes the menu on Escape', async () => {
    const { fixture } = renderPage(Shell, signedIn());
    const trigger = await menu(fixture);
    await trigger.open();
    const panel = document.querySelector('.mat-mdc-menu-panel') as HTMLElement;
    panel.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    fixture.detectChanges();
    expect(await trigger.isOpen()).toBe(false);
  });

  it('puts the Dashboard first, then groups the pages into Operation and Network, each with an icon, and shows the page title in the header', () => {
    const { el, render } = renderPage(Shell, signedIn());
    expect([...el.querySelectorAll('aside nav h2')].map(text)).toEqual(['Operation', 'Network']);
    const [home, operation, network] = [...el.querySelectorAll('aside nav mat-nav-list')];
    expect([...home.querySelectorAll('a')].map(text)).toEqual(['Dashboard']);
    expect([...operation.querySelectorAll('a')].map(text)).toEqual([
      'Brigades',
      'Fleet',
      'Trips',
      'Abnormal trips',
    ]);
    const hrefs = [...network.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/network-coverage');
    expect(hrefs).not.toContain('/sources');
    const all = [...el.querySelectorAll('aside nav a')].map((a) => a.getAttribute('href'));
    for (const gone of ['/delays', '/live-map', '/positions', '/lines'])
      expect(all).not.toContain(gone);
    expect(el.querySelectorAll('aside nav a app-icon svg path').length).toBeGreaterThan(0);

    // The route's title is a translation key, maybe with a value.
    TestBed.inject(PageTitle).route.set('titles.fleetOverview');
    render();
    expect(text(el.querySelector('.topbar h1'))).toBe('Fleet Overview');
    TestBed.inject(PageTitle).route.set('titles.brigade:103-05');
    render();
    expect(text(el.querySelector('.topbar h1'))).toBe('Brigade 103-05');
  });

  it('keeps the sidebar beside the page on a desktop, with no button to show it', async () => {
    const { el, fixture } = renderPage(Shell, signedIn(), {}, [screen(false)]);
    const sidenav = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSidenavHarness);
    expect(await sidenav.getMode()).toBe('side');
    expect(await sidenav.isOpen()).toBe(true);
    expect(el.querySelector('button.nav-toggle')).toBeNull();
  });

  it('shows and hides the sidebar with the header button (a phone), and hides it on a link or its close button', async () => {
    const { el, fixture, render } = renderPage(Shell, signedIn(), {}, [screen(true)]);
    const sidenav = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSidenavHarness);
    const toggle = el.querySelector('button.nav-toggle') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-controls')).toBe('sidebar');
    expect(await sidenav.getMode()).toBe('over');
    expect(await sidenav.isOpen()).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    render();
    expect(await sidenav.isOpen()).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Hide pages');

    // Choosing a page hides it (the navigation itself isn't part of this test).
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    (el.querySelector('aside nav a[href="/vehicles"]') as HTMLElement).click();
    render();
    expect(await sidenav.isOpen()).toBe(false);

    // Its own close button.
    toggle.click();
    render();
    (el.querySelector('aside button.nav-close') as HTMLButtonElement).click();
    render();
    expect(await sidenav.isOpen()).toBe(false);
  });

  it('opens and closes City Rail’s submenu of its pages', () => {
    localStorage.removeItem('sidebar-collapsed');
    const { el, render } = renderPage(Shell, signedIn());
    const parent = el.querySelector('aside button.parent') as HTMLButtonElement;
    expect(text(parent)).toBe('City Rail');
    expect(parent.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('aside .sub')).toBeNull();

    parent.click();
    render();
    expect(parent.getAttribute('aria-expanded')).toBe('true');
    const sub = el.querySelector('aside .sub') as HTMLElement;
    expect(sub.id).toBe(parent.getAttribute('aria-controls'));
    expect([...sub.querySelectorAll('a')].map((a) => [text(a), a.getAttribute('href')])).toEqual([
      ['Current state', '/city-rail/current'],
      ['Proposal no. 1', '/city-rail/proposal-1'],
    ]);

    parent.click();
    render();
    expect(el.querySelector('aside .sub')).toBeNull();
  });

  it('shows a progress bar under the header while the app waits for the backend', () => {
    const { el, render } = renderPage(Shell, signedIn());
    const activity = TestBed.inject(ApiActivity);
    expect(el.querySelector('app-activity-bar')).toBeNull();
    activity.start();
    render();
    const bar = el.querySelector('app-activity-bar')!;
    expect(bar.querySelector('mat-progress-bar')?.getAttribute('aria-label')).toBe('Loading data');
    expect(bar.previousElementSibling?.matches('mat-toolbar.topbar')).toBe(true);
    activity.end();
    render();
    expect(el.querySelector('app-activity-bar')).toBeNull();
  });

  it('narrows the sidebar to its icons with the button in its header (a desktop), remembered in the browser', () => {
    localStorage.removeItem('sidebar-collapsed');
    const { el, render } = renderPage(Shell, signedIn());
    const aside = el.querySelector('aside')!;
    const toggle = el.querySelector('aside .brand button.collapse-toggle') as HTMLButtonElement;
    expect(aside.classList).not.toContain('collapsed');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    toggle.click();
    render();
    expect(aside.classList).toContain('collapsed');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    // The button stays, in the sidebar's header, as an icon.
    expect(toggle.closest('.brand')).not.toBeNull();
    expect(text(toggle)).toBe('');
    // Only the icons show; the names are still read by screen readers.
    const home = el.querySelector('aside nav a')!;
    expect(text(home.querySelector('.label'))).toBe('Dashboard');
    expect(localStorage.getItem('sidebar-collapsed')).toBe('true');

    // Opened again later: still narrowed.
    TestBed.resetTestingModule();
    const again = renderPage(Shell, signedIn());
    expect(again.el.querySelector('aside')!.classList).toContain('collapsed');
    (again.el.querySelector('aside button.collapse-toggle') as HTMLButtonElement).click();
    again.render();
    expect(again.el.querySelector('aside')!.classList).not.toContain('collapsed');
    localStorage.removeItem('sidebar-collapsed');
  });

  it("puts the page's way back at the very left of the header, as an icon", () => {
    const { el, render } = renderPage(Shell, signedIn());
    expect(el.querySelector('.topbar button.back')).toBeNull();
    const go = vi.fn();
    TestBed.inject(PageBack).link.set({ label: 'Back to all brigades', go });
    render();
    const back = el.querySelector('.topbar button.back') as HTMLButtonElement;
    expect(el.querySelector('.topbar')!.firstElementChild).toBe(back);
    expect(back.getAttribute('aria-label')).toBe('Back to all brigades');
    expect(text(back)).toBe('');
    expect(back.querySelector('app-icon svg')).not.toBeNull();
    back.click();
    expect(go).toHaveBeenCalled();
  });
});
