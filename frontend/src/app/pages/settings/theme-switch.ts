import { Component, inject } from '@angular/core';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { Theme, ThemeName } from '../../core/theme/theme';
import { Icon } from '../../shared/icons/icon';
import { t } from '../../core/i18n/t';

/** Light or dark theme: two Material toggle buttons, the chosen one pressed. */
@Component({
  selector: 'app-theme-switch',
  imports: [Icon, MatButtonToggleGroup, MatButtonToggle],
  template: `
    <mat-button-toggle-group
      hideSingleSelectionIndicator
      [value]="theme.current()"
      [attr.aria-label]="t('settings.theme')"
      (change)="theme.set($event.value)"
    >
      @for (o of options; track o.value) {
        <mat-button-toggle [value]="o.value">
          <app-icon [name]="o.icon" />
          {{ t(o.label) }}
        </mat-button-toggle>
      }
    </mat-button-toggle-group>
  `,
  styles: `
    app-icon {
      margin-right: 0.375rem;
      vertical-align: -0.125em;
    }
  `,
})
export class ThemeSwitch {
  protected readonly t = t;
  protected readonly theme = inject(Theme);
  protected readonly options: { value: ThemeName; label: string; icon: 'sun' | 'moon' }[] = [
    { value: 'light', label: 'settings.light', icon: 'sun' },
    { value: 'dark', label: 'settings.dark', icon: 'moon' },
  ];
}
