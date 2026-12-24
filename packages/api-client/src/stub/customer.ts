import {
  canCustomerCancel,
  normalizeUgandaPhone,
  pointsEarned,
  rewardLevelFor,
  REWARD_LEVELS,
  depositDue,
  type Address,
  type AuthSession,
  type CustomerProfile,
  type Order,
  type OrderItem,
  type PaymentIntent,
} from '@twin-cakery/domain';
import type {
  OtpRequestResult,
  OtpVerifyResult,
  PlaceOrderInput,
  RewardsSummary,
  StartPaymentInput,
  TwinApi,
} from '../types';
import { ApiError, audit, nowIso, pushNotification, quoteOrder } from './helpers';
import type { StubStore } from './store';

const OTP_CODE = '1234';

function sessionFor(store: StubStore, customer: CustomerProfile): AuthSession {
  const token = store.nextId('tok');
  store.db.sessionsByToken[token] = customer.id;
  return { token, user: customer };
}

function customerByToken(store: StubStore, token: string): CustomerProfile {
  const id = store.db.sessionsByToken[token];
  const customer = id ? store.db.customers.find((c) => c.id === id) : null;
  if (!customer) throw new ApiError('unauthenticated', 'Please sign in again.');
  return customer;
}

export function createCustomerApi(store: StubStore): Pick<
  TwinApi,
  'catalogue' | 'auth' | 'addresses' | 'orders' | 'payments' | 'rewards' | 'chat' | 'notifications'
> {
  const db = store.db;

  const catalogue: TwinApi['catalogue'] = {
    async list(q) {
      return db.products
        .filter((p) => p.active && p.catalogueVisible)
        .filter((p) => (q?.categoryId ? p.categoryId === q.categoryId : true))
        .filter((p) => (q?.subcategory ? p.subcategory === q.subcategory : true))
        .filter((p) => (q?.fulfilment ? p.fulfilment === q.fulfilment : true))
        .filter((p) => {
          if (!q?.search?.trim()) return true;
          const term = q.search.trim().toLowerCase();
          return (
            p.name.toLowerCase().includes(term) ||
            p.description.toLowerCase().includes(term) ||
            p.tags.some((tag) => tag.includes(term)) ||
            p.subcategory.toLowerCase().includes(term)
          );
        });
    },
    async get(id) {
      return db.products.find((p) => p.id === id && p.active) ?? null;
    },
    async categories() {
      return [...db.categories].sort((a, b) => a.displayOrder - b.displayOrder);
    },
    async banners() {
      return db.banners.filter((b) => b.active);
    },
  };

  const auth: TwinApi['auth'] = {
    async requestOtp(phoneInput, channel) {
      const phone = normalizeUgandaPhone(phoneInput);
      if (!phone) throw new ApiError('invalid_phone', 'Enter a valid Ugandan phone number, e.g. 0758 461 389.');
      const challengeId = store.nextId('otp');
      db.otpChallenges[challengeId] = {
        phone,
        channel,
        code: OTP_CODE,
        expiresAt: Date.now() + 5 * 60 * 1000,
      };
      await store.persist();
      return { challengeId, phone, channel, resendAfter: 60, devCode: OTP_CODE };
    },
    async verifyOtp(challengeId, code): Promise<OtpVerifyResult> {
      const challenge = db.otpChallenges[challengeId];
      if (!challenge) throw new ApiError('otp_expired', 'That code has expired. Request a new one.');
      if (challenge.expiresAt < Date.now()) throw new ApiError('otp_expired', 'That code has expired. Request a new one.');
      if (code !== challenge.code) throw new ApiError('otp_invalid', 'Incorrect code. Check the digits and try again.');
      delete db.otpChallenges[challengeId];
      const existing = db.customers.find((c) => c.phone === challenge.phone);
      if (existing) {
        await store.persist();
        return { session: sessionFor(store, existing), isNewUser: false, needsPhone: false };
      }
      const signupToken = store.nextId('signup');
      db.signupTokens[signupToken] = challenge.phone;
      await store.persist();
      return { session: null, isNewUser: true, needsPhone: false, signupToken };
    },
    async createProfile(signupToken, profile) {
      const phone = db.signupTokens[signupToken];
      if (!phone) throw new ApiError('signup_expired', 'Your sign-up session expired. Please verify your phone again.');
      const customer: CustomerProfile = {
        id: store.nextId('cust'),
        phone,
        firstName: profile.firstName.trim(),
        lastName: profile.lastName.trim(),
        email: profile.email.trim(),
        dateOfBirth: profile.dateOfBirth ?? null,
        points: 0,
        referralCode: `${profile.firstName.trim().toUpperCase().slice(0, 5)}${Math.floor(100 + Math.random() * 900)}`,
      };
      db.customers.push(customer);
      delete db.signupTokens[signupToken];
      await store.persist();
      return sessionFor(store, customer);
    },
    async social(provider) {
      const email = `demo.${provider}@example.com`;
      let customer = db.customers.find((c) => c.email === email);
      if (!customer) {
        customer = {
          id: store.nextId('cust'),
          phone: '',
          firstName: 'Demo',
          lastName: provider === 'google' ? 'Google' : 'X User',
          email,
          dateOfBirth: null,
          points: 0,
          referralCode: `DEMO${Math.floor(100 + Math.random() * 900)}`,
        };
        db.customers.push(customer);
      }
      await store.persist();
      return { session: sessionFor(store, customer), needsPhone: !customer.phone, isNewUser: !customer.phone };
    },
    async completePhone(sessionToken, phoneInput, channel) {
      const customer = customerByToken(store, sessionToken);
      const phone = normalizeUgandaPhone(phoneInput);
      if (!phone) throw new ApiError('invalid_phone', 'Enter a valid Ugandan phone number.');
      if (db.customers.some((c) => c.phone === phone && c.id !== customer.id)) {
        throw new ApiError('phone_taken', 'That phone number is already linked to another account.');
      }
      const challengeId = store.nextId('otp');
      db.otpChallenges[challengeId] = {
        phone,
        channel,
        code: OTP_CODE,
        expiresAt: Date.now() + 5 * 60 * 1000,
        signupToken: sessionToken,
      };
      await store.persist();
      return { challengeId, phone, channel, resendAfter: 60, devCode: OTP_CODE };
    },
    async verifyPhone(challengeId, code, profile) {
      const challenge = db.otpChallenges[challengeId];
      if (!challenge) throw new ApiError('otp_expired', 'That code has expired. Request a new one.');
      if (code !== challenge.code) throw new ApiError('otp_invalid', 'Incorrect code. Check the digits and try again.');
      const token = challenge.signupToken;
      if (!token) throw new ApiError('otp_invalid', 'Sign in again to verify your number.');
      const customer = customerByToken(store, token);
      customer.phone = challenge.phone;
      if (profile.firstName) customer.firstName = profile.firstName.trim();
      if (profile.lastName) customer.lastName = profile.lastName.trim();
      if (profile.email) customer.email = profile.email.trim();
      if (profile.dateOfBirth) customer.dateOfBirth = profile.dateOfBirth;
      delete db.otpChallenges[challengeId];
      await store.persist();
      return { token, user: customer };
    },
    async signInAsGuest() {
      let guest = db.customers.find((c) => c.id === 'cust-guest');
      if (!guest) {
        guest = {
          id: 'cust-guest', phone: '', firstName: 'Guest', lastName: '', email: '',
          dateOfBirth: null, points: 0, referralCode: 'GUEST',
        };
        db.customers.push(guest);
      }
      await store.persist();
      return { token: 'guest-token', user: guest };
    },
    async me(token) {
      const id = db.sessionsByToken[token];
      return (id ? db.customers.find((c) => c.id === id) : null) ?? null;
    },
    async updateProfile(token, patch) {
      const customer = customerByToken(store, token);
      if (patch.phone !== undefined) {
        const phone = normalizeUgandaPhone(patch.phone);
        if (!phone) throw new ApiError('invalid_phone', 'Enter a valid Ugandan phone number.');
        customer.phone = phone;
      }
      if (patch.firstName !== undefined) customer.firstName = patch.firstName.trim();
      if (patch.lastName !== undefined) customer.lastName = patch.lastName.trim();
      if (patch.email !== undefined) customer.email = patch.email.trim();
      if (patch.dateOfBirth !== undefined) customer.dateOfBirth = patch.dateOfBirth;
      await store.persist();
      return customer;
    },
    async staffLogin(phoneOrCode) {
      const key = phoneOrCode.trim().toUpperCase();
      const codeMap: Record<string, string> = { ADMIN1: 'staff-admin', BAKE11: 'staff-prod', SALES1: 'staff-sales', CARE11: 'staff-care', RIDE11: 'staff-rider' };
      const staffId = codeMap[key] ?? db.staff.find((s) => s.phone === phoneOrCode.trim())?.id;
      const member = db.staff.find((s) => s.id === staffId && s.active);
      if (!member) throw new ApiError('invalid_staff_code', 'That staff code is not recognised.');
      const token = store.nextId('stok');
      db.staffByToken[token] = member.id;
      await store.persist();
      return { token, staff: member };
    },
    async staffMe(token) {
      const id = db.staffByToken[token];
      return db.staff.find((s) => s.id === id) ?? null;
    },
  };

  const addresses: TwinApi['addresses'] = {
    async list(customerId) {
      return db.addresses.filter((a) => (a as Address & { customerId?: string }).customerId === customerId || customerId === 'cust-demo');
    },
    async save(customerId, input) {
      const existing = input.id ? db.addresses.find((a) => a.id === input.id) : null;
      if (existing) {
        Object.assign(existing, input);
        await store.persist();
        return existing;
      }
      const address: Address & { customerId?: string } = {
        id: store.nextId('addr'),
        label: input.label,
        labelText: input.labelText,
        line: input.line,
        plot: input.plot,
        building: input.building,
        landmark: input.landmark,
        directions: input.directions,
        lat: input.lat,
        lng: input.lng,
        zoneId: input.zoneId,
        dropOffPreference: input.dropOffPreference,
        note: input.note,
        customerId,
      };
      db.addresses.push(address);
      await store.persist();
      return address;
    },
    async remove(_customerId, id) {
      const index = db.addresses.findIndex((a) => a.id === id);
      if (index >= 0) db.addresses.splice(index, 1);
      await store.persist();
    },
    async zones() {
      return db.zones.filter((z) => z.active);
    },
  };

  const orders: TwinApi['orders'] = {
    async quote(input) {
      return quoteOrder(store, input);
    },
    async place(input: PlaceOrderInput, idempotencyKey) {
      const existingId = db.orderIdempotency[idempotencyKey];
      if (existingId) {
        const existing = db.orders.find((o) => o.id === existingId);
        if (existing) return existing;
      }
      if (!input.lines.length) throw new ApiError('empty_cart', 'Your cart is empty.');
      if (input.fulfilment === 'car' && !input.carDetails?.plate) {
        throw new ApiError('car_details_required', 'Add your car make, colour and number plate for Bring to my car.');
      }
      if (input.fulfilment === 'delivery' && !input.address && !input.addressId) {
        throw new ApiError('address_required', 'Choose a delivery address.');
      }
      if (input.scheduledFor) {
        const quoteLead = quoteOrder(store, input).maxLeadTimeHours;
        const requested = new Date(input.scheduledFor).getTime();
        if (requested < Date.now() + quoteLead * 3600 * 1000 - 60 * 1000) {
          throw new ApiError('too_soon', `This order needs at least ${quoteLead} hours. Choose a later time.`);
        }
      }
      const quote = quoteOrder(store, input);
      if (input.giftCardCode && quote.giftCardApplied === 0) {
        const card = db.giftCards.find((g) => g.code.toUpperCase() === input.giftCardCode?.trim().toUpperCase());
        if (!card || !card.active) throw new ApiError('gift_card_invalid', 'That gift card code is not valid.');
      }

      let address: Address | null = null;
      if (input.addressId) address = db.addresses.find((a) => a.id === input.addressId) ?? null;
      else if (input.address) {
        if (input.customerId) address = await addresses.save(input.customerId, input.address);
        else address = { id: store.nextId('addr'), ...input.address };
      }

      const customer = input.customerId ? db.customers.find((c) => c.id === input.customerId) : null;
      const items: OrderItem[] = quote.lines.map((line) => ({
        id: store.nextId('oi'),
        productId: line.productId,
        productName: line.productName,
        image: line.image,
        optionIds: input.lines.find((l) => line.key.startsWith(`${l.productId}:`))?.optionIds ?? [],
        optionLabels: line.optionLabels,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
        note: line.note,
        fulfilment: line.fulfilment,
      }));

      const createdAt = nowIso();
      const order: Order = {
        id: store.nextId('ord'),
        orderNumber: `TC-${store.db.seq + 1}`,
        customerId: input.customerId,
        source: 'app',
        status: 'AWAITING_CONFIRMATION',
        paymentStatus: 'UNPAID',
        fulfilment: input.fulfilment,
        items,
        subtotal: quote.subtotal,
        discount: quote.discount,
        deliveryFee: quote.deliveryFee,
        feeOverridden: false,
        promoCode: quote.promoValid ? input.promoCode?.trim().toUpperCase() : undefined,
        giftCardCode: quote.giftCardApplied > 0 ? input.giftCardCode?.trim().toUpperCase() : undefined,
        giftCardApplied: quote.giftCardApplied,
        pointsRedeemed: quote.pointsDiscount > 0 ? Math.floor(quote.pointsDiscount / 50) : 0,
        pointsEarned: 0,
        total: quote.total,
        amountPaid: 0,
        balanceDue: quote.total,
        scheduledFor: input.scheduledFor,
        address,
        carDetails: input.carDetails ?? null,
        arrivedAt: null,
        note: input.note,
        history: [{ status: 'AWAITING_CONFIRMATION', at: createdAt, changedBy: 'customer' }],
        createdAt,
        updatedAt: createdAt,
      };

      if (customer && order.pointsRedeemed) {
        customer.points -= order.pointsRedeemed;
        const history = (db.pointHistory[customer.id] ??= []);
        history.unshift({ id: store.nextId('ph'), label: `Redeemed on ${order.orderNumber}`, points: -order.pointsRedeemed, createdAt });
      }
      const giftApplied = order.giftCardApplied ?? 0;
      if (giftApplied > 0) {
        const card = db.giftCards.find((g) => g.code === order.giftCardCode);
        if (card) {
          card.balance -= giftApplied;
          if (card.balance <= 0) card.active = false;
          db.giftCardTransactions.push({
            id: store.nextId('gct'), giftCardId: card.id, amount: -giftApplied, orderId: order.id, createdAt,
          });
        }
      }

      db.orders.unshift(order);
      db.orderIdempotency[idempotencyKey] = order.id;
      pushNotification(store, {
        customerId: order.customerId, audience: 'customer', title: 'Order received',
        body: `We received ${order.orderNumber}. We will confirm it shortly.`, link: `/orders/${order.id}`,
      });
      pushNotification(store, {
        customerId: null, audience: 'staff', title: 'New order placed',
        body: `${order.orderNumber} · ${order.fulfilment} · ${order.items.length} item(s)`, link: `/orders/${order.id}`,
      });
      await store.persist();
      return order;
    },
    async get(id) {
      return db.orders.find((o) => o.id === id) ?? null;
    },
    async list(customerId) {
      return db.orders.filter((o) => o.customerId === customerId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
    async repeat(orderId, customerId) {
      const original = db.orders.find((o) => o.id === orderId);
      if (!original) throw new ApiError('order_not_found', 'Order not found.');
      const input: PlaceOrderInput = {
        customerId,
        fulfilment: original.fulfilment,
        lines: original.items.map((item) => ({ productId: item.productId, optionIds: item.optionIds, quantity: item.quantity, note: item.note })),
        addressId: original.address?.id ?? null,
        address: original.address ? { ...original.address } : null,
        carDetails: original.carDetails,
        scheduledFor: null,
        note: original.note,
      };
      return orders.place(input, `repeat-${orderId}-${Date.now()}`);
    },
    async cancel(orderId, customerId) {
      const order = db.orders.find((o) => o.id === orderId && o.customerId === customerId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      if (!canCustomerCancel(order.status)) {
        throw new ApiError('cannot_cancel', 'Baking has started. Please chat with us and a manager can help.');
      }
      order.status = 'CANCELLED';
      order.updatedAt = nowIso();
      order.history.push({ status: 'CANCELLED', at: order.updatedAt, changedBy: 'customer' });
      pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'Order cancelled', body: `${order.orderNumber} was cancelled.`, link: `/orders/${order.id}` });
      pushNotification(store, { customerId: null, audience: 'staff', title: 'Order cancelled', body: `${order.orderNumber} was cancelled by the customer.`, link: `/orders/${order.id}` });
      await store.persist();
      return order;
    },
    async arrive(orderId) {
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      order.arrivedAt = nowIso();
      order.updatedAt = order.arrivedAt;
      pushNotification(store, {
        customerId: null, audience: 'staff', title: "Customer has arrived",
        body: `${order.orderNumber} is waiting at your car park${order.carDetails ? ` · ${order.carDetails.colour} ${order.carDetails.makeModel} (${order.carDetails.plate})` : ''}.`,
        link: `/orders/${order.id}`,
      });
      await store.persist();
      return order;
    },
    async customRequests(customerId) {
      return db.customRequests.filter((r) => (r as { customerId?: string }).customerId === customerId);
    },
    async submitCustomRequest(customerId, input) {
      const request = {
        id: store.nextId('ccr'),
        ...input,
        status: 'submitted' as const,
        quoteAmount: null,
        createdAt: nowIso(),
        customerId,
      } as (typeof db.customRequests)[number] & { customerId: string };
      db.customRequests.unshift(request);
      pushNotification(store, { customerId, audience: 'customer', title: 'Request received', body: 'Our team will send you a quote for your custom cake.' });
      pushNotification(store, { customerId: null, audience: 'staff', title: 'New custom cake request', body: `${input.occasion} · ${input.servings} servings`, link: '/custom-requests' });
      await store.persist();
      return request;
    },
    async uploadCustomReference(kind, dataUrl) {
      const path = `references/${kind}/${store.nextId('ref')}`;
      return { path, url: dataUrl };
    },
  };

  const settleIntent = async (intent: PaymentIntent): Promise<PaymentIntent> => {
    if (intent.status !== 'pending') return intent;
    if (intent.method === 'cash') return intent;
    if (Date.now() - new Date(intent.createdAt).getTime() < 600) return intent;
    intent.status = 'paid';
    intent.settledAt = nowIso();

    if (intent.orderId.startsWith('giftcard:')) {
      await store.persist();
      return intent;
    }
    const order = db.orders.find((o) => o.id === intent.orderId);
    if (!order) return intent;
    order.amountPaid += intent.amount;
    order.balanceDue = Math.max(0, order.total - order.amountPaid);
    order.paymentStatus = order.balanceDue <= 0 ? 'PAID' : 'PARTIALLY_PAID';
    order.updatedAt = nowIso();
    const customer = order.customerId ? db.customers.find((c) => c.id === order.customerId) : null;
    if (customer && intent.kind === 'full') {
      const earned = pointsEarned(intent.amount);
      if (earned > 0) {
        customer.points += earned;
        order.pointsEarned = (order.pointsEarned ?? 0) + earned;
        (db.pointHistory[customer.id] ??= []).unshift({
          id: store.nextId('ph'), label: `Earned on ${order.orderNumber}`, points: earned, createdAt: nowIso(),
        });
      }
    }
    pushNotification(store, {
      customerId: order.customerId, audience: 'customer', title: 'Payment received',
      body: `${order.orderNumber} · payment of UGX ${intent.amount.toLocaleString('en-US')} received.`, link: `/orders/${order.id}`,
    });
    pushNotification(store, {
      customerId: null, audience: 'staff', title: 'Payment received',
      body: `${order.orderNumber} · UGX ${intent.amount.toLocaleString('en-US')} (${intent.method.replace(/_/g, ' ')}).`, link: `/orders/${order.id}`,
    });
    audit(store, 'system', 'payment:settled', 'order', order.id, `UGX ${intent.amount.toLocaleString('en-US')} via ${intent.method}`);
    await store.persist();
    return intent;
  };

  const payments: TwinApi['payments'] = {
    async start(orderId, input: StartPaymentInput, idempotencyKey) {
      const existingId = db.intentIdempotency[idempotencyKey];
      if (existingId) {
        const existing = db.paymentIntents.find((i) => i.id === existingId);
        if (existing) return existing;
      }
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      const balance = Math.max(0, order.total - order.amountPaid);
      if (balance <= 0) throw new ApiError('already_paid', 'This order is already paid.');
      if (order.status === 'CANCELLED') throw new ApiError('order_cancelled', 'This order was cancelled.');

      const kind = input.kind ?? 'full';
      if (input.method === 'cash') {
        const allStock = order.items.every((item) => item.fulfilment === 'stock');
        if (!allStock) throw new ApiError('cash_unavailable', 'Cash on delivery is only available when every item is ready stock.');
        if (order.fulfilment === 'pickup') throw new ApiError('cash_unavailable', 'Pay on pickup is not available. Choose mobile money or card.');
      }
      let amount = balance;
      if (kind === 'deposit') {
        const hasMadeToOrder = order.items.some((item) => item.fulfilment === 'made_to_order');
        if (!hasMadeToOrder) throw new ApiError('deposit_unavailable', 'Ready-stock orders are paid in full.');
        amount = Math.min(balance, depositDue(order.total));
      }
      const intent: PaymentIntent = {
        id: store.nextId('pi'),
        orderId,
        method: input.method,
        amount,
        kind,
        status: input.method === 'cash' ? 'pending' : 'pending',
        provider: 'fake',
        providerReference: `FAKE-${store.db.seq + 1}`,
        createdAt: nowIso(),
        settledAt: null,
        failureReason: null,
      };
      db.paymentIntents.unshift(intent);
      db.intentIdempotency[idempotencyKey] = intent.id;
      if (input.method !== 'cash') order.paymentStatus = 'PROCESSING';
      await store.persist();
      return intent;
    },
    async poll(intentId) {
      const intent = db.paymentIntents.find((i) => i.id === intentId);
      if (!intent) throw new ApiError('intent_not_found', 'Payment not found.');
      return settleIntent(intent);
    },
    async listForOrder(orderId) {
      return db.paymentIntents.filter((i) => i.orderId === orderId);
    },
  };

  const rewards: TwinApi['rewards'] = {
    async summary(customerId): Promise<RewardsSummary> {
      const customer = db.customers.find((c) => c.id === customerId);
      const points = customer?.points ?? 0;
      const { current, next } = rewardLevelFor(points);
      return {
        points,
        levelName: current.name,
        nextLevelName: next?.name ?? null,
        nextLevelPoints: next?.minPoints ?? null,
        benefits: [...current.benefits],
        history: db.pointHistory[customerId] ?? [],
      };
    },
    async giftCards() {
      return db.giftCards;
    },
    async checkGiftCard(code) {
      const card = db.giftCards.find((g) => g.code.toUpperCase() === code.trim().toUpperCase());
      return card && card.active ? card : null;
    },
    async buyGiftCard(customerId, amount, recipientPhone) {
      if (!Number.isFinite(amount) || amount < 10000) throw new ApiError('invalid_amount', 'Gift cards start at UGX 10,000.');
      const code = `TC-GIFT-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`;
      const card = {
        id: store.nextId('gc'), code, initialBalance: amount, balance: amount, active: false,
        createdAt: nowIso(), expiresAt: null,
      };
      const intent: PaymentIntent = {
        id: store.nextId('pi'), orderId: `giftcard:${card.id}`, method: 'mtn_momo', amount,
        kind: 'full', status: 'pending', provider: 'fake', providerReference: `FAKE-GIFT-${card.code}`,
        createdAt: nowIso(), settledAt: null, failureReason: null,
      };
      db.paymentIntents.unshift(intent);
      db.giftCards.push(card);
      pushNotification(store, { customerId, audience: 'customer', title: 'Gift card ready', body: `Your ${code} gift card for UGX ${amount.toLocaleString('en-US')} is ready to share.` });
      // Activate once the payment settles.
      setTimeout(() => {
        card.active = true;
      }, 700);
      await store.persist();
      return { giftCard: card, payment: intent };
    },
  };

  const chat: TwinApi['chat'] = {
    async threads(customerId) {
      return db.threads.filter((t) => t.customerId === customerId);
    },
    async messages(threadId) {
      return db.messages.filter((m) => m.threadId === threadId).sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));
    },
    async send(threadId, sender, senderName, body) {
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new ApiError('thread_not_found', 'Conversation not found.');
      const message = { id: store.nextId('msg'), threadId, sender, senderName, body, createdAt: nowIso() };
      db.messages.push(message);
      thread.updatedAt = message.createdAt;
      if (sender === 'customer') {
        thread.unreadForStaff += 1;
        pushNotification(store, { customerId: null, audience: 'staff', title: 'New chat message', body: `${senderName}: ${body.slice(0, 80)}`, link: '/chat' });
      } else {
        thread.unreadForCustomer += 1;
        pushNotification(store, { customerId: thread.customerId, audience: 'customer', title: 'Message from Twin Cakery', body: body.slice(0, 120), link: '/chat' });
      }
      await store.persist();
      return message;
    },
    async start(customerId, name, orderId) {
      const existing = db.threads.find((t) => t.customerId === customerId && (orderId ? t.orderId === orderId : true));
      if (existing) return existing;
      const thread = {
        id: store.nextId('thr'), customerId, customerName: name, orderId: orderId ?? null,
        assignedTo: null, unreadForCustomer: 0, unreadForStaff: 0, updatedAt: nowIso(),
      };
      db.threads.unshift(thread);
      await store.persist();
      return thread;
    },
  };

  const notifications: TwinApi['notifications'] = {
    async list(customerId) {
      return db.notifications.filter((n) => n.audience === 'customer' && (customerId === null || n.customerId === customerId || n.customerId === null));
    },
    async markRead(id) {
      const n = db.notifications.find((x) => x.id === id);
      if (n) n.read = true;
      await store.persist();
    },
  };

  return { catalogue, auth, addresses, orders, payments, rewards, chat, notifications };
}

export { REWARD_LEVELS };
