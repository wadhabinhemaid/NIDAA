import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import * as httpApi from './api/client.js';
import * as fixturesApi from './api/fixturesApi.js';

// `npm run dev:fixtures` runs Vite in "fixtures" mode. No .env file is needed, so the switch also
// works in the team repo, whose .gitignore excludes every .env* file except .env.example.
const usingFixtures = import.meta.env.MODE === 'fixtures' || import.meta.env.VITE_USE_FIXTURES === 'true';
const pollMs = Number(import.meta.env.VITE_POLL_MS) || 3000;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App api={usingFixtures ? fixturesApi : httpApi} usingFixtures={usingFixtures} pollMs={pollMs} />
  </StrictMode>,
);
