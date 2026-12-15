// @vitest-environment node
// Contract check: fixtures and live HTTP responses must parse against contract/report.schema.json.
// Runs against the dev mock backend by default. Point it at M02's real backend with
//   CONTRACT_BASE_URL=http://localhost:8000 CONTRACT_STAFF_TOKEN=... npm test
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fixtures from '../fixtures/reports.dev.json';
import { validateReport, validateEnvelope, describeErrors } from '../src/api/validate.js';
import { createMockServer } from '../dev/mock-server.mjs';

const expectValid = (validator, value) => {
  const ok = validator(value);
  expect(ok, describeErrors(validator)).toBe(true);
};

describe('fixtures (DEV ONLY) match the report schema', () => {
  it.each(fixtures.reports.map((r) => [r.id, r]))('%s', (_id, r) => expectValid(validateReport, r));
});

describe('schema rejects contract violations', () => {
  const base = fixtures.reports[0];
  it.each([
    ['bad category', { ...base, assistance: { ...base.assistance, category: 'fire' } }],
    ['bad report status', { ...base, status: 'closed' }],
    ['lat without lng', { ...base, location: { ...base.location, lng: null } }],
    ['non-uuid id', { ...base, id: '42' }],
    ['non ISO created_at', { ...base, created_at: '15/12/2026' }],
    ['bad location source', { ...base, location: { ...base.location, source: 'wifi' } }],
  ])('%s', (_name, value) => expect(validateReport(value)).toBe(false));
});

describe('live HTTP responses match the envelope and report schema', () => {
  const external = process.env.CONTRACT_BASE_URL;
  const token = process.env.CONTRACT_STAFF_TOKEN || 'dev-staff-token';
  let server;
  let base;

  beforeAll(async () => {
    if (external) { base = external.replace(/\/$/, ''); return; }
    server = createMockServer({ staffToken: token });
    await new Promise((r) => server.listen(0, r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => server && new Promise((r) => server.close(r)));

  const call = (path, init = {}) => fetch(`${base}/api/v1${path}`, init).then(async (res) => ({ status: res.status, body: await res.json() }));
  const auth = { Authorization: `Bearer ${token}` };

  it(`target: ${external ? 'EXTERNAL ' + external : 'DEV MOCK BACKEND (not M02 backend)'}`, () => expect(base).toBeTruthy());

  it('GET /reports without a token -> 401 error envelope', async () => {
    const { status, body } = await call('/reports');
    expect(status).toBe(401);
    expectValid(validateEnvelope, body);
    expect(body.ok).toBe(false);
  });

  it('GET /reports with a non-staff token -> 403 error envelope', async () => {
    const { status, body } = await call('/reports', { headers: { Authorization: 'Bearer not-staff' } });
    expect(status).toBe(403);
    expectValid(validateEnvelope, body);
  });

  it('GET /reports (staff) -> 200, every report valid, no tracking token', async () => {
    const { status, body } = await call('/reports', { headers: auth });
    expect(status).toBe(200);
    expectValid(validateEnvelope, body);
    expect(Array.isArray(body.data)).toBe(true);
    for (const r of body.data) {
      expectValid(validateReport, r);
      expect(Object.keys(r).some((k) => /token/i.test(k))).toBe(false);
    }
  });

  it('PATCH /reports/{id}/status -> 200 with a valid report; bad status -> 422; unknown id -> 404', async () => {
    const list = await call('/reports', { headers: auth });
    const id = list.body.data[0].id;
    const patch = (rid, s) => call(`/reports/${rid}/status`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: s }) });

    const ok = await patch(id, 'in_progress');
    expect(ok.status).toBe(200);
    expectValid(validateEnvelope, ok.body);
    expectValid(validateReport, ok.body.data);
    expect(ok.body.data.status).toBe('in_progress');

    const bad = await patch(id, 'closed');
    expect(bad.status).toBe(422);
    expectValid(validateEnvelope, bad.body);

    const missing = await patch('00000000-0000-4000-8000-000000000000', 'resolved');
    expect(missing.status).toBe(404);
    expectValid(validateEnvelope, missing.body);
  });

  // Dev mock only: M02's real POST /reports takes multipart/form-data and runs the engines.
  it.skipIf(Boolean(external))('mock POST /reports returns tracking_token once; the staff list never does', async () => {
    const sample = structuredClone(fixtures.reports[0]);
    const created = await call('/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assistance: sample.assistance, location: sample.location }),
    });
    expect(created.status).toBe(201);
    expect(typeof created.body.data.tracking_token).toBe('string');
    expect(created.body.data).not.toHaveProperty('follow_up_token');
    const list = await call('/reports', { headers: auth });
    const listed = list.body.data.find((r) => r.id === created.body.data.id);
    expect(listed).toBeTruthy();
    expect(JSON.stringify(list.body)).not.toContain(created.body.data.tracking_token);
  });

  it('PATCH without a token -> 401', async () => {
    const { status } = await call(`/reports/${fixtures.reports[0].id}/status`, { method: 'PATCH', body: '{"status":"new"}' });
    expect(status).toBe(401);
  });
});
