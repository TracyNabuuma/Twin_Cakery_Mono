import {
  allowedTransitions,
  canManagerCancel,
  nextStatus,
  normalizeUgandaPhone,
  statusAfterConfirm,
  type AppRole,
  type Order,
  type PaymentIntent,
  type ProductionJob,
  type Staff,
} from '@twin-cakery/domain';
import type { EnquiryInput, OpsToday, TwinApi } from '../types';
import { ApiError, audit, nowIso, pushNotification, quoteOrder } from './helpers';
import type { StubStore } from './store';

const CHAT_ROLES: AppRole[] = ['admin', 'sales_manager', 'customer_service'];

export function createOpsApi(store: StubStore): Pick<TwinApi, 'ops' | 'admin' | 'public'> {
  const db = store.db;

  const addHistory = (order: Order, status: Order['status'], changedBy: string, reason?: string) => {
    order.status = status;
    order.updatedAt = nowIso();
    order.history.push({ status, at: order.updatedAt, changedBy, reason });
  };

  const ensureDelivery = (order: Order) => {
    if (order.fulfilment === 'pickup') return;
    if (db.deliveries.some((d) => d.orderId === order.id)) return;
    db.deliveries.unshift({
      id: store.nextId('del'),
      orderId: order.id,
      orderNumber: order.orderNumber,
      riderId: null,
      riderName: null,
      status: 'PENDING',
      fee: order.deliveryFee,
      addressLine: order.address?.line ?? 'Bring to my car',
      zoneId: order.address?.zoneId ?? null,
      createdAt: nowIso(),
      deliveredAt: null,
    });
  };

  const settleCashIfNeeded = (order: Order) => {
    const cash = db.paymentIntents.find((i) => i.orderId === order.id && i.method === 'cash' && i.status === 'pending');
    if (!cash) return;
    cash.status = 'paid';
    cash.settledAt = nowIso();
    order.amountPaid += cash.amount;
    order.balanceDue = Math.max(0, order.total - order.amountPaid);
    order.paymentStatus = order.balanceDue <= 0 ? 'PAID' : 'PARTIALLY_PAID';
  };

  const ops: TwinApi['ops'] = {
    async today() {
      const active = db.orders.filter((o) => o.status !== 'COMPLETED_DELIVERED' && o.status !== 'CANCELLED');
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const endOfToday = new Date(startOfToday);
      endOfToday.setDate(endOfToday.getDate() + 1);
      const dueToday = active.filter((o) => {
        const due = o.scheduledFor ? new Date(o.scheduledFor) : new Date(o.createdAt);
        return due >= startOfToday && due < endOfToday;
      });
      const lateOrders = active.filter((o) => {
        if (!o.scheduledFor) return false;
        const due = new Date(o.scheduledFor);
        return due < new Date() && o.status !== 'READY_FOR_DELIVERY' && o.status !== 'AWAITING_COLLECTION' && o.status !== 'IN_TRANSIT';
      });
      return {
        dueToday,
        lateOrders,
        lowStock: db.inventory.filter((i) => i.quantityOnHand <= i.reorderLevel),
        newOrderCount: db.orders.filter((o) => o.status === 'AWAITING_CONFIRMATION').length,
        newCustomRequests: db.customRequests.filter((r) => r.status === 'submitted').length,
        unreadChats: db.threads.reduce((sum, t) => sum + t.unreadForStaff, 0),
        arrivedCarOrders: active.filter((o) => o.fulfilment === 'car' && o.arrivedAt),
      };
    },
    async orders() {
      return [...db.orders].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
    async confirm(orderId, actor) {
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      if (order.status === 'CONFIRMED' || order.status === 'READY_FOR_DELIVERY' || order.status === 'AWAITING_COLLECTION') return order;
      if (order.status !== 'AWAITING_CONFIRMATION') throw new ApiError('invalid_transition', `Cannot confirm an order that is ${order.status}.`);
      if (order.address === null && order.fulfilment === 'delivery' && !order.items.length) {
        throw new ApiError('address_required', 'Delivery address is missing.');
      }

      for (const item of order.items) {
        const product = db.products.find((p) => p.id === item.productId);
        if (!product) continue;
        if (item.fulfilment === 'stock') {
          if (product.stock !== null && product.stock < item.quantity && !order.feeOverridden) {
            // allow confirming with short shelf stock by reducing available stock to zero; staff can call the customer
            product.stock = 0;
          } else if (product.stock !== null) {
            product.stock = Math.max(0, product.stock - item.quantity);
          }
          const inventoryItem = db.inventory.find((i) => i.category === 'finished_good' && i.name.toLowerCase().includes(product.name.split(' ')[0]!.toLowerCase()));
          if (inventoryItem) inventoryItem.quantityOnHand = Math.max(0, inventoryItem.quantityOnHand - item.quantity);
        } else {
          const due = new Date(order.scheduledFor ?? nowIso());
          due.setHours(due.getHours() + (product.leadTimeHours || 24));
          const job: ProductionJob = {
            id: store.nextId('job'),
            orderId: order.id,
            orderNumber: order.orderNumber,
            itemName: item.productName,
            quantity: item.quantity,
            status: 'QUEUED',
            dueAt: (order.scheduledFor ?? new Date(Date.now() + product.leadTimeHours * 3600 * 1000).toISOString()),
            startedAt: null,
            readyAt: null,
            materials: [],
            wastage: [],
          };
          db.productionJobs.push(job);
        }
      }

      const next = statusAfterConfirm(order);
      addHistory(order, next, actor);
      if (next === 'READY_FOR_DELIVERY' || next === 'AWAITING_COLLECTION') ensureDelivery(order);
      pushNotification(store, {
        customerId: order.customerId, audience: 'customer', title: 'Order confirmed',
        body: `${order.orderNumber} is confirmed${order.items.some((i) => i.fulfilment === 'made_to_order') ? ' and headed to the kitchen' : ' and ready soon'}.`,
        link: `/orders/${order.id}`,
      });
      audit(store, actor, 'order:confirmed', 'order', order.id, `${order.orderNumber} confirmed`);
      await store.persist();
      return order;
    },
    async advance(orderId, staff) {
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      if (order.status === 'AWAITING_CONFIRMATION') return ops.confirm(orderId, staff.id);
      const next = nextStatus(order, order.status);
      if (!next) throw new ApiError('invalid_transition', `No next step from ${order.status}.`);
      addHistory(order, next, staff.id);

      if (next === 'IN_PRODUCTION') {
        for (const job of db.productionJobs.filter((j) => j.orderId === order.id && j.status === 'QUEUED')) {
          job.status = 'BAKING';
          job.startedAt = nowIso();
        }
      }
      if (next === 'READY_FOR_DELIVERY' || next === 'AWAITING_COLLECTION') {
        ensureDelivery(order);
        pushNotification(store, {
          customerId: order.customerId, audience: 'customer', title: next === 'AWAITING_COLLECTION' ? 'Ready for pickup' : 'Your order is ready',
          body: `${order.orderNumber} is ${next === 'AWAITING_COLLECTION' ? 'ready to collect' : 'ready for delivery'}.`, link: `/orders/${order.id}`,
        });
      }
      if (next === 'IN_TRANSIT') {
        const delivery = db.deliveries.find((d) => d.orderId === order.id);
        if (delivery) delivery.status = 'IN_TRANSIT';
        pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'On the way', body: `${order.orderNumber} is on its way to you.`, link: `/orders/${order.id}` });
      }
      if (next === 'COMPLETED_DELIVERED') {
        const delivery = db.deliveries.find((d) => d.orderId === order.id);
        if (delivery) {
          delivery.status = 'DELIVERED';
          delivery.deliveredAt = nowIso();
        }
        settleCashIfNeeded(order);
        pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'Order completed', body: `Enjoy your order ${order.orderNumber}! Tap to rate your experience.`, link: `/orders/${order.id}` });
      }
      await store.persist();
      return order;
    },
    async cancelOrder(orderId, actor, reason) {
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      if (!canManagerCancel(order.status)) throw new ApiError('cannot_cancel', 'This order can no longer be cancelled.');
      addHistory(order, 'CANCELLED', actor, reason);
      for (const job of db.productionJobs.filter((j) => j.orderId === order.id)) {
        if (job.status !== 'READY') job.status = 'QUEUED';
      }
      pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'Order cancelled', body: `${order.orderNumber} was cancelled by our team. ${reason}`.trim(), link: `/orders/${order.id}` });
      audit(store, actor, 'order:cancelled', 'order', order.id, reason);
      await store.persist();
      return order;
    },
    async overrideFee(orderId, fee, actor) {
      const order = db.orders.find((o) => o.id === orderId);
      if (!order) throw new ApiError('order_not_found', 'Order not found.');
      if (!Number.isFinite(fee) || fee < 0) throw new ApiError('invalid_fee', 'Enter a valid delivery fee.');
      const previous = order.deliveryFee;
      order.deliveryFee = Math.round(fee);
      order.feeOverridden = true;
      const pointsDiscount = (order.pointsRedeemed ?? 0) * 50;
      order.total = Math.max(0, order.subtotal - order.discount + order.deliveryFee - (order.giftCardApplied ?? 0) - pointsDiscount);
      order.balanceDue = Math.max(0, order.total - order.amountPaid);
      order.updatedAt = nowIso();
      const delivery = db.deliveries.find((d) => d.orderId === order.id);
      if (delivery) delivery.fee = order.deliveryFee;
      audit(store, actor, 'delivery:fee_overridden', 'order', order.id, `${order.orderNumber}: UGX ${previous} → UGX ${order.deliveryFee}`);
      await store.persist();
      return order;
    },
    async createWalkIn(input, actor) {
      const phone = input.customerPhone ? normalizeUgandaPhone(input.customerPhone) : null;
      let customerId = input.customerId ?? null;
      if (!customerId && phone) {
        const existing = db.customers.find((c) => c.phone === phone);
        customerId = existing?.id ?? null;
      }
      const order = await customerApiForOrders.createWalkInOrder({ ...input, customerId, customerPhone: phone ?? undefined }, actor);
      return order;
    },
    async customRequests() {
      return [...db.customRequests];
    },
    async quoteRequest(requestId, amount, actor) {
      const request = db.customRequests.find((r) => r.id === requestId);
      if (!request) throw new ApiError('request_not_found', 'Request not found.');
      if (!Number.isFinite(amount) || amount <= 0) throw new ApiError('invalid_amount', 'Enter a quote amount.');
      request.quoteAmount = Math.round(amount);
      request.status = 'quoted';
      pushNotification(store, {
        customerId: (request as { customerId?: string }).customerId ?? null, audience: 'customer', title: 'Your quote is ready',
        body: `Quote for ${request.occasion}: UGX ${Math.round(amount).toLocaleString('en-US')}.`,
      });
      audit(store, actor, 'quotation:sent', 'custom_request', request.id, `UGX ${Math.round(amount)}`);
      await store.persist();
      return request;
    },
    async jobs() {
      return [...db.productionJobs].sort((a, b) => (a.dueAt > b.dueAt ? 1 : -1));
    },
    async startJob(jobId) {
      const job = db.productionJobs.find((j) => j.id === jobId);
      if (!job) throw new ApiError('job_not_found', 'Job not found.');
      if (job.status !== 'QUEUED') throw new ApiError('invalid_transition', 'This job has already started.');
      job.status = 'BAKING';
      job.startedAt = nowIso();
      await store.persist();
      return job;
    },
    async decorateJob(jobId) {
      const job = db.productionJobs.find((j) => j.id === jobId);
      if (!job) throw new ApiError('job_not_found', 'Job not found.');
      if (job.status !== 'BAKING') throw new ApiError('invalid_transition', 'Start the job before decorating.');
      job.status = 'DECORATING';
      await store.persist();
      return job;
    },
    async logMaterials(jobId, items) {
      const job = db.productionJobs.find((j) => j.id === jobId);
      if (!job) throw new ApiError('job_not_found', 'Job not found.');
      job.materials.push(...items);
      for (const used of items) {
        const inv = db.inventory.find((i) => i.category === 'ingredient' && i.name.toLowerCase().includes(used.name.toLowerCase()));
        if (inv) inv.quantityOnHand = Math.max(0, inv.quantityOnHand - used.quantity);
      }
      await store.persist();
      return job;
    },
    async logWastage(jobId, items) {
      const job = db.productionJobs.find((j) => j.id === jobId);
      if (!job) throw new ApiError('job_not_found', 'Job not found.');
      job.wastage.push(...items);
      await store.persist();
      return job;
    },
    async readyJob(jobId) {
      const job = db.productionJobs.find((j) => j.id === jobId);
      if (!job) throw new ApiError('job_not_found', 'Job not found.');
      job.status = 'READY';
      job.readyAt = nowIso();
      const siblings = db.productionJobs.filter((j) => j.orderId === job.orderId);
      const order = db.orders.find((o) => o.id === job.orderId);
      if (order && siblings.every((j) => j.status === 'READY')) {
        if (order.status === 'IN_PRODUCTION' || order.status === 'CONFIRMED' || order.status === 'READY_FOR_PRODUCTION') {
          addHistory(order, 'QUALITY_CHECK', 'kitchen');
        }
      }
      await store.persist();
      return job;
    },
    async inventory() {
      return [...db.inventory];
    },
    async adjustStock(itemId, delta, reason, actor) {
      const item = db.inventory.find((i) => i.id === itemId);
      if (!item) throw new ApiError('item_not_found', 'Stock item not found.');
      const next = item.quantityOnHand + delta;
      if (next < 0) throw new ApiError('insufficient_stock', 'That would take stock below zero.');
      item.quantityOnHand = next;
      audit(store, actor, 'inventory:adjusted', 'inventory_item', item.id, `${item.name}: ${delta > 0 ? '+' : ''}${delta} ${item.unit} (${reason})`);
      if (next <= item.reorderLevel) {
        pushNotification(store, { customerId: null, audience: 'staff', title: 'Low stock', body: `${item.name} is down to ${next} ${item.unit}.`, link: `/stock/${item.id}` });
      }
      await store.persist();
      return item;
    },
    async deliveries() {
      return [...db.deliveries];
    },
    async assignRider(deliveryId, riderId, actor) {
      const delivery = db.deliveries.find((d) => d.id === deliveryId);
      if (!delivery) throw new ApiError('delivery_not_found', 'Delivery not found.');
      const rider = db.staff.find((s) => s.id === riderId);
      if (!rider) throw new ApiError('rider_not_found', 'Rider not found.');
      delivery.riderId = rider.id;
      delivery.riderName = rider.name;
      if (delivery.status === 'PENDING') delivery.status = 'ASSIGNED';
      audit(store, actor, 'delivery:assigned', 'delivery', delivery.id, `${delivery.orderNumber} → ${rider.name}`);
      await store.persist();
      return delivery;
    },
    async dispatchDelivery(deliveryId, actor) {
      const delivery = db.deliveries.find((d) => d.id === deliveryId);
      if (!delivery) throw new ApiError('delivery_not_found', 'Delivery not found.');
      delivery.status = 'IN_TRANSIT';
      const order = db.orders.find((o) => o.id === delivery.orderId);
      if (order && order.status !== 'IN_TRANSIT') {
        addHistory(order, 'IN_TRANSIT', actor);
        pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'On the way', body: `${order.orderNumber} is on its way.`, link: `/orders/${order.id}` });
      }
      pushNotification(store, { customerId: null, audience: 'staff', title: 'Rider out for delivery', body: `${delivery.orderNumber} · ${delivery.riderName ?? 'Unassigned'}`, link: `/deliveries` });
      await store.persist();
      return delivery;
    },
    async completeDelivery(deliveryId, actor) {
      const delivery = db.deliveries.find((d) => d.id === deliveryId);
      if (!delivery) throw new ApiError('delivery_not_found', 'Delivery not found.');
      delivery.status = 'DELIVERED';
      delivery.deliveredAt = nowIso();
      const order = db.orders.find((o) => o.id === delivery.orderId);
      if (order) {
        addHistory(order, 'COMPLETED_DELIVERED', actor);
        settleCashIfNeeded(order);
        pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'Delivered', body: `${order.orderNumber} has been delivered. Enjoy!`, link: `/orders/${order.id}` });
      }
      await store.persist();
      return delivery;
    },
    async failDelivery(deliveryId, actor, reason) {
      const delivery = db.deliveries.find((d) => d.id === deliveryId);
      if (!delivery) throw new ApiError('delivery_not_found', 'Delivery not found.');
      delivery.status = 'FAILED';
      const order = db.orders.find((o) => o.id === delivery.orderId);
      if (order) {
        addHistory(order, 'READY_FOR_DELIVERY', actor, reason);
        pushNotification(store, { customerId: order.customerId, audience: 'customer', title: 'Delivery attempt failed', body: `We could not complete ${order.orderNumber}. We will call you to reschedule.`, link: `/orders/${order.id}` });
      }
      audit(store, actor, 'delivery:failed', 'delivery', delivery.id, reason);
      await store.persist();
      return delivery;
    },
    async staffChatThreads(staff) {
      if (!CHAT_ROLES.includes(staff.role)) return [];
      return [...db.threads].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    },
    async assignChatThread(threadId, staffId, actor) {
      const thread = db.threads.find((t) => t.id === threadId);
      if (!thread) throw new ApiError('thread_not_found', 'Conversation not found.');
      const member = staffId ? db.staff.find((s) => s.id === staffId && s.active) : null;
      if (staffId && !member) throw new ApiError('staff_not_found', 'Choose an active staff member.');
      thread.assignedTo = member ? member.id : null;
      audit(store, actor, 'chat:assigned', 'chat_thread', thread.id, member ? member.name : 'Unassigned');
      await store.persist();
      return thread;
    },
    async staff() {
      return [...db.staff];
    },
    async auditLog(staff) {
      if (staff.role !== 'admin') return [];
      return [...db.audit];
    },
  };

  // Walk-in creation shares the pricing rules through the customer order API.
  const customerApiForOrders = {
    async createWalkInOrder(input: Parameters<TwinApi['ops']['createWalkIn']>[0], actor: string): Promise<Order> {
      const customer = input.customerId ? db.customers.find((c) => c.id === input.customerId) : null;
      if (!customer && input.customerPhone) {
        const created = {
          id: store.nextId('cust'), phone: input.customerPhone, firstName: input.customerName?.trim() || 'Walk-in',
          lastName: '', email: '', dateOfBirth: null, points: 0, referralCode: `WALK${Math.floor(100 + Math.random() * 900)}`,
        };
        db.customers.push(created);
        input = { ...input, customerId: created.id };
      }
      if (input.fulfilment === 'delivery' && !input.address && !input.addressId) {
        input = { ...input, fulfilment: 'pickup' };
      }
      if (input.fulfilment === 'delivery' && !input.address && !input.addressId) {
        throw new ApiError('address_required', 'Choose an address or use pickup.');
      }
      const quote = quoteOrder(store, { ...input, customerId: input.customerId ?? null });
      const address = input.addressId ? db.addresses.find((a) => a.id === input.addressId) ?? null : input.address ? { id: store.nextId('addr'), ...input.address } : null;
      const createdAt = nowIso();
      const order: Order = {
        id: store.nextId('ord'), orderNumber: `TC-${db.seq + 1}`, customerId: input.customerId ?? null, source: 'walk_in',
        status: 'AWAITING_CONFIRMATION', paymentStatus: 'UNPAID', fulfilment: input.fulfilment,
        items: quote.lines.map((line) => ({
          id: store.nextId('oi'), productId: line.productId, productName: line.productName, image: line.image,
          optionIds: input.lines.find((l) => l.productId === line.productId)?.optionIds ?? [],
          optionLabels: line.optionLabels, quantity: line.quantity, unitPrice: line.unitPrice, lineTotal: line.lineTotal,
          note: line.note, fulfilment: line.fulfilment,
        })),
        subtotal: quote.subtotal, discount: quote.discount, deliveryFee: quote.deliveryFee, feeOverridden: false,
        total: quote.total, amountPaid: 0, balanceDue: quote.total, scheduledFor: input.scheduledFor,
        address, carDetails: input.carDetails ?? null, arrivedAt: null, note: input.note,
        history: [{ status: 'AWAITING_CONFIRMATION', at: createdAt, changedBy: actor }], createdAt, updatedAt: createdAt,
      };
      db.orders.unshift(order);
      audit(store, actor, 'order:walk_in_created', 'order', order.id, order.orderNumber);
      await store.persist();
      return order;
    },
  };

  const admin: TwinApi['admin'] = {
    async customers() {
      return [...db.customers].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    },
    async adjustPoints(customerId, delta, reason, actor) {
      const customer = db.customers.find((c) => c.id === customerId);
      if (!customer) throw new ApiError('customer_not_found', 'Customer not found.');
      if (!Number.isInteger(delta) || delta === 0) throw new ApiError('invalid_points', 'Enter a non-zero whole number of points.');
      if (!reason.trim()) throw new ApiError('reason_required', 'Add a reason for the adjustment.');
      if (customer.points + delta < 0) throw new ApiError('insufficient_points', 'The adjustment would take the balance below zero.');
      customer.points += delta;
      const history = db.pointHistory[customerId] ?? [];
      history.unshift({ id: store.nextId('ph'), label: reason.trim(), points: delta, createdAt: nowIso() });
      db.pointHistory[customerId] = history;
      audit(store, actor, 'rewards:adjusted', 'customer', customerId, `${delta > 0 ? '+' : ''}${delta} pts · ${reason.trim()}`);
      await store.persist();
      return customer;
    },
    async giftCards() { return [...db.giftCards]; },
    async saveGiftCard(card) {
      const index = db.giftCards.findIndex((g) => g.id === card.id);
      if (index < 0) throw new ApiError('gift_card_not_found', 'Gift card not found.');
      db.giftCards[index] = card;
      audit(store, 'admin', card.active ? 'gift_card:enabled' : 'gift_card:disabled', 'gift_card', card.id, card.code);
      await store.persist();
      return card;
    },
    async products() { return [...db.products]; },
    async saveProduct(product) {
      const index = db.products.findIndex((p) => p.id === product.id);
      if (index >= 0) db.products[index] = product; else db.products.push(product);
      await store.persist();
      return product;
    },
    async categories() { return [...db.categories]; },
    async saveCategory(category) {
      const index = db.categories.findIndex((c) => c.id === category.id);
      if (index >= 0) db.categories[index] = category; else db.categories.push(category);
      await store.persist();
      return category;
    },
    async banners() { return [...db.banners]; },
    async saveBanner(banner) {
      const index = db.banners.findIndex((b) => b.id === banner.id);
      if (index >= 0) db.banners[index] = banner; else db.banners.push(banner);
      await store.persist();
      return banner;
    },
    async promos() { return [...db.promos]; },
    async savePromo(promo) {
      const index = db.promos.findIndex((p) => p.code === promo.code);
      if (index >= 0) db.promos[index] = promo; else db.promos.push(promo);
      await store.persist();
      return promo;
    },
    async zones() { return [...db.zones]; },
    async saveZone(zone) {
      const index = db.zones.findIndex((z) => z.id === zone.id);
      if (index >= 0) db.zones[index] = zone; else db.zones.push(zone);
      await store.persist();
      return zone;
    },
    async courses() { return [...db.courses]; },
    async saveCourse(course) {
      const index = db.courses.findIndex((c) => c.id === course.id);
      if (index >= 0) db.courses[index] = course; else db.courses.push(course);
      await store.persist();
      return course;
    },
    async sessions() { return [...db.sessions]; },
    async saveSession(session) {
      const index = db.sessions.findIndex((s) => s.id === session.id);
      if (index >= 0) db.sessions[index] = session; else db.sessions.push(session);
      await store.persist();
      return session;
    },
    async enrolments() { return [...db.enrolments]; },
    async siteContent() { return JSON.parse(JSON.stringify(db.site)); },
    async saveSiteContent(content) {
      db.site = content;
      await store.persist();
      return content;
    },
    async uploadImage(path, dataUrl) {
      return { path, url: dataUrl };
    },
  };

  const publicApi: TwinApi['public'] = {
    async courses() {
      return db.courses
        .filter((c) => c.published)
        .map((course) => ({ course, sessions: db.sessions.filter((s) => s.courseId === course.id && new Date(s.startsAt).getTime() > Date.now()) }));
    },
    async siteContent() { return JSON.parse(JSON.stringify(db.site)); },
    async submitEnquiry(input: EnquiryInput) {
      if (!input.name.trim() || !input.message.trim()) throw new ApiError('invalid_enquiry', 'Please add your name and message.');
      const id = store.nextId('enq');
      pushNotification(store, { customerId: null, audience: 'staff', title: 'New website enquiry', body: `${input.name}: ${input.message.slice(0, 90)}` });
      audit(store, 'website', 'enquiry:created', 'enquiry', id, `${input.name} (${input.phone || input.email || 'no contact'})`);
      await store.persist();
      return { id };
    },
    async submitCustomRequest(input) {
      const name = input.name.trim();
      const phone = input.phone.trim();
      const occasion = input.occasion.trim();
      if (!name || !phone) throw new ApiError('contact_required', 'Add your name and phone number so we can send your quote.');
      if (!occasion) throw new ApiError('occasion_required', 'Tell us what you are celebrating.');
      const needed = new Date(input.neededFor);
      if (!input.neededFor || Number.isNaN(needed.getTime())) throw new ApiError('date_required', 'Choose the date you need the cake.');
      const request = {
        id: store.nextId('ccr'),
        occasion,
        servings: Math.max(1, Math.round(Number(input.servings) || 1)),
        tiers: Math.max(1, Math.round(Number(input.tiers) || 1)),
        flavour: input.flavour.trim() || 'Vanilla',
        filling: input.filling.trim() || 'Buttercream',
        message: input.message.trim(),
        referencePhotoNames: [],
        neededFor: needed.toISOString(),
        budget: Number.isFinite(input.budget) ? Math.max(0, input.budget) : 0,
        notes: input.notes.trim(),
        status: 'submitted' as const,
        quoteAmount: null,
        createdAt: nowIso(),
        customerId: null,
        customerName: name,
        customerPhone: phone,
        customerEmail: input.email?.trim() || undefined,
        source: 'website' as const,
      };
      db.customRequests.unshift(request);
      pushNotification(store, { customerId: null, audience: 'staff', title: 'New website cake request', body: `${name}: ${occasion} · ${request.servings} servings`, link: '/requests' });
      audit(store, 'website', 'custom_request:created', 'custom_cake_request', request.id, `${name} (${phone}) · ${occasion}`);
      await store.persist();
      return request;
    },
    async createEnrolment(input) {
      const session = db.sessions.find((s) => s.id === input.sessionId);
      if (!session) throw new ApiError('session_not_found', 'That course session is not available.');
      if (session.seatsTaken + session.seatsHeld >= session.seatsTotal) throw new ApiError('sold_out', 'That session is fully booked.');
      const enrolment = {
        id: store.nextId('enr'), sessionId: session.id, name: input.name.trim(), phone: input.phone.trim(), email: input.email.trim(),
        status: 'pending_payment' as const, createdAt: nowIso(),
      };
      const payment: PaymentIntent = {
        id: store.nextId('pi'), orderId: `enrolment:${enrolment.id}`, method: 'mtn_momo', amount: session.fee,
        kind: 'seat', status: 'pending', provider: 'fake', providerReference: `FAKE-SEAT-${enrolment.id}`,
        createdAt: nowIso(), settledAt: null, failureReason: null,
      };
      session.seatsHeld += 1;
      db.enrolments.unshift(enrolment);
      db.paymentIntents.unshift(payment);
      await store.persist();
      return { enrolment, payment };
    },
    async pollEnrolmentPayment(intentId) {
      const intent = db.paymentIntents.find((i) => i.id === intentId);
      if (!intent) throw new ApiError('intent_not_found', 'Payment not found.');
      if (intent.status === 'pending' && Date.now() - new Date(intent.createdAt).getTime() >= 600) {
        intent.status = 'paid';
        intent.settledAt = nowIso();
        const enrolment = db.enrolments.find((e) => `enrolment:${e.id}` === intent.orderId);
        if (enrolment) {
          enrolment.status = 'confirmed';
          const session = db.sessions.find((s) => s.id === enrolment.sessionId);
          if (session) {
            session.seatsHeld = Math.max(0, session.seatsHeld - 1);
            session.seatsTaken += 1;
          }
          pushNotification(store, { customerId: null, audience: 'staff', title: 'Course enrolment', body: `${enrolment.name} booked a seat${session ? ` · ${session.courseTitle}` : ''}.` });
          audit(store, 'website', 'enrolment:confirmed', 'enrolment', enrolment.id, `${enrolment.name} · ${session?.courseTitle ?? ''}`);
        }
        await store.persist();
      }
      return intent;
    },
  };

  return { ops, admin, public: publicApi };
}

export type { Staff };
