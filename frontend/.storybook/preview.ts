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
  // The story tests run once per theme (`npm run test:stories`), so both are checked for contrast.
  initialGlobals: { theme: import.meta.env['STORYBOOK_THEME'] ?? 'light', lang: 'en' },
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    controls: { expanded: true },
    // Accessibility violations fail a story's test, contrast included: every text reads at 4.5:1 or more.
    a11y: { test: 'error' },
  },
  tags: ['autodocs'],
};

export default preview;
