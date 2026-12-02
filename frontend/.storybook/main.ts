import type { StorybookConfig } from '@storybook/angular-vite';

const ANGULAR = [
  '@angular/core',
  '@angular/common',
  '@angular/platform-browser',
  '@angular/router',
  '@angular/forms',
  '@angular/cdk',
  '@angular/material',
];

/** Storybook: every component's stories, next to it (`*.stories.ts`), with docs and accessibility checks. */
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.ts'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: { name: '@storybook/angular-vite', options: {} },
  // No usage data leaves this machine.
  core: { disableTelemetry: true },
  // One copy of Angular for the stories and the libraries pre-bundled with them; a second breaks injection.
  viteFinal: (config) => ({
    ...config,
    resolve: { ...config.resolve, dedupe: [...(config.resolve?.dedupe ?? []), ...ANGULAR] },
  }),
  // The app's images and translation files, at the paths the app uses.
  staticDirs: [
    { from: '../public', to: '/' },
    { from: '../src/i18n', to: '/i18n' },
  ],
};

export default config;
