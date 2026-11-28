import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { configureAxe, toHaveNoViolations } from 'jest-axe';
import { afterEach, expect } from 'vitest';

expect.extend(toHaveNoViolations);

// Cold workers (first lazy import, coverage instrumentation) can exceed the 1 s default.
configure({ asyncUtilTimeout: 3000 });

// jsdom has no layout engine, so colour contrast is verified by design tokens
// (documented in app.css) rather than computed here.
export const axe = configureAxe({ rules: { 'color-contrast': { enabled: false } } });

afterEach(() => {
  cleanup();
});
