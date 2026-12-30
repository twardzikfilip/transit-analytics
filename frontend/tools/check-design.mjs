#!/usr/bin/env node
/**
 * Keeps the app's look in one place: components take colours, text sizes, radii, weights, spacing and breakpoints from
 * the standards in src/styles.scss, and the colours in shared/palette.ts are the tokens' own. Run: npm run check:design.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const problems = [];

/** Rem steps for margins, paddings and gaps: 2, 4, 6, 8, 12, 16, 20, 24 and 32 px. */
const SPACING = [0, 0.125, 0.25, 0.375, 0.5, 0.75, 1, 1.25, 1.5, 2];
const WEIGHTS = ['400', '600', '700', 'inherit'];
const BREAKPOINTS = ['600', '768', '769', '1099', '1100', '1500'];
/** Colours that belong to what is drawn: the countries' flags; and the data scales, defined for code. */
const OWN_COLOURS = ['shared/i18n/flag.ts', 'shared/palette.ts'];

const files = readdirSync(path.join(root, 'src/app'), { recursive: true })
  .map((f) => f.replaceAll(path.sep, '/'))
  .filter((f) => /\.(scss|ts|html)$/.test(f) && !/\.(spec|stories)\.ts$|^testing\//.test(f));

for (const file of files) {
  read(`src/app/${file}`)
    .split('\n')
    .forEach((line, i) => {
      const bad = (what) => problems.push(`src/app/${file}:${i + 1}  ${what}: ${line.trim()}`);
      // A token's value before the styles load is a fallback, not a colour of its own.
      const code = line.replace(/cssColor\([^)]*\)/g, '').replace(/^\s*(\/\/|\*|\/\*).*/, '');
      if (!OWN_COLOURS.includes(file)) {
        if (/(?<![&\w])#[0-9a-f]{3}(?:[0-9a-f]{3})?\b(?!=)|\brgba?\(/i.test(code)) bad('colour');
        if (/(?:color|background|fill|stroke): *(?:white|black)\b/.test(code)) bad('colour');
      }
      if (/(?:font-size|text-size):(?! *(?:var\(--text-|inherit))/.test(code)) bad('text size');
      const radius = /border-radius: *([^;]+);/.exec(code)?.[1];
      if (radius && !/^(var\(--radius(-sm|-pill)?\)|0|50%)$/.test(radius)) bad('radius');
      const weight = /font-weight: *([\w-]+)/.exec(code)?.[1];
      if (weight && !WEIGHTS.includes(weight)) bad('weight');
      const space = /^\s*(?:margin|padding|gap|row-gap|column-gap)(?:-[a-z]+)?: *([^;]+);/.exec(
        code,
      );
      for (const [, n] of space?.[1].matchAll(/(\d*\.?\d+)rem/g) ?? [])
        if (!SPACING.includes(Number(n))) bad('spacing');
      for (const [, n] of code.matchAll(/@media[^{]*?(\d+)px/g))
        if (!BREAKPOINTS.includes(n)) bad('breakpoint');
    });
}

// The palette's constants are the tokens' light values.
const styles = read('src/styles.scss');
const palette = read('src/app/shared/palette.ts');
const token = (name) => new RegExp(`^\\s*--${name}: (#[0-9a-f]+);`, 'm').exec(styles)?.[1];
const constant = (pattern) => new RegExp(pattern).exec(palette)?.[1];
const series = [
  ...(/SERIES_COLORS = \[([^\]]+)\]/.exec(palette)?.[1].matchAll(/#[0-9a-f]+/g) ?? []),
].map((m) => m[0]);
const pairs = [
  ...['blue', 'orange', 'green', 'rouge', 'amber', 'violet', 'muted'].map((n, i) => [n, series[i]]),
  ['blue-fill', series[0]],
  ['green-fill', series[2]],
  ['amber-fill', series[4]],
  ['red-fill', constant(`CRITICAL = '(#\\w+)'`)],
  ['neutral', constant(`NEUTRAL_GREY = '(#\\w+)'`)],
  ['ink', constant(`INK = '(#\\w+)'`)],
  ['brand', constant(`BUS_LANE_STYLE = {\\s*color: '(#\\w+)'`)],
  ...['good', 'fair', 'poor'].map((n, i) => [
    `status-${n}`,
    [...palette.matchAll(/seconds: \d+, color: '(#\w+)'/g)][i]?.[1],
  ]),
  ...['urban', 'suburban', 'regional', 'night'].map((n) => [
    `line-${n}`,
    constant(`token: '--line-${n}', fallback: '(#\\w+)'`),
  ]),
];
for (const [name, value] of pairs)
  if (!value || token(name) !== value)
    problems.push(`--${name} is ${token(name)} in styles.scss and ${value} in palette.ts`);

if (problems.length) {
  console.error(`${problems.length} outside the design standards (src/styles.scss):\n`);
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Design standards: ${files.length} files keep to them.`);
