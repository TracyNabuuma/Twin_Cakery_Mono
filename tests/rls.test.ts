import { describe, expect, it } from 'vitest';

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54331';
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const LIVE = process.env.LIVE_BACKEND === '1';

async function rest(path: string, key: string, method = 'GET') {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

describe.skipIf(!LIVE)('rls', () => {
  it('anon can read products', async () => {
    const { status, body } = await rest('products?select=id&limit=1', ANON_KEY);
    expect(status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect((body as any[]).length).toBeGreaterThan(0);
  });

  it('anon cannot read orders', async () => {
    const { status, body } = await rest('orders?select=id&limit=1', ANON_KEY);
    // RLS denies: either empty array or 401/403
    if (status === 200) {
      expect(Array.isArray(body)).toBe(true);
      expect((body as any[]).length).toBe(0);
    } else {
      expect([401, 403, 404]).toContain(status);
    }
  });

  it('anon cannot read customers', async () => {
    const { status, body } = await rest('customers?select=id&limit=1', ANON_KEY);
    if (status === 200) {
      expect(Array.isArray(body)).toBe(true);
      expect((body as any[]).length).toBe(0);
    } else {
      expect([401, 403, 404]).toContain(status);
    }
  });

  it('anon can read option groups and choices', async () => {
    const og = await rest('option_groups?select=id&limit=1', ANON_KEY);
    const oc = await rest('option_choices?select=id&limit=1', ANON_KEY);
    expect(og.status).toBe(200);
    expect(oc.status).toBe(200);
  });

  it('anon cannot insert into enrolments', async () => {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/enrolments`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}`, 'content-type': 'application/json', prefer: 'return=minimal' },
      body: JSON.stringify({ id: 'rls-test-enrol', session_id: 'sess-basics-1', name: 'X', phone: '0700000000' }),
    });
    expect([401, 403, 400]).toContain(res.status);
  });
});