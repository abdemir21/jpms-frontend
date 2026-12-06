import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// Newer Node versions define their own (empty) global localStorage, which hides jsdom's.
// Point the globals at jsdom's storage so the app's token store works in tests.
for (const key of ["localStorage", "sessionStorage"]) {
  if (!globalThis[key] && globalThis.jsdom) {
    Object.defineProperty(globalThis, key, { value: globalThis.jsdom.window[key], configurable: true, writable: true });
  }
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  // Clear call history only; mock implementations set in vi.mock factories must survive between tests.
  vi.clearAllMocks();
});
