import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { inject, provideAppInitializer } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { applicationConfig, type Preview } from '@storybook/angular-vite';
import { firstValueFrom } from 'rxjs';
import { Lang, useLanguage } from '../src/app/core/i18n/t';
import { provideTestI18n } from '../src/app/testing/i18n-testing';
import { offlineBackend } from '../src/app/testing/story-providers';

/** The language the toolbar chose, read when a story's app starts. */
let storyLang: Lang = 'en';

/**
 * Every story: the app's translations (all four languages, the toolbar's shown), an HTTP client with no server (a
 * story's data comes from its own providers), and the theme on the page's root as the app sets it.
 */
const preview: Preview = {
  decorators: [
    applicationConfig({
      providers: [
        provideTestI18n(),
        provideHttpClient(withInterceptors([offlineBackend])),
        // The language's translations are in before the story shows, so no key is shown in place of a text.
        provideAppInitializer(async () => {
          const transloco = inject(TranslocoService);
          await firstValueFrom(transloco.load(storyLang));
          transloco.setActiveLang(storyLang);
          useLanguage(transloco, storyLang);
        }),
      ],
    }),
    (story, context) => {
      storyLang = context.globals['lang'] ?? 'en';
      document.documentElement.dataset['theme'] = context.globals['theme'] ?? 'light';
      document.documentElement.lang = storyLang;
      return story();
    },
  ],
  // Visual tests (`npm run test:visual`): the story's picture, compared while it is on the page. A story whose
  // picture changes by itself (the time now) is tagged 'no-visual'.
  afterEach: async ({ canvasElement, tags }) => {
    const visualCheck = (globalThis as { visualCheck?: (canvas: HTMLElement) => Promise<void> })
      .visualCheck;
    if (!tags.includes('no-visual')) await visualCheck?.(canvasElement);
  },
  globalTypes: {
    theme: {
      description: 'Colour theme',
      toolbar: {
        title: 'Theme',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
        dynamicTitle: true,
      },
    },
    lang: {
      description: 'Language',
      toolbar: {
        title: 'Language',
        icon: 'globe',
        items: [
          { value: 'en', title: 'English' },
          { value: 'pl', title: 'Polski' },
          { value: 'de', title: 'Deutsch' },
          { value: 'fr', title: 'Français' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'light', lang: 'en' },
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    controls: { expanded: true },
    // Accessibility violations fail a story's test. Two exceptions to the contrast rule: white text on the primary
    // teal (the sidebar, filled buttons, a chosen toggle) is 2.8:1, below WCAG's 4.5:1, and white on some of the
    // city's line colours (route badges). Both are the app's chosen colours, so contrast isn't checked there;
    // everywhere else it is.
    a11y: {
      test: 'error',
      config: {
        rules: [
          {
            id: 'color-contrast',
            selector:
              '*:not(.sidebar, .sidebar *, .mat-mdc-unelevated-button, .mat-mdc-unelevated-button *, ' +
              '.mat-button-toggle-checked, .mat-button-toggle-checked *, .route-badge)',
          },
        ],
      },
    },
  },
  tags: ['autodocs'],
};

export default preview;
