import { describe, expect, it } from 'vitest';
import { createStubApi, type StorageLike } from '@twin-cakery/api-client';

function freshStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    async getItem(key) { return map.get(key) ?? null; },
    async setItem(key, value) { map.set(key, value); },
    async removeItem(key) { map.delete(key); },
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('stub api happy path', () => {
  it('signs up, places an order, takes a deposit and runs it through the kitchen', async () => {
    const api = await createStubApi({ storage: freshStorage() });

    // Catalogue seeded with Twin Cakery products
    const products = await api.catalogue.list();
    expect(products.length).toBeGreaterThan(10);
    const cake = products.find((p) => p.id === 'p-classic-vanilla')!;
    const croissant = products.find((p) => p.id === 'p-croissant')!;

    // Auth: OTP -> new account -> personal info
    const otp = await api.auth.requestOtp('0750000111', 'whatsapp');
    expect(otp.channel).toBe('whatsapp');
    expect(otp.devCode).toBe('1234');
    const verified = await api.auth.verifyOtp(otp.challengeId, otp.devCode!);
    expect(verified.isNewUser).toBe(true);
    expect(verified.signupToken).toBeTruthy();
    const session = await api.auth.createProfile(verified.signupToken!, {
      firstName: 'Test', lastName: 'Customer', email: 'test@example.com',
    });
    expect(session.user.phone).toBe('+256750000111');

    // Quote re-prices server-side, ignoring the client total
    const input = {
      customerId: session.user.id,
      fulfilment: 'delivery' as const,
      lines: [
        { productId: cake.id, optionIds: ['size-8', 'flav-vanilla'], quantity: 1 },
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
    expect(quote.subtotal).toBe(160000 + 16000);
    expect(quote.deliveryFee).toBe(5000);
    expect(quote.total).toBe(181000);
    expect(quote.allowsDeposit).toBe(true);
    expect(quote.allowsCashOnDelivery).toBe(false);

    const order = await api.orders.place(input, 'idem-1');
    expect(order.total).toBe(181000);
    expect(order.status).toBe('AWAITING_CONFIRMATION');
    expect(order.orderNumber).toMatch(/^TC-/);
    const replay = await api.orders.place(input, 'idem-1');
    expect(replay.id).toBe(order.id);

    // Deposit payment with fake provider
    const intent = await api.payments.start(order.id, { method: 'mtn_momo', kind: 'deposit' }, 'pay-1');
    expect(intent.amount).toBe(54300); // 30% of 181,000
    const early = await api.payments.poll(intent.id);
    expect(early.status).toBe('pending');
    await wait(700);
    const paid = await api.payments.poll(intent.id);
    expect(paid.status).toBe('paid');
    const afterPay = await api.orders.get(order.id);
    expect(afterPay?.paymentStatus).toBe('PARTIALLY_PAID');
    expect(afterPay?.balanceDue).toBe(181000 - 54300);

    // Staff confirms -> production job is created
    const confirmed = await api.ops.confirm(order.id, 'staff-admin');
    expect(confirmed.status).toBe('CONFIRMED');
    const jobs = await api.ops.jobs(await api.ops.staff()[0]!);
    expect(jobs).toHaveLength(1);
    await api.ops.startJob(jobs[0]!.id);
    await api.ops.decorateJob(jobs[0]!.id);
    await api.ops.readyJob(jobs[0]!.id);
    expect((await api.orders.get(order.id))?.status).toBe('QUALITY_CHECK');

    // Advance through ready -> delivery -> completed
    const admin = (await api.ops.staff()).find((s) => s.role === 'admin')!;
    let current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('READY_FOR_DELIVERY');
    current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('IN_TRANSIT');
    const deliveries = await api.ops.deliveries(admin);
    expect(deliveries[0]?.status).toBe('IN_TRANSIT');
    current = await api.ops.advance(order.id, admin);
    expect(current.status).toBe('COMPLETED_DELIVERED');

    // A notification was written for the customer
    const notifications = await api.notifications.list(session.user.id);
    expect(notifications.length).toBeGreaterThan(3);
  });

  it('does the happy path for shelf-only cash orders and admin catalogue updates', async () => {
    const api = await createStubApi({ storage: freshStorage() });
    const bun = (await api.catalogue.list()).find((p) => p.id === 'p-croissant')!;

    const input = {
      customerId: null,
      fulfilment: 'delivery' as const,
      lines: [{ productId: bun.id, optionIds: [], quantity: 1 }],
      address: {
        label: 'home' as const, line: 'Kampala Road', lat: null, lng: null,
        zoneId: 'zone-central', dropOffPreference: 'hand_to_me' as const,
      },
      scheduledFor: null,
    };
    const order = await api.orders.place(input, 'idem-stock');
    const cashIntent = await api.payments.start(order.id, { method: 'cash' }, 'pay-cash');
    expect(cashIntent.status).toBe('pending');
    const admin = (await api.ops.staff()).find((s) => s.role === 'admin')!;
    // Confirming a shelf-only order lands straight at ready
    const confirmed = await api.ops.confirm(order.id, admin.id);
    expect(confirmed.status).toBe('READY_FOR_DELIVERY');
    expect(await api.ops.jobs(admin)).toHaveLength(0);
    await api.ops.advance(order.id, admin); // IN_TRANSIT
    const done = await api.ops.advance(order.id, admin); // COMPLETED
    expect(done.paymentStatus).toBe('PAID');

    // Admin adds a product; customer catalogue sees it immediately (phase 4 done-when)
    await api.admin.saveProduct({
      ...bun, id: 'p-new', sku: 'TC-NEW', name: 'Test Brownie', basePrice: 15000, stock: 3, active: true, catalogueVisible: true,
    });
    expect((await api.catalogue.list()).some((p) => p.id === 'p-new')).toBe(true);

    // Public website: course enrolment holds a seat, then confirms after payment
    const courses = await api.public.courses();
    const sessionId = courses[0]!.sessions[0]!.id;
    const before = courses[0]!.sessions[0]!.seatsTaken;
    const { payment } = await api.public.createEnrolment({ sessionId, name: 'Guest', phone: '0700000000', email: 'g@example.com' });
    await wait(700);
    const settled = await api.public.pollEnrolmentPayment(payment.id);
    expect(settled.status).toBe('paid');
    const after = (await api.public.courses())[0]!.sessions[0]!;
    expect(after.seatsTaken).toBe(before + 1);
    expect(after.seatsHeld).toBe(0);

    // Website custom cake request lands in the same staff requests inbox as app requests
    const websiteRequest = await api.public.submitCustomRequest({
      name: 'Web Guest', phone: '0700000011', email: 'web@example.com', occasion: 'Birthday', servings: 12, tiers: 2,
      flavour: 'Chocolate', filling: 'Ganache', message: 'Happy birthday', neededFor: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      budget: 180000, notes: 'No nuts please',
    });
    expect(websiteRequest.source).toBe('website');
    const inbox = await api.ops.customRequests(admin);
    expect(inbox.some((request) => request.id === websiteRequest.id && request.customerName === 'Web Guest')).toBe(true);
    await expect(
      api.public.submitCustomRequest({
        name: '', phone: '', email: '', occasion: 'Birthday', servings: 12, tiers: 2, flavour: 'Chocolate', filling: 'Ganache',
        message: '', neededFor: new Date().toISOString(), budget: 0, notes: '',
      }),
    ).rejects.toThrow(/name and phone/i);
  });

  it('publishes admin-created courses, sessions and site content on the public website', async () => {
    const api = await createStubApi({ storage: freshStorage() });
    const admin = (await api.ops.staff()).find((s) => s.role === 'admin')!;
    const startsAt = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();

    // A course created in the operations center with an upcoming session appears on the public site
    const course = await api.admin.saveCourse({
      id: 'course-test', title: 'Macaron Masterclass', summary: 'Shells, fillings and finesse.',
      description: 'A hands-on morning with macarons.', image: null, published: true,
    });
    await api.admin.saveSession({
      id: 'session-test', courseId: course.id, courseTitle: course.title, startsAt, fee: 85000,
      seatsTotal: 6, seatsHeld: 0, seatsTaken: 0,
    });
    const publicCourses = await api.public.courses();
    const published = publicCourses.find((entry) => entry.course.id === course.id);
    expect(published?.course.title).toBe('Macaron Masterclass');
    expect(published?.sessions.some((session) => session.id === 'session-test')).toBe(true);

    // Draft / unpublished courses stay off the website
    await api.admin.saveCourse({ ...course, id: 'course-draft', title: 'Draft class', published: false });
    expect((await api.public.courses()).some((entry) => entry.course.id === 'course-draft')).toBe(false);

    // A fully booked session refuses new enrolments
    await api.admin.saveSession({
      id: 'session-full', courseId: course.id, courseTitle: course.title, startsAt, fee: 85000,
      seatsTotal: 1, seatsHeld: 0, seatsTaken: 1,
    });
    await expect(
      api.public.createEnrolment({ sessionId: 'session-full', name: 'Late Guest', phone: '0700000022', email: 'late@example.com' }),
    ).rejects.toThrow(/fully booked/i);

    // Site content edited in the operations center is served to the website
    const site = await api.public.siteContent();
    await api.admin.saveSiteContent({
      ...site,
      hero: { ...site.hero, title: 'Fresh from the Twin Cakery oven' },
      offers: [...site.offers, { id: 'of-test', title: 'Weekend treat box', description: 'Available this weekend.', published: true }],
    });
    const updated = await api.public.siteContent();
    expect(updated.hero.title).toBe('Fresh from the Twin Cakery oven');
    expect(updated.offers.some((offer) => offer.id === 'of-test')).toBe(true);
  });

  it('supports the operations center admin actions (points, gift cards, chat assignment)', async () => {
    const api = await createStubApi({ storage: freshStorage() });
    const admin = (await api.ops.staff()).find((s) => s.role === 'admin')!;

    // Customer profiles are listed for CRM and rewards.
    const customers = await api.admin.customers();
    expect(customers.some((c) => c.id === 'cust-demo')).toBe(true);

    // Manual points adjustment updates the balance, history and audit log.
    const adjusted = await api.admin.adjustPoints('cust-demo', 50, 'Goodwill', admin.name);
    expect(adjusted.points).toBe(370);
    expect((await api.rewards.summary('cust-demo')).history[0]?.label).toBe('Goodwill');
    await expect(api.admin.adjustPoints('cust-demo', -1000, 'Too much', admin.name)).rejects.toThrow(/below zero/i);
    const audit = await api.ops.auditLog(admin);
    expect(audit.some((entry) => entry.action === 'rewards:adjusted')).toBe(true);

    // Gift cards can be disabled and re-enabled; a disabled code cannot be redeemed.
    const [card] = await api.admin.giftCards();
    expect(card).toBeTruthy();
    await api.admin.saveGiftCard({ ...card!, active: false });
    expect(await api.rewards.checkGiftCard(card!.code)).toBeNull();
    await api.admin.saveGiftCard({ ...card!, active: true });
    expect((await api.rewards.checkGiftCard(card!.code))?.code).toBe(card!.code);

    // Chat threads can be assigned to a staff member.
    const thread = await api.chat.start('cust-demo', 'Amina Nakato');
    const assigned = await api.ops.assignChatThread(thread.id, admin.id, admin.name);
    expect(assigned.assignedTo).toBe(admin.id);
    expect((await api.ops.staffChatThreads(admin)).find((t) => t.id === thread.id)?.assignedTo).toBe(admin.id);
  });
});
