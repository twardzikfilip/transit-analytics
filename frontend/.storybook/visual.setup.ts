import { expect } from 'vitest';
import { page } from 'vitest/browser';

/**
 * Visual tests: once a story has rendered and passed its checks, its picture in the light and the dark theme is
 * compared with the reference image (frontend/__screenshots__). The preview's `afterEach` calls this while the story
 * is still on the page. Only in the pinned Playwright image (`npm run test:visual`), where fonts and rendering are the
 * same on every machine.
 */
// Still pictures: no animations (loading bars, ripples), transitions or blinking caret.
const still = document.createElement('style');
still.textContent = `*, *::before, *::after {
  animation: none !important;
  transition: none !important;
  caret-color: transparent !important;
}`;
document.head.append(still);

(globalThis as { visualCheck?: (canvas: HTMLElement) => Promise<void> }).visualCheck = async (
  canvas,
) => {
  if (!canvas.childElementCount) return;
  for (const theme of ['light', 'dark']) {
    document.documentElement.dataset['theme'] = theme;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await expect.element(page.elementLocator(canvas)).toMatchScreenshot(theme);
  }
  document.documentElement.dataset['theme'] = 'light';
};
