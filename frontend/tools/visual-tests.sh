#!/usr/bin/env bash
# Visual tests of every story, in the pinned Playwright image, so the pictures match on every machine and in CI.
# Pass --update to rewrite the reference images (frontend/__screenshots__) after an intended change of look.
set -euo pipefail
cd "$(dirname "$0")/.."
PLAYWRIGHT_VERSION=$(node -p "require('playwright/package.json').version")
docker run --rm \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e VISUAL=1 -e CI=1 \
  -v "$PWD":/work -w /work \
  "mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble" \
  npx vitest run --config vitest.storybook.config.ts "$@"
