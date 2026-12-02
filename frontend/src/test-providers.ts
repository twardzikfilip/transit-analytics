import { EnvironmentProviders, Provider } from '@angular/core';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';

/**
 * Providers of every unit test. Material's animations are off: jsdom never ends a CSS animation, so closed menus,
 * dialogs and toasts would otherwise stay in the page.
 */
const providers: (Provider | EnvironmentProviders)[] = [
  { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
];

export default providers;
