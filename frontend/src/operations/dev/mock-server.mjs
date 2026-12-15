// DEV MOCK BACKEND - NOT the NIDAA backend (that is M02's FastAPI in backend/).
// A stand-in that follows the v1 envelope, statuses and report shape from the playbook so the
// operations dashboard can be exercised end to end before backend/ exists. In-memory, no AI.
//
//   node dev/mock-server.mjs            (PORT=8000, MOCK_STAFF_TOKEN=dev-staff-token)
//   MOCK_FAIL=503 node dev/mock-server.mjs   -> every /reports call returns 503
//
// POST /api/v1/reports here takes JSON {assistance, location} for test convenience. The real
// contract takes multipart/form-data and runs the AI engines; do not copy this handler.
import http from 'node:http';
import { randomUUID, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STATUSES = ['new', 'assigned', 'in_progress', 'resolved'];

export function createMockServer({
  staffToken = 'dev-staff-token',
  seed = true,
  fail = null,
} = {}) {
  const fixtures = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/reports.dev.json', import.meta.url)), 'utf8'));
  const reports = new Map();
  const trackingTokens = new Map(); // id -> visitor tracking_token (kept server-side, never in the staff list)
  if (seed) for (const r of fixtures.reports) reports.set(r.id, structuredClone(r));

  const send = (res, status, data, error = null) => {
    const body = JSON.stringify(error ? { ok: false, data: null, error } : { ok: true, data, error: null });
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(body);
  };
  const fault = (res, status, code, message) => send(res, status, null, { code, message });

  const readJson = (req) =>
    new Promise((resolve) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try { resolve(JSON.parse(raw || '{}')); } catch { resolve(undefined); }
      });
    });

  const staffCheck = (req, res) => {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) { fault(res, 401, 'UNAUTHORIZED', 'Staff token required'); return false; }
    if (h.slice(7) !== staffToken) { fault(res, 403, 'FORBIDDEN', 'Not a staff token'); return false; }
    return true;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;

    if (req.method === 'GET' && path === '/api/v1/health') return send(res, 200, { status: 'ok', mock: true });

    if (path.startsWith('/api/v1/reports') && fail) return fault(res, Number(fail), 'PROVIDER_UNAVAILABLE', 'Simulated outage');

    if (req.method === 'GET' && path === '/api/v1/reports') {
      if (!staffCheck(req, res)) return;
      return send(res, 200, [...reports.values()]);
    }

    if (req.method === 'POST' && path === '/api/v1/reports') {
      const body = await readJson(req);
      if (!body || !body.assistance || !body.location) return fault(res, 422, 'INVALID_INPUT', 'assistance and location required');
      const report = { id: randomUUID(), status: 'new', created_at: new Date().toISOString(), assistance: body.assistance, location: body.location };
      reports.set(report.id, report);
      const token = randomBytes(16).toString('hex');
      trackingTokens.set(report.id, token);
      // The visitor gets the tracking_token once (as in M02's backend); the staff list never includes it.
      return send(res, 201, { ...report, tracking_token: token });
    }

    const m = path.match(/^\/api\/v1\/reports\/([^/]+)\/status$/);
    if (req.method === 'PATCH' && m) {
      if (!staffCheck(req, res)) return;
      const r = reports.get(decodeURIComponent(m[1]));
      if (!r) return fault(res, 404, 'NOT_FOUND', 'Report not found');
      const body = await readJson(req);
      if (!body || !STATUSES.includes(body.status)) return fault(res, 422, 'INVALID_INPUT', 'Invalid status');
      r.status = body.status;
      return send(res, 200, r);
    }

    return fault(res, 404, 'NOT_FOUND', 'No such route');
  });
  return server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 8000;
  createMockServer({
    staffToken: process.env.MOCK_STAFF_TOKEN || 'dev-staff-token',
    seed: process.env.MOCK_SEED !== 'false',
    fail: process.env.MOCK_FAIL || null,
  }).listen(port, () => console.log(`[DEV MOCK BACKEND] http://localhost:${port}/api/v1 (not the real NIDAA backend)`));
}
