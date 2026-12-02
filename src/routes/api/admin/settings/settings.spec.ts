import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createAdminClient: vi.fn() }));
vi.mock('$lib/server/supabase', () => ({ createAdminClient: mocks.createAdminClient }));

import { DEFAULT_SETTINGS } from '$lib/site-settings';
import { clearSettingsCache, DEFAULT_ORDER_RECIPIENTS } from '$lib/server/site-settings';
import { GET, PUT } from './+server';

const admin = { isAdmin: true, user: { id: 1 } };

function put(body: unknown, locals: unknown = admin) {
  const request = new Request('http://localhost/api/admin/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return PUT({ locals, request } as never);
}

function mockDb({ row = null as unknown, error = null as unknown } = {}) {
  const upsert = vi.fn().mockResolvedValue({ error });
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error });
  mocks.createAdminClient.mockReturnValue({
    from: () => ({ upsert, select: () => ({ eq: () => ({ maybeSingle }) }) }),
  });
  return { upsert };
}

describe('/api/admin/settings', () => {
  beforeEach(() => {
    mocks.createAdminClient.mockReset();
    clearSettingsCache();
  });

  it('rejects non-admins without touching the database', async () => {
    const locals = { isAdmin: false, user: { id: 2 } };
    expect((await put(DEFAULT_SETTINGS, locals)).status).toBe(403);
    expect((await GET({ locals, setHeaders: vi.fn() } as never)).status).toBe(403);
    expect(mocks.createAdminClient).not.toHaveBeenCalled();
  });

  it('saves valid settings', async () => {
    const { upsert } = mockDb();
    const response = await put({ ...DEFAULT_SETTINGS, announcement: 'Închis luni' });

    expect(response.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, updated_by: 1, settings: expect.objectContaining({ announcement: 'Închis luni' }) })
    );
  });

  it.each([
    ['closing before opening', { hours: [{ open: '17:00', close: '09:00' }, null, null, null, null, null, null] }],
    ['a short week', { hours: [null] }],
    ['a script link', { hambarUrl: 'javascript:alert(1)' }],
    ['no order recipients', { orderRecipients: [] }],
    ['a bad contact email', { contactEmail: 'nu' }],
    ['a negative delivery fee', { deliveryFee: -1 }],
    ['a missing free-delivery threshold', { freeDeliveryFrom: '' }],
    ['a non-boolean Hambar switch', { hambarVisible: 'da' }],
  ])('rejects %s', async (_name, override) => {
    const { upsert } = mockDb();
    expect((await put({ ...DEFAULT_SETTINGS, ...override })).status).toBe(400);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('explains that the migration is missing', async () => {
    mockDb({ error: { code: 'PGRST205', message: 'not found' } });
    const response = await put(DEFAULT_SETTINGS);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain('20261130_site_settings.sql');
  });

  it('serves defaults when the table cannot be read', async () => {
    mockDb({ error: { code: '42P01', message: 'missing' } });
    const response = await GET({ locals: admin, setHeaders: vi.fn() } as never);
    expect((await response.json()).settings).toEqual({ ...DEFAULT_SETTINGS, orderRecipients: DEFAULT_ORDER_RECIPIENTS });
  });
});
