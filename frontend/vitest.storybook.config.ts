import path from 'node:path';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { storybookAngularVitest } from '@storybook/angular-vite/vitest';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const ANGULAR = [
  '@angular/core',
  '@angular/common',
  '@angular/common/http',
  '@angular/platform-browser',
  '@angular/router',
  '@angular/forms',
  '@angular/cdk',
  '@angular/material',
];

/**
 * Every story as a test, in a real browser (Playwright's Chromium): it renders without errors, passes its `play`
 * steps, and has no accessibility violations. Separate from the unit tests (`ng test`), which run in jsdom.
 */
export default defineConfig({
  plugins: [
    storybookAngularVitest({
      zoneless: true,
      tsConfig: '.storybook/tsconfig.json',
      styles: ['node_modules/leaflet/dist/leaflet.css', 'src/theme.scss', 'src/styles.scss'],
    }),
    storybookTest({ configDir: path.join(import.meta.dirname, '.storybook') }),
  ],
  // One copy of Angular for the stories and the libraries pre-bundled with them (Transloco, NgRx, Material);
  // a second copy breaks injection (NG0203).
  resolve: { dedupe: ANGULAR },
  optimizeDeps: { include: ANGULAR },
  test: {
    name: 'storybook',
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
