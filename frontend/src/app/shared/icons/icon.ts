import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIcon, MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS, IconName } from './icons';

/** Registries that already hold the app's icons (one per injector tree: the app, each test, each story). */
const REGISTERED = new WeakSet<MatIconRegistry>();

/** Registers every icon in {@link ICONS} with Material's icon registry, as a 16×16 SVG in the text colour. */
export function registerAppIcons(registry: MatIconRegistry, sanitizer: DomSanitizer): void {
  if (REGISTERED.has(registry)) {
    return;
  }
  REGISTERED.add(registry);
  for (const [name, paths] of Object.entries(ICONS)) {
    registry.addSvgIconLiteral(
      name,
      // The markup is a constant of this app, never user input.
      sanitizer.bypassSecurityTrustHtml(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor">${paths}</svg>`,
      ),
    );
  }
}

/**
 * One of the app's icons ({@link ICONS}) as a Material icon, 1em square in the text colour; decorative, so hidden from
 * screen readers. The name is checked by the compiler.
 */
@Component({
  selector: 'app-icon',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<mat-icon [svgIcon]="name()" aria-hidden="true" />`,
  styles: `
    :host {
      display: inline-flex;
      width: 1em;
      height: 1em;
      flex-shrink: 0;
    }
    mat-icon {
      width: 100%;
      height: 100%;
      font-size: inherit;
      line-height: 1;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();

  constructor() {
    registerAppIcons(inject(MatIconRegistry), inject(DomSanitizer));
  }
}
