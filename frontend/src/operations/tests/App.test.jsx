import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fixtures from '../fixtures/reports.dev.json';
import { App } from '../src/App.jsx';
import { ApiError } from '../src/api/client.js';
import * as httpApi from '../src/api/client.js';
import { mapPlacement } from '../src/lib/reports.js';

// Leaflet needs a real layout engine; jsdom has none. Replace the map with a probe that lists
// exactly what MapView would draw (same placement rule) and which marker is selected.
vi.mock('../src/components/MapView.jsx', () => ({
  MapView: ({ reports, selectedId, onSelect }) => (
    <div>
      <ul data-testid="map-probe">
        {reports.filter((r) => mapPlacement(r)).map((r) => (
          <li key={r.id} data-id={r.id} data-selected={r.id === selectedId}>
            <button type="button" onClick={() => onSelect(r.id)}>marker {mapPlacement(r)}</button>
          </li>
        ))}
      </ul>
      <span data-testid="unmapped-count">{reports.filter((r) => !mapPlacement(r)).length}</span>
    </div>
  ),
}));

const R = fixtures.reports;
const clone = () => structuredClone(R);
const fakeApi = (overrides = {}) => ({
  getReports: vi.fn().mockResolvedValue({ reports: clone(), invalid: 0 }),
  patchReportStatus: vi.fn(async (_t, id, status) => ({ ...clone().find((r) => r.id === id), status })),
  ...overrides,
});

async function signIn(api, opts = {}) {
  const user = userEvent.setup();
  render(<App api={api} pollMs={60000} {...opts} />);
  await user.type(screen.getByLabelText('رمز الدخول'), 'staff-test-token');
  await user.click(screen.getByRole('button', { name: 'دخول' }));
  return user;
}
const rowFor = (id) => screen.getAllByTestId('report-row').find((r) => r.dataset.reportId === id);
async function openReport(user, id) {
  await screen.findAllByTestId('report-row');
  await user.click(rowFor(id));
  return screen.getByTestId('report-drawer');
}

describe('staff guard', () => {
  it('shows the login screen, not data, until a token is accepted', () => {
    const api = fakeApi();
    render(<App api={api} pollMs={60000} />);
    expect(screen.getByRole('heading', { name: 'دخول الموظفين' })).toBeInTheDocument();
    expect(screen.queryAllByTestId('report-row')).toHaveLength(0);
    expect(screen.queryByTestId('live-indicator')).toBeNull();
    expect(api.getReports).not.toHaveBeenCalled();
  });

  it('rejects a token that gets 401 and stays on login', async () => {
    const api = fakeApi({ getReports: vi.fn().mockRejectedValue(new ApiError('unauthorized', { status: 401 })) });
    await signIn(api);
    expect(await screen.findByRole('alert')).toHaveTextContent('401');
    expect(sessionStorage.getItem('nidaa.ops.staffToken')).toBeNull();
  });

  it('returns to login with a 403 message if the session loses staff access', async () => {
    const getReports = vi.fn()
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 }) // login check
      .mockRejectedValue(new ApiError('forbidden', { status: 403 }));
    await signIn(fakeApi({ getReports }));
    expect(await screen.findByRole('alert')).toHaveTextContent('403');
    expect(screen.getByRole('heading', { name: 'دخول الموظفين' })).toBeInTheDocument();
  });
});

describe('top bar and summary cards', () => {
  it('shows a live indicator with last-updated time and a logout button', async () => {
    await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    const live = screen.getByTestId('live-indicator');
    expect(live).toHaveTextContent('مباشر');
    expect(live.querySelector('time').textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(live).toHaveTextContent('التوقيت العالمي');
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeInTheDocument();
  });

  it('counts total, urgent, unassigned and resolved', async () => {
    await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    expect(screen.getByTestId('card-total')).toHaveTextContent('5');
    expect(screen.getByTestId('card-urgent')).toHaveTextContent('1');
    expect(screen.getByTestId('card-unassigned')).toHaveTextContent('2');
    expect(screen.getByTestId('card-resolved')).toHaveTextContent('1');
  });

  it('clicking a card applies its filter; total clears filters', async () => {
    const user = await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    await user.click(screen.getByTestId('card-unassigned'));
    expect(screen.getAllByTestId('report-row')).toHaveLength(2);
    expect(screen.getByTestId('card-unassigned')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('الحالة')).toHaveValue('new');
    await user.click(screen.getByTestId('card-urgent'));
    expect(screen.getAllByTestId('report-row')).toHaveLength(1);
    await user.click(screen.getByTestId('card-total'));
    expect(screen.getAllByTestId('report-row')).toHaveLength(5);
  });
});

describe('list, filters and search', () => {
  it('shows skeleton rows while the first load is pending', async () => {
    let resolve;
    const getReports = vi.fn()
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 })
      .mockImplementationOnce(() => new Promise((r) => { resolve = r; }));
    await signIn(fakeApi({ getReports }));
    expect(await screen.findAllByTestId('skeleton-row')).not.toHaveLength(0);
    resolve({ reports: clone(), invalid: 0 });
    expect(await screen.findAllByTestId('report-row')).toHaveLength(5);
    expect(screen.queryAllByTestId('skeleton-row')).toHaveLength(0);
  });

  it('lists reports urgent first with category, priority, route, status, created_at (UTC)', async () => {
    await signIn(fakeApi());
    const rows = await screen.findAllByTestId('report-row');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('عاجل');
    expect(rows[0]).toHaveTextContent('طبي');
    expect(rows[0]).toHaveTextContent('الدعم الطبي');
    expect(rows[0]).toHaveTextContent('مُسند');
    expect(rows[0]).toHaveTextContent('2026-12-15 08:20:00Z');
    expect(rows[1]).toHaveTextContent('مرتفع');
    expect(rows[4]).toHaveTextContent('عادي');
  });

  it('maps only matched-landmark and gps reports; unknown/null stay list-only', async () => {
    await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    const mapped = within(screen.getByTestId('map-probe')).getAllByRole('listitem').map((li) => li.dataset.id).sort();
    expect(mapped).toEqual([R[0].id, R[1].id, R[3].id].sort());
    expect(screen.getByTestId('unmapped-count')).toHaveTextContent('2');
  });

  it('filters by category, priority and status, shows chips, and clears all', async () => {
    const user = await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    await user.selectOptions(screen.getByLabelText('الفئة'), 'mobility');
    expect(screen.getAllByTestId('report-row')).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText('الأولوية'), 'urgent');
    expect(screen.getByTestId('empty-state')).toHaveTextContent('لا توجد بلاغات تطابق البحث أو التصفية.');
    const chips = screen.getByTestId('active-filters');
    expect(chips).toHaveTextContent('الفئة: تنقّل');
    expect(chips).toHaveTextContent('الأولوية: عاجل');
    await user.click(within(chips).getByRole('button', { name: /إزالة التصفية: الأولوية/ }));
    expect(screen.getAllByTestId('report-row')).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText('الحالة'), 'resolved');
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    await user.click(within(chips).getByRole('button', { name: 'مسح الكل' }));
    expect(screen.getAllByTestId('report-row')).toHaveLength(5);
  });

  it('searches text, translation and landmark', async () => {
    const user = await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    await user.type(screen.getByLabelText('بحث'), 'quba');
    expect(screen.getAllByTestId('report-row').map((r) => r.dataset.reportId)).toEqual([R[3].id]);
    expect(screen.getByTestId('active-filters')).toHaveTextContent('quba');
  });

  it('shows empty state for an empty list', async () => {
    await signIn(fakeApi({ getReports: vi.fn().mockResolvedValue({ reports: [], invalid: 0 }) }));
    expect(await screen.findByTestId('empty-state')).toHaveTextContent('لا توجد بلاغات حتى الآن.');
  });

  it.each([
    ['unavailable', '503'],
    ['network', 'تعذر الاتصال'],
  ])('keeps last data and shows %s error on a failed refresh', async (kind, text) => {
    const getReports = vi.fn()
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 }) // login check
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 }) // first load
      .mockRejectedValue(new ApiError(kind));
    await signIn(fakeApi({ getReports }), { pollMs: 40 });
    await screen.findAllByTestId('report-row');
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getAllByTestId('report-row')).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeInTheDocument();
    expect(screen.getByTestId('live-indicator')).toHaveTextContent('متوقف');
  });
});

describe('map selection', () => {
  it('selecting a row highlights its marker; clicking a marker opens its row', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[0].id);
    const probe = screen.getByTestId('map-probe');
    expect(probe.querySelector(`[data-id="${R[0].id}"]`)).toHaveAttribute('data-selected', 'true');
    expect(rowFor(R[0].id)).toHaveAttribute('aria-selected', 'true');
    await user.click(within(probe.querySelector(`[data-id="${R[3].id}"]`)).getByRole('button'));
    expect(rowFor(R[3].id)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('location-detail')).toHaveTextContent('Quba Mosque');
  });
});

describe('details drawer', () => {
  it('shows chips, texts, review flag, approximate location and UTC + Riyadh time', async () => {
    const user = await signIn(fakeApi());
    const drawer = await openReport(user, R[0].id);
    expect(within(drawer).getByText('عادي')).toBeInTheDocument();
    expect(within(drawer).getAllByText('جديد').length).toBeGreaterThan(0);
    expect(screen.getByTestId('original-text')).toHaveTextContent('Kayboldum');
    expect(screen.getByTestId('arabic-text')).toHaveTextContent('أنا تائه');
    expect(screen.getByTestId('reply')).toHaveTextContent('Endişelenmeyin');
    expect(screen.getByTestId('needs-review')).toHaveTextContent('لا');
    expect(screen.getByTestId('location-detail')).toHaveTextContent('تقريبي');
    expect(screen.getByTestId('created-utc')).toHaveTextContent('2026-12-15T08:10:00Z');
    expect(screen.getByTestId('created-riyadh')).toHaveTextContent('11:10');
    // Details panel values are direction-isolated so mixed Arabic / English text keeps its punctuation.
    expect(screen.getByTestId('landmark-name').textContent).toBe('\u2068Al-Masjid an-Nabawi\u2069');
    expect(screen.getByTestId('created-utc').textContent).toBe('\u20682026-12-15T08:10:00Z\u2069');
    expect(screen.getByTestId('location-detail').textContent).toContain('\u2068(24.4672, 39.6111)\u2069');
  });

  it('hides the Arabic translation when the original is Arabic', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[2].id);
    expect(screen.getByTestId('original-text')).toHaveTextContent('كرسي متحرك');
    expect(screen.queryByTestId('arabic-text')).toBeNull();
    expect(screen.getByTestId('location-detail')).toHaveTextContent('الموقع غير معروف');
  });

  it('shows the needs-review chip and visitor GPS label', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[1].id);
    expect(screen.getByTestId('needs-review-chip')).toBeInTheDocument();
    expect(screen.getByTestId('location-detail')).toHaveTextContent('موقع جهاز الزائر');
  });

  it('closes with Escape and the close button, returning focus to the row', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[0].id);
    expect(screen.getByRole('button', { name: 'إغلاق' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('report-drawer')).toBeNull();
    await waitFor(() => expect(rowFor(R[0].id)).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('report-drawer')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'إغلاق' }));
    expect(screen.queryByTestId('report-drawer')).toBeNull();
  });
});

describe('status change', () => {
  it('ignores a stale poll that finishes after a successful status change', async () => {
    let release;
    const delayed = new Promise(resolve => { release = resolve; });
    const snapshot = { reports: clone(), invalid: 0 };
    const getReports = vi.fn().mockResolvedValueOnce(snapshot)
      .mockResolvedValueOnce(snapshot).mockReturnValue(delayed);
    const user = await signIn(fakeApi({ getReports }), { pollMs: 30 });
    await openReport(user, R[2].id);
    await waitFor(() => expect(getReports).toHaveBeenCalledTimes(3));
    await user.selectOptions(screen.getByLabelText('تغيير الحالة إلى'), 'resolved');
    await user.click(screen.getByRole('button', { name: 'تغيير الحالة' }));
    await user.click(screen.getByRole('button', { name: 'تأكيد' }));
    expect(await screen.findByText('تم تحديث الحالة.')).toBeInTheDocument();
    getReports.mockImplementation(() => new Promise(() => {}));
    await act(async () => { release(snapshot); });
    expect(rowFor(R[2].id)).toHaveTextContent('تم الحل');
  });
  it('requires confirmation, PATCHes, updates row, timeline and audit log', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await openReport(user, R[2].id);
    await user.selectOptions(screen.getByLabelText('تغيير الحالة إلى'), 'resolved');
    await user.click(screen.getByRole('button', { name: 'تغيير الحالة' }));
    expect(api.patchReportStatus).not.toHaveBeenCalled();
    expect(screen.getByText('هل تريد تغيير الحالة من «جديد» إلى «تم الحل»؟')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'تأكيد' }));
    expect(api.patchReportStatus).toHaveBeenCalledWith('staff-test-token', R[2].id, 'resolved');
    expect(await screen.findByText('تم تحديث الحالة.')).toBeInTheDocument();
    expect(rowFor(R[2].id)).toHaveTextContent('تم الحل');
    expect(screen.getByTestId('timeline')).toHaveTextContent('بواسطتك');
    expect(screen.getByTestId('audit-log')).toHaveTextContent('تغيير الحالة: جديد ← تم الحل');
  });

  it('cancel does not call PATCH', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await openReport(user, R[2].id);
    await user.selectOptions(screen.getByLabelText('تغيير الحالة إلى'), 'assigned');
    await user.click(screen.getByRole('button', { name: 'تغيير الحالة' }));
    await user.click(screen.getByRole('button', { name: 'إلغاء' }));
    expect(api.patchReportStatus).not.toHaveBeenCalled();
  });

  it('shows a PATCH failure without breaking the dashboard', async () => {
    const api = fakeApi({ patchReportStatus: vi.fn().mockRejectedValue(new ApiError('unavailable', { status: 503 })) });
    const user = await signIn(api);
    await openReport(user, R[0].id);
    await user.selectOptions(screen.getByLabelText('تغيير الحالة إلى'), 'resolved');
    await user.click(screen.getByRole('button', { name: 'تغيير الحالة' }));
    await user.click(screen.getByRole('button', { name: 'تأكيد' }));
    expect(await within(screen.getByTestId('report-drawer')).findByText(/503/)).toBeInTheDocument();
    expect(screen.getAllByTestId('report-row')).toHaveLength(5);
  });

  it('records a status change made elsewhere as "seen on refresh"', async () => {
    const changed = clone().map((r) => (r.id === R[0].id ? { ...r, status: 'in_progress' } : r));
    const getReports = vi.fn()
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 })
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 })
      .mockResolvedValue({ reports: changed, invalid: 0 });
    const user = await signIn(fakeApi({ getReports }), { pollMs: 40 });
    await openReport(user, R[0].id);
    await waitFor(() => expect(screen.getByTestId('timeline')).toHaveTextContent('ظهر عند التحديث'));
  });
});

describe('simulated routing', () => {
  it('suggests the unit, builds a copyable handoff summary, and on confirm PATCHes assigned + logs audit', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await openReport(user, R[0].id);
    const panel = screen.getByTestId('routing-panel');
    expect(screen.getByTestId('suggested-unit')).toHaveTextContent('فريق خدمة الزوار');
    expect(panel).toHaveTextContent('لا يتم التواصل مع أي جهة خارجية');
    await user.click(within(panel).getByRole('button', { name: /تجهيز ملخص التسليم/ }));
    const box = screen.getByTestId('handoff-summary');
    const lines = within(box).getAllByTestId('handoff-line');
    expect(lines.length).toBeGreaterThanOrEqual(7);
    lines.forEach((l) => expect(l).toHaveAttribute('dir', 'auto')); // Arabic / English / Turkish lines keep their own direction
    // Each shown value is wrapped in FSI … PDI; the Arabic label before the colon is not.
    within(box).getAllByTestId('handoff-value').forEach((v) => expect(v.textContent).toMatch(/^\u2068[\s\S]*\u2069$/));
    const originalLine = lines.find((l) => l.textContent.startsWith('النص الأصلي'));
    expect(originalLine.textContent).toBe(`النص الأصلي (التركية): \u2068${R[0].assistance.original_text}\u2069`);
    expect(box).toHaveTextContent('النص الأصلي (التركية)');
    const summary = box.dataset.copyText;
    expect(summary).toContain('محاكاة');
    expect(summary).toContain('Kayboldum');
    expect(summary).toContain('أنا تائه');
    expect(summary).toContain('Al-Masjid an-Nabawi');
    await user.click(within(panel).getByRole('button', { name: /نسخ/ }));
    expect(await navigator.clipboard.readText()).toBe(summary);
    await user.click(within(panel).getByRole('button', { name: /تأكيد التوجيه/ }));
    expect(api.patchReportStatus).toHaveBeenCalledWith('staff-test-token', R[0].id, 'assigned');
    expect(await screen.findByTestId('routing-done')).toHaveTextContent('لم يتم التواصل مع أي جهة');
    const audit = screen.getByTestId('audit-log');
    expect(audit).toHaveTextContent('محاكاة');
    expect(audit).toHaveTextContent('فريق خدمة الزوار');
    expect(rowFor(R[0].id)).toHaveTextContent('مُسند');
  });

  it('does not regress a report already past "new"; logs the simulated routing only', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await openReport(user, R[3].id); // in_progress
    const panel = screen.getByTestId('routing-panel');
    expect(screen.getByTestId('suggested-unit')).toHaveTextContent('فريق الأمن');
    await user.click(within(panel).getByRole('button', { name: /تجهيز ملخص التسليم/ }));
    await user.click(within(panel).getByRole('button', { name: /دون تغيير الحالة/ }));
    expect(api.patchReportStatus).not.toHaveBeenCalled();
    expect(screen.getByTestId('audit-log')).toHaveTextContent('فريق الأمن');
  });

  it('audit log shows only the last 5 entries', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await openReport(user, R[3].id);
    const panel = screen.getByTestId('routing-panel');
    await user.click(within(panel).getByRole('button', { name: /تجهيز ملخص التسليم/ }));
    for (let i = 0; i < 7; i++) await user.click(within(panel).getByRole('button', { name: /دون تغيير الحالة/ }));
    expect(within(screen.getByTestId('audit-log')).getAllByRole('listitem')).toHaveLength(5);
  });

  it('banner states the simulation and official emergency services without a numeric emergency number', async () => {
    render(<App api={fakeApi()} pollMs={60000} />);
    const banner = screen.getByTestId('simulation-banner');
    expect(banner).toHaveTextContent('محاكاة');
    expect(banner).toHaveTextContent('خدمات الطوارئ الرسمية');
    expect(banner.textContent).not.toMatch(/\d/);
  });
});

describe('language and fixtures', () => {
  it('switches between RTL Arabic and LTR English', async () => {
    const user = await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    expect(document.documentElement.dir).toBe('rtl');
    await user.click(screen.getByRole('button', { name: 'التبديل إلى الإنجليزية' }));
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Operations Dashboard');
    expect(screen.getByTestId('simulation-banner')).toHaveTextContent('official emergency services');
  });

  it('labels fixture mode clearly in both languages', async () => {
    const user = userEvent.setup();
    render(<App api={fakeApi()} usingFixtures pollMs={60000} />);
    expect(screen.getByTestId('fixtures-banner')).toHaveTextContent('بيانات نموذجية للتطوير، وليست بلاغات حقيقية.');
    await user.click(screen.getByRole('button', { name: 'التبديل إلى الإنجليزية' }));
    expect(screen.getByTestId('fixtures-banner')).toHaveTextContent('DEV FIXTURES');
  });
});

describe('tracking token never reaches the DOM (real client, mocked fetch)', () => {
  it('strips tracking_token from the staff view', async () => {
    const body = { ok: true, data: clone().map((r) => ({ ...r, tracking_token: 'VISITOR-SECRET-123' })), error: null };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, status: 200, json: async () => structuredClone(body) }));
    const user = await signIn(httpApi);
    await openReport(user, R[0].id);
    await user.click(within(screen.getByTestId('routing-panel')).getByRole('button', { name: /تجهيز ملخص التسليم/ }));
    expect(document.body.innerHTML).not.toContain('VISITOR-SECRET-123');
    expect(screen.getByTestId('handoff-summary').dataset.copyText).not.toContain('VISITOR-SECRET-123');
    vi.restoreAllMocks();
  });
});

describe('round 3: sorting and quick actions', () => {
  it('sorts by priority by default and shows the current sort; time and status are sortable', async () => {
    const user = await signIn(fakeApi());
    await screen.findAllByTestId('report-row');
    const priHeader = screen.getByTestId('sort-priority').closest('th');
    expect(priHeader).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByTestId('sort-time'));
    expect(screen.getByTestId('sort-time').closest('th')).toHaveAttribute('aria-sort', 'descending');
    expect(priHeader).toHaveAttribute('aria-sort', 'none');
    const times = () => screen.getAllByTestId('report-row').map((r) => r.querySelector('time').textContent);
    expect(times()).toEqual([...times()].sort().reverse());
    await user.click(screen.getByTestId('sort-time'));
    expect(screen.getByTestId('sort-time').closest('th')).toHaveAttribute('aria-sort', 'ascending');
    expect(times()).toEqual([...times()].sort());
    await user.click(screen.getByTestId('sort-status'));
    const order = ['new', 'assigned', 'in_progress', 'resolved'];
    const statuses = screen.getAllByTestId('report-row').map((r) => r.dataset.status);
    expect(statuses).toEqual([...statuses].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  });

  it('quick open opens the drawer; quick assign PATCHes only new reports and confirms with a toast', async () => {
    const api = fakeApi();
    const user = await signIn(api);
    await screen.findAllByTestId('report-row');
    expect(within(rowFor(R[3].id)).getByTestId('quick-assign')).toBeDisabled(); // in_progress
    await user.click(within(rowFor(R[2].id)).getByTestId('quick-assign'));
    expect(api.patchReportStatus).toHaveBeenCalledWith('staff-test-token', R[2].id, 'assigned');
    expect(await screen.findByText('تم إسناد البلاغ')).toBeInTheDocument();
    expect(rowFor(R[2].id)).toHaveTextContent('مُسند');
    expect(screen.queryByTestId('report-drawer')).toBeNull(); // assign does not open the drawer
    await user.click(within(rowFor(R[2].id)).getByTestId('quick-open'));
    expect(screen.getByTestId('audit-log')).toHaveTextContent('إسناد سريع');
  });
});

describe('round 3: new report arrival', () => {
  it('shows a toast, highlights the row and keeps an unopened badge until opened', async () => {
    const extra = { ...structuredClone(R[2]), id: '3f1c2a9e-7b4d-4c1a-9e2f-0a1b2c3d4e99', created_at: '2026-12-15T09:00:00Z' };
    const getReports = vi.fn()
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 }) // login check
      .mockResolvedValueOnce({ reports: clone(), invalid: 0 }) // first load: no toasts for existing reports
      .mockResolvedValue({ reports: [...clone(), extra], invalid: 0 });
    const user = await signIn(fakeApi({ getReports }), { pollMs: 40 });
    await screen.findAllByTestId('report-row');
    const toast = await screen.findByTestId('toast');
    expect(toast).toHaveTextContent('وصل بلاغ جديد');
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
    const row = rowFor(extra.id);
    expect(row).toHaveClass('is-fresh');
    expect(within(row).getByTestId('unopened-badge')).toHaveTextContent('لم يُفتح');
    await user.click(within(toast).getByRole('button', { name: 'فتح' }));
    expect(rowFor(extra.id)).toHaveAttribute('aria-selected', 'true');
    expect(within(rowFor(extra.id)).queryByTestId('unopened-badge')).toBeNull();
  });
});

describe('round 3: keyboard shortcuts', () => {
  it('arrow keys move between reports, Esc closes, / focuses search, ? shows help', async () => {
    const user = await signIn(fakeApi());
    const rows = await screen.findAllByTestId('report-row');
    await user.keyboard('{ArrowDown}');
    expect(rows[0]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowDown}');
    expect(rowFor(rows[1].dataset.reportId)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowUp}');
    expect(rowFor(rows[0].dataset.reportId)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('report-drawer')).toBeNull();
    await user.keyboard('?');
    expect(screen.getByTestId('shortcuts-panel')).toHaveTextContent('Esc');
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('shortcuts-panel')).toBeNull();
    await user.keyboard('/');
    expect(screen.getByLabelText('بحث')).toHaveFocus();
    await user.keyboard('?'); // typing in the search box is not a shortcut
    expect(screen.queryByTestId('shortcuts-panel')).toBeNull();
    expect(screen.getByLabelText('بحث')).toHaveValue('?');
  });

  it('closing the drawer does not steal focus back from the search box ("Esc" then "/" quickly)', async () => {
    const user = await signIn(fakeApi());
    await user.click(screen.getAllByTestId('report-row')[0]);
    expect(await screen.findByTestId('report-drawer')).toBeInTheDocument();
    // Both keys before the next animation frame, like a fast keyboard user.
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: '/' });
    expect(screen.getByLabelText('بحث')).toHaveFocus();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(screen.getByLabelText('بحث')).toHaveFocus();
  });
});

describe('round 3: theme, language names, wording', () => {
  it('toggles dark mode on the document and remembers it', async () => {
    const user = await signIn(fakeApi());
    const btn = screen.getByTestId('theme-toggle');
    expect(document.documentElement.dataset.theme).toBe('light');
    await user.click(btn);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('nidaa.ops.theme')).toBe('dark');
    await user.click(btn);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('names the original language instead of showing its code', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[0].id);
    const drawer = screen.getByTestId('report-drawer');
    expect(drawer).toHaveTextContent('النص الأصلي · \u2068التركية\u2069');
    expect(drawer.textContent).not.toMatch(/· tr\b/);
  });

  it('shows the simulation as a visible Arabic chip, never as [SIMULATION]', async () => {
    const user = await signIn(fakeApi());
    await openReport(user, R[0].id);
    expect(document.body.textContent).not.toMatch(/\[|SIMULATION/);
    const chips = within(screen.getByTestId('routing-panel')).getAllByText('محاكاة');
    expect(chips.length).toBeGreaterThan(0);
  });
});
