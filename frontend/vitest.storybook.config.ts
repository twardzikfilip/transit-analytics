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

/** With VISUAL=1 (`npm run test:visual`, in the pinned Playwright image): each story's picture is compared too. */
const VISUAL = process.env['VISUAL'] === '1';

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
  server: { fs: { allow: [import.meta.dirname] } },
  optimizeDeps: { include: ANGULAR },
  test: {
    name: 'storybook',
    // Where differing pictures go (uploaded by CI when visual tests fail).
    attachmentsDir: '.vitest-attachments',
    setupFiles: VISUAL ? ['.storybook/visual.setup.ts'] : [],
    // The browser may write the reference images (and only within this folder).
    api: { allowWrite: true },
    browser: {
      api: { allowWrite: true },
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      viewport: { width: 1200, height: 800 },
      expect: {
        toMatchScreenshot: {
          // Reference images in one folder, by story file: __screenshots__/src/…/x.stories.ts/<story>-<theme>.png.
          resolveScreenshotPath: ({ root, testFileDirectory, testFileName, testName, arg, ext }) =>
            path.join(
              root,
              '__screenshots__',
              testFileDirectory,
              testFileName,
              `${testName}-${arg}${ext}`,
            ),
          comparatorName: 'pixelmatch',
          comparatorOptions: { allowedMismatchedPixelRatio: 0.001 },
        },
      },
    },
  },
});
