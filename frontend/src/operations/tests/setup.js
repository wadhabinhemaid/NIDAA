import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Node 25+ defines its own global localStorage/sessionStorage (undefined unless node is started
// with --localstorage-file). That shadows jsdom's Web Storage in the test environment, so the
// dashboard's theme test failed on newer Node. Use jsdom's real Storage when Node's is missing.
for (const name of ['localStorage', 'sessionStorage']) {
  const fromDom = globalThis.jsdom?.window?.[name];
  if (!globalThis[name] && fromDom) {
    Object.defineProperty(globalThis, name, { configurable: true, value: fromDom });
  }
}

afterEach(() => {
  cleanup();
  globalThis.sessionStorage?.clear();
  globalThis.localStorage?.clear();
  if (globalThis.document) delete document.documentElement.dataset.theme;
});
