// Local integration test. Run from the repo root after starting backend.team.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const root = join(process.cwd(), 'frontend/src/operations');
const require = createRequire(join(root, 'package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite/package.json').replace(/package\.json$/, 'dist/node/index.js')));
const base = 'http://127.0.0.1:8014';
const fetchImpl = (path, options) => fetch(new URL(path, base), { ...options, redirect: 'error' });
const health = (await (await fetchImpl('/api/v1/health')).json()).data;
assert.equal(health.language, 'fixture', 'Only run on the isolated fixture language database');
assert.equal(health.vision, 'loaded');
const staff = (await readFile(process.env.STAFF_TOKEN_FILE ||
  join(process.env.LOCALAPPDATA, 'NIDAA/secrets/staff.txt'), 'utf8')).trim();
const vite = await createServer({ root, configFile: false, server: { middlewareMode: true, hmr: false, watch: null } });
try {
  const ops = await vite.ssrLoadModule('/src/api/client.js');
  const form = new FormData();
  const sample = JSON.parse(await readFile('ai/nlp/contracts/fixtures/assistance_lost.json', 'utf8'));
  form.set('text', sample.request.text);
  form.set('language', 'tr');
  const photo = await readFile('ai/vision/data/test/quba_mosque/Masjid_al-Quba_6171318123_.jpg');
  form.set('image', new Blob([photo], {type: 'image/jpeg'}), 'quba.jpg');
  const response = await fetchImpl('/api/v1/reports', {method: 'POST', body: form});
  assert.equal(response.status, 201);
  const {id, tracking_token, assistance, location} = (await response.json()).data;
  assert.equal(assistance.category, 'lost');
  assert.equal(location.landmark_id, 'quba_mosque');
  console.log('Created:', id, assistance.category, location.landmark_id, location.similarity);
  const rows = await ops.getReports(staff, {fetchImpl});
  assert.equal(rows.invalid, 0);
  assert.equal(rows.reports.find(row => row.id === id)?.status, 'new');
  await assert.rejects(ops.getReports(tracking_token, {fetchImpl}), {kind:'forbidden'});
  for (const status of ['assigned','in_progress','resolved']) {
    const updated = await ops.patchReportStatus(staff, id, status, {fetchImpl});
    const visitor = await fetchImpl('/api/v1/reports/' + id, {headers:{Authorization:'Bearer ' + tracking_token}});
    const body = (await visitor.json()).data;
    assert.equal(updated.status, status);
    assert.equal(body.status, status);
    assert.equal('tracking_token' in body, false);
    console.log('Staff and visitor:', status);
  }
} finally {
  await vite.close();
}
