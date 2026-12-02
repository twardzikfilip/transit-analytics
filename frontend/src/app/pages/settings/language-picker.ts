import { Component, computed, inject } from '@angular/core';
import { MatOption } from '@angular/material/core';
import { MatFormField } from '@angular/material/form-field';
import { MatSelect, MatSelectTrigger } from '@angular/material/select';
import { LANGUAGE_OPTIONS, Language } from '../../core/i18n/language';
import { Lang, t } from '../../core/i18n/t';
import { Flag } from '../../shared/i18n/flag';

/**
 * The language of the app: a Material select of the languages, each with its flag and its name in its own language
 * ("Polski", "Deutsch", "Français").
 */
@Component({
  selector: 'app-language-picker',
  imports: [Flag, MatFormField, MatSelect, MatSelectTrigger, MatOption],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-select
        [value]="chosen().code"
        [aria-label]="t('settings.language')"
        (selectionChange)="choose($event.value)"
      >
        <mat-select-trigger>
          <span class="option">
            <app-flag [lang]="chosen().code" />
            <span class="name">{{ chosen().name }}</span>
          </span>
        </mat-select-trigger>
        @for (o of options; track o.code) {
          <mat-option [value]="o.code" [attr.lang]="o.code">
            <span class="option">
              <app-flag [lang]="o.code" />
              <span class="name">{{ o.name }}</span>
            </span>
          </mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    mat-form-field {
      width: 12rem;
    }
    .option {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
})
export class LanguagePicker {
  private readonly language = inject(Language);

  protected readonly t = t;
  protected readonly options = LANGUAGE_OPTIONS;
  protected readonly chosen = computed(
    () => LANGUAGE_OPTIONS.find((o) => o.code === this.language.current()) ?? LANGUAGE_OPTIONS[0],
  );

  protected choose(code: Lang): void {
    this.language.set(code);
  }
}
