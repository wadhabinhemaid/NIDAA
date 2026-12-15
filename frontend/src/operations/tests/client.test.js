import { describe, it, expect, vi } from 'vitest';
import fixtures from '../fixtures/reports.dev.json';
import { getReports, patchReportStatus, ApiError } from '../src/api/client.js';

const jsonRes = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const okEnv = (data) => ({ ok: true, data, error: null });
const errEnv = (code) => ({ ok: false, data: null, error: { code, message: code } });

async function kindOf(promise) {
  try { await promise; } catch (e) { expect(e).toBeInstanceOf(ApiError); return e.kind; }
  throw new Error('expected rejection');
}

describe('getReports', () => {
  it('calls /api/v1/reports with a Bearer staff token and returns valid reports', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, okEnv(fixtures.reports)));
    const res = await getReports('tok', { fetchImpl });
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/v1/reports');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(res.reports).toHaveLength(fixtures.reports.length);
    expect(res.invalid).toBe(0);
  });

  it('strips the visitor tracking_token from every report', async () => {
    const withToken = fixtures.reports.map((r) => ({ ...r, tracking_token: 'VISITOR-SECRET' }));
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, okEnv(withToken)));
    const res = await getReports('tok', { fetchImpl });
    expect(JSON.stringify(res)).not.toContain('VISITOR-SECRET');
  });

  it('skips reports that break the contract and counts them', async () => {
    const bad = [{ ...fixtures.reports[0], assistance: { ...fixtures.reports[0].assistance, priority: 'critical' } }, fixtures.reports[1]];
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, okEnv(bad)));
    const res = await getReports('tok', { fetchImpl });
    expect(res.reports.map((r) => r.id)).toEqual([fixtures.reports[1].id]);
    expect(res.invalid).toBe(1);
  });

  it('rejects half-null coordinates as a contract violation', async () => {
    const half = { ...fixtures.reports[0], location: { ...fixtures.reports[0].location, lng: null } };
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, okEnv([half])));
    expect((await getReports('tok', { fetchImpl })).invalid).toBe(1);
  });

  it.each([
    [401, 'unauthorized'], [403, 'forbidden'], [404, 'not_found'], [422, 'invalid_input'], [400, 'invalid_input'], [503, 'unavailable'], [500, 'server'],
  ])('maps HTTP %i to %s', async (status, kind) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(status, errEnv('X')));
    expect(await kindOf(getReports('tok', { fetchImpl }))).toBe(kind);
  });

  it('maps a thrown fetch to network', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await kindOf(getReports('tok', { fetchImpl }))).toBe('network');
  });

  it('maps a non-JSON 200 or a bad envelope to contract', async () => {
    const notJson = { ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } };
    expect(await kindOf(getReports('tok', { fetchImpl: vi.fn().mockResolvedValue(notJson) }))).toBe('contract');
    const noEnvelope = jsonRes(200, fixtures.reports);
    expect(await kindOf(getReports('tok', { fetchImpl: vi.fn().mockResolvedValue(noEnvelope) }))).toBe('contract');
  });
});

describe('patchReportStatus', () => {
  it('PATCHes /api/v1/reports/{id}/status with {"status"} and returns the report', async () => {
    const updated = { ...fixtures.reports[0], status: 'assigned' };
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, okEnv(updated)));
    const out = await patchReportStatus('tok', updated.id, 'assigned', { fetchImpl });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`/api/v1/reports/${updated.id}/status`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ status: 'assigned' });
    expect(out.status).toBe('assigned');
  });
});
