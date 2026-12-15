import { httpService } from './httpService.js';
import { mockService } from './mockService.js';

/**
 * VITE_DATA_MODE = 'api'  → real NIDAA backend (same origin /api/v1, or VITE_API_BASE)
 * VITE_DATA_MODE = 'demo' → in-browser demonstration data (default; always badged "DEMO")
 */
// `vite build --mode api` (npm run build) selects the real backend on its own: .env.* files are
// git- and docker-ignored, so the production build must not depend on frontend/.env.api existing.
export const DATA_MODE =
  import.meta.env.VITE_DATA_MODE === 'api' || import.meta.env.MODE === 'api' ? 'api' : 'demo';
export const isDemo = DATA_MODE === 'demo';
export const services = isDemo ? mockService : httpService;
export { ServiceError } from './errors.js';
