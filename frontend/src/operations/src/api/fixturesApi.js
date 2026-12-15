// DEV FIXTURES ONLY. Used when VITE_USE_FIXTURES=true. Same interface as client.js, in-memory, no network.
import fixtures from '../../fixtures/reports.dev.json';
import { ApiError } from './client.js';
import { REPORT_STATUSES } from '../lib/reports.js';

let store = structuredClone(fixtures.reports);

export async function getReports() {
  return { reports: structuredClone(store), invalid: 0 };
}

export async function patchReportStatus(_token, id, status) {
  if (!REPORT_STATUSES.includes(status)) throw new ApiError('invalid_input', { status: 422 });
  const r = store.find((x) => x.id === id);
  if (!r) throw new ApiError('not_found', { status: 404 });
  r.status = status;
  return structuredClone(r);
}
