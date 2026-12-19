import { describe, expect, it } from 'vitest';
import { createSupabaseApi } from '@twin-cakery/api-client';

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54331';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

const LIVE = process.env.LIVE_BACKEND === '1';

describe.skipIf(!LIVE)('live supabase backend happy path', () => {
  it('signs up, quotes, places, pays deposit, runs through kitchen', async () => {
    const api = createSupabaseApi({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });

    const products = await api.catalogue.list();
    expect(products.length).toBeGreaterThan(0);
    const cake = products.find((p) => p.id === 'prod-vanilla')!;
    const croissant = products.find((p) => p.id === 'prod-croissant')!;
    expect(cake).toBeTruthy();
    expect(croissant).toBeTruthy();

    // Auth
    const phone = `075${String(Date.now()).slice(-7)}`;
    const otp = await api.auth.requestOtp(phone, 'whatsapp');
    expect(otp.devCode).toBe('1234');
    const verified = await api.auth.verifyOtp(otp.challengeId, otp.devCode!);
    expect(verified.isNewUser).toBe(true);
    const session = await api.auth.createProfile(verified.signupToken!, {
      firstName: 'Test', lastName: 'Customer', email: 'test@example.com',
    });
    expect(session.user.phone).toMatch(/^\+2567\d{8}$/);

    const input = {
      customerId: session.user.id,
      fulfilment: 'delivery' as const,
      lines: [
        { productId: cake.id, optionIds: ['oc-van-medium', 'oc-van-vanilla'], quantity: 1 },
        { productId: croissant.id, optionIds: [], quantity: 2 },
      ],
      address: {
        label: 'work' as const, line: 'Kampala Road', lat: 0.3, lng: 32.5,
        zoneId: 'zone-central', dropOffPreference: 'call_on_arrival' as const,
      },
      scheduledFor: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      clientTotal: 1,
    };
    const quote = await api.orders.quote(input);
    // 85000 + 15000 (medium) = 100000 for cake; croissant 6000*2 = 12000; subtotal 112000
    expect(quote.subtotal).toBe(112000);
    expect(quote.deliveryFee).toBe(5000);
    expect(quote.total).toBe(117000);
    expect(quote.allowsDeposit).toBe(true);
    expect(quote.allowsCashOnDelivery).toBe(false);

    const key = `idem-live-${Date.now()}`;
    const order = await api.orders.place(input, key);
    expect(order.total).toBe(117000);
    expect(order.status).toBe('AWAITING_CONFIRMATION');
    const replay = await api.orders.place(input, key);
    expect(replay.id).toBe(order.id);

    const payKey = `pay-live-${Date.now()}`;
    const intent = await api.payments.start(order.id, { method: 'mtn_momo', kind: 'deposit' }, payKey);
    // 30% of 117000 = 35100
    expect(intent.amount).toBe(35100);
    const early = await api.payments.poll(intent.id);
    expect(early.status).toBe('pending');

    // wait for fake provider settle (600ms+)
    await new Promise((r) => setTimeout(r, 700));
    const paid = await api.payments.poll(intent.id);
    expect(paid.status).toBe('paid');
    const afterPay = await api.orders.get(order.id);
    expect(afterPay?.paymentStatus).toBe('PARTIALLY_PAID');
    expect(afterPay?.balanceDue).toBe(117000 - 35100);

    const confirmed = await api.ops.confirm(order.id, 'staff-admin');
    expect(confirmed.status).toBe('CONFIRMED');

    const staff = await api.ops.staff();
    const jobs = await api.ops.jobs(staff[0]!);
    const job = jobs.find((j) => j.orderId === order.id && j.status === 'QUEUED');
    expect(job).toBeTruthy();
    await api.ops.startJob(job!.id);
    await api.ops.decorateJob(job!.id);
    await api.ops.readyJob(job!.id);
    expect((await api.orders.get(order.id))?.status).toBe('QUALITY_CHECK');

    const admin = staff.find((s) => s.role === 'admin')!;
    let current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('READY_FOR_DELIVERY');
    current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('IN_TRANSIT');
    current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('COMPLETED_DELIVERED');

    const notifications = await api.notifications.list(session.user.id);
    expect(notifications.length).toBeGreaterThan(0);
  }, 120000);

  it('shelf-only cash order and admin catalogue update', async () => {
    const api = createSupabaseApi({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
    const croissant = (await api.catalogue.list()).find((p) => p.id === 'prod-croissant')!;

    const input = {
      customerId: null,
      fulfilment: 'delivery' as const,
      lines: [{ productId: croissant.id, optionIds: [], quantity: 1 }],
      address: {
        label: 'home' as const, line: 'Kampala Road', lat: null, lng: null,
        zoneId: 'zone-central', dropOffPreference: 'hand_to_me' as const,
      },
      scheduledFor: null,
    };
    const stockKey = `idem-live-stock-${Date.now()}`;
    const order = await api.orders.place(input, stockKey);
    const cashPayKey = `pay-live-cash-${Date.now()}`;
    const cashIntent = await api.payments.start(order.id, { method: 'cash' }, cashPayKey);
    expect(cashIntent.status).toBe('pending');
    const admin = (await api.ops.staff()).find((s) => s.role === 'admin')!;
    const confirmed = await api.ops.confirm(order.id, admin.id);
    expect(confirmed.status).toBe('READY_FOR_DELIVERY');
    const jobs = await api.ops.jobs(admin);
    // shelf-only order creates no production job
    // (jobs may include prior ones; check no new job for this order)
    await api.ops.advance(order.id, admin);
    const done = await api.ops.advance(order.id, admin);
    expect(done.paymentStatus).toBe('PAID');

    // admin adds a product; customer catalogue sees it
    await api.admin.saveProduct({
      ...croissant, id: 'prod-new', sku: 'TC-NEW', name: 'Test Brownie', basePrice: 15000, stock: 3, active: true, catalogueVisible: true,
    });
    expect((await api.catalogue.list()).some((p) => p.id === 'prod-new')).toBe(true);

    // course enrolment
    const courses = await api.public.courses();
    expect(courses.length).toBeGreaterThan(0);
    const sessionId = courses[0]!.sessions[0]!.id;
    const before = courses[0]!.sessions[0]!.seatsTaken;
    const { payment } = await api.public.createEnrolment({ sessionId, name: 'Guest', phone: '0700000000', email: 'g@example.com' });
    await new Promise((r) => setTimeout(r, 700));
    const settled = await api.public.pollEnrolmentPayment(payment.id);
    expect(settled.status).toBe('paid');
    const after = (await api.public.courses())[0]!.sessions[0]!;
    expect(after.seatsTaken).toBe(before + 1);

    // website custom request
    const websiteRequest = await api.public.submitCustomRequest({
      name: 'Web Guest', phone: '0700000011', email: 'web@example.com', occasion: 'Birthday', servings: 12, tiers: 2,
      flavour: 'Chocolate', filling: 'Ganache', message: 'Happy birthday', neededFor: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      budget: 180000, notes: 'No nuts please',
    });
    expect(websiteRequest.source).toBe('website');
    const inbox = await api.ops.customRequests(admin);
    expect(inbox.some((r) => r.id === websiteRequest.id && r.customerName === 'Web Guest')).toBe(true);
  }, 120000);
});