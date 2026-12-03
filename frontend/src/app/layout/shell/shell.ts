import { Component, inject, signal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSidenav, MatSidenavContainer, MatSidenavContent } from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import { MatTooltip } from '@angular/material/tooltip';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { map } from 'rxjs';
import { AuthActions } from '../../store/auth/auth.actions';
import { authFeature } from '../../store/auth/auth.reducer';
import { ApiActivity } from '../../core/api/activity';
import { PageBack } from '../../core/title/page-back';
import { PageTitle } from '../../core/title/page-title';
import { Icon } from '../../shared/icons/icon';
import { HasRoleDirective } from '../../core/auth/has-role.directive';
import { ActivityBar } from './activity-bar';
import { Sidebar } from './sidebar';
import { t } from '../../core/i18n/t';

/** Up to this width (phones, small tablets) the sidebar is hidden and shown over the page with the header's button. */
export const PHONE_QUERY = '(max-width: 768px)';

/**
 * The frame of every page (Material's sidenav and toolbar): the sidebar of pages, the header with the page's title,
 * its way back, the user and the menu (settings, users for admins, data sources, logout), and the page below.
 */
@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    Icon,
    ActivityBar,
    Sidebar,
    HasRoleDirective,
    MatSidenavContainer,
    MatSidenav,
    MatSidenavContent,
    MatToolbar,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatTooltip,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly store = inject(Store);

  protected readonly username = this.store.selectSignal(authFeature.selectUsername);
  protected readonly role = this.store.selectSignal(authFeature.selectRole);
  protected readonly t = t;
  /** A phone or small tablet: the sidebar is shown over the page, only when asked for. */
  protected readonly phone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  /** On a phone, whether the sidebar is shown. */
  protected readonly navOpen = signal(false);

  /** Whether the app is waiting for the backend. */
  protected readonly busy = inject(ApiActivity).busy;

  /** The page's way back (one brigade, one bus), at the very left of the header. */
  protected readonly back = inject(PageBack).link;

  /** The page's title, from its route, shown in the header bar. */
  protected readonly pageTitle = inject(PageTitle).current;

  protected logout(): void {
    this.store.dispatch(AuthActions.logout());
  }
}
