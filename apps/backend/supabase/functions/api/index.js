// Twin Cakery API — Hono edge function (JavaScript).
// Base path /api. All routes return JSON. Reads/writes go through the service role
// client; RLS protects direct PostgREST access. Money, stock and order status are
// computed and validated here, never trusted from the client.

import { Hono, cors } from './_local/hono.js';
import { createClient } from './_local/supabase.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  // Never let a slow DB call hold the edge worker forever.
  global: {
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
  },
});

const app = new Hono().basePath('/api');

app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type', 'apikey', 'x-client-info'],
}));

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (c, status, message) => c.json({ error: message }, status);
const ok = (c, data) => c.json(data);
const money = (v) => Number(v ?? 0);
const nowIso = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const readBody = async (c) => { try { return await c.req.json(); } catch { return {}; } };

app.onError((err, c) => {
  if (err instanceof ApiError) return fail(c, err.status, err.message);
  console.error('api error', err);
  return fail(c, 500, err?.message ?? 'Server error');
});

function normalizePhone(input) {
  const digits = String(input ?? '').replace(/[^\d]/g, '');
  let local = null;
  if (digits.length === 9 && digits.startsWith('7')) local = digits;
  else if (digits.length === 10 && digits.startsWith('07')) local = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith('2567')) local = digits.slice(3);
  if (!local || !/^7\d{8}$/.test(local)) return null;
  return `+256${local}`;
}

const PRICING = { depositPercent: 0.3, depositMin: 20000, pointsPerShilling: 1000, pointValue: 50, minPointsToRedeem: 100 };
const REWARD_LEVELS = [
  { name: 'Sweet Starter', minPoints: 0, benefits: ['Earn points on every order', 'Birthday treat reminder'] },
  { name: 'Cake Lover', minPoints: 500, benefits: ['5% off custom cakes', 'Early access to seasonal bakes'] },
  { name: 'Twin VIP', minPoints: 2000, benefits: ['10% off custom cakes', 'Free delivery in zone 1', 'Priority scheduling'] },
];
const CANCELLABLE = ['AWAITING_CONFIRMATION', 'CONFIRMED', 'PRODUCTION_REVIEW', 'READY_FOR_PRODUCTION'];
const CHAT_ROLES = ['admin', 'sales_manager', 'customer_service'];

function rewardLevelFor(points) {
  let current = REWARD_LEVELS[0];
  for (const level of REWARD_LEVELS) if (points >= level.minPoints) current = level;
  const next = REWARD_LEVELS.find((l) => l.minPoints > points) ?? null;
  return { current, next };
}
const pointsEarned = (total) => Math.floor(Math.max(0, total) / PRICING.pointsPerShilling);
const depositDue = (total) => Math.min(total, Math.max(Math.ceil(total * PRICING.depositPercent), PRICING.depositMin));
const hasMadeToOrder = (order) => (order.items ?? []).some((i) => i.fulfilment === 'made_to_order');
const isStockOnly = (order) => (order.items ?? []).length > 0 && !hasMadeToOrder(order);

function statusAfterConfirm(order) {
  if (hasMadeToOrder(order)) return 'CONFIRMED';
  return order.fulfilment === 'pickup' ? 'AWAITING_COLLECTION' : 'READY_FOR_DELIVERY';
}

function allowedTransitions(order, current) {
  if (current === 'COMPLETED_DELIVERED' || current === 'CANCELLED') return [];
  if (!hasMadeToOrder(order)) {
    const table = {
      AWAITING_CONFIRMATION: ['READY_FOR_DELIVERY', 'AWAITING_COLLECTION', 'CANCELLED'],
      CONFIRMED: ['READY_FOR_DELIVERY', 'AWAITING_COLLECTION', 'CANCELLED'],
      READY_FOR_DELIVERY: order.fulfilment === 'pickup' ? ['AWAITING_COLLECTION'] : ['IN_TRANSIT'],
      AWAITING_COLLECTION: ['COMPLETED_DELIVERED'],
      IN_TRANSIT: ['COMPLETED_DELIVERED'],
    };
    return table[current] ?? [];
  }
  if (current === 'QUALITY_CHECK' && order.fulfilment === 'pickup') return ['AWAITING_COLLECTION'];
  const table = {
    AWAITING_CONFIRMATION: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['IN_PRODUCTION', 'CANCELLED'],
    PRODUCTION_REVIEW: ['IN_PRODUCTION', 'CANCELLED'],
    READY_FOR_PRODUCTION: ['IN_PRODUCTION', 'CANCELLED'],
    IN_PRODUCTION: ['QUALITY_CHECK'],
    QUALITY_CHECK: ['READY_FOR_DELIVERY'],
    READY_FOR_DELIVERY: order.fulfilment === 'pickup' ? ['AWAITING_COLLECTION'] : ['IN_TRANSIT'],
    AWAITING_COLLECTION: ['COMPLETED_DELIVERED'],
    IN_TRANSIT: ['COMPLETED_DELIVERED'],
  };
  return table[current] ?? [];
}
const nextStatus = (order, current) => allowedTransitions(order, current).filter((s) => s !== 'CANCELLED')[0] ?? null;

function optionPrice(product, optionIds) {
  let unitPrice = money(product.base_price);
  const labels = [];
  for (const group of product.option_groups ?? []) {
    for (const ch of group.option_choices ?? []) {
      if (!(optionIds ?? []).includes(ch.id)) continue;
      labels.push(ch.label);
      if (ch.price !== null && ch.price !== undefined) unitPrice += money(ch.price);
      else unitPrice += money(ch.price_delta);
    }
  }
  return { unitPrice, labels };
}

function mapCustomer(row) {
  return { id: row.id, phone: row.phone, firstName: row.first_name, lastName: row.last_name, email: row.email, dateOfBirth: row.date_of_birth, points: row.points, referralCode: row.referral_code };
}
function mapStaff(row) { return { id: row.id, name: row.name, phone: row.phone, role: row.role, active: row.active }; }
function mapCategory(row) { return { id: row.id, name: row.name, description: row.description ?? '', image: row.image, displayOrder: row.display_order, subcategories: row.subcategories ?? [] }; }
function mapProduct(row) {
  const groups = (row.option_groups ?? []).map((g) => ({ id: g.id, name: g.name, mandatory: g.mandatory, kind: g.kind, choices: (g.option_choices ?? []).map((ch) => ({ id: ch.id, label: ch.label, priceDelta: money(ch.price_delta), price: ch.price != null ? money(ch.price) : undefined })) }));
  return { id: row.id, sku: row.sku, name: row.name, description: row.description ?? '', categoryId: row.category_id, subcategory: row.subcategory ?? '', basePrice: money(row.base_price), currency: row.currency ?? 'UGX', image: row.image, images: Array.isArray(row.images) ? row.images : [], fulfilment: row.fulfilment, leadTimeHours: row.lead_time_hours, stock: row.stock, optionGroups: groups, tags: row.tags ?? [], active: row.active, catalogueVisible: row.catalogue_visible };
}
function mapZone(row) { return { id: row.id, name: row.name, fee: money(row.fee), active: row.active }; }
function mapBanner(row) { return { id: row.id, title: row.title, subtitle: row.subtitle, image: row.image, link: row.link ?? null, active: row.active }; }
function mapAddress(row) { return { id: row.id, label: row.label, labelText: row.label_text, line: row.line, plot: row.plot, building: row.building, landmark: row.landmark, directions: row.directions, lat: row.lat, lng: row.lng, zoneId: row.zone_id, dropOffPreference: row.drop_off_preference, note: row.note }; }
function mapOrderItem(row) { return { id: row.id, productId: row.product_id, productName: row.product_name, image: row.image, optionIds: row.option_ids ?? [], optionLabels: row.option_labels ?? [], quantity: row.quantity, unitPrice: money(row.unit_price), lineTotal: money(row.line_total), note: row.note, fulfilment: row.fulfilment }; }
function mapOrderRow(row, items, history) {
  return { id: row.id, orderNumber: row.order_number, customerId: row.customer_id, source: row.source, status: row.status, paymentStatus: row.payment_status, fulfilment: row.fulfilment, items: (items ?? []).map(mapOrderItem), subtotal: money(row.subtotal), discount: money(row.discount), deliveryFee: money(row.delivery_fee), feeOverridden: row.fee_overridden, promoCode: row.promo_code ?? undefined, giftCardCode: row.gift_card_code ?? undefined, giftCardApplied: money(row.gift_card_applied), pointsRedeemed: row.points_redeemed ?? 0, pointsEarned: row.points_earned ?? 0, total: money(row.total), amountPaid: money(row.amount_paid), balanceDue: money(row.balance_due), scheduledFor: row.scheduled_for, address: row.address ?? null, carDetails: row.car_details, arrivedAt: row.arrived_at, note: row.note ?? undefined, history: (history ?? []).map((h) => ({ status: h.new_status, at: h.created_at, changedBy: h.changed_by, reason: h.reason ?? undefined })), createdAt: row.created_at, updatedAt: row.updated_at };
}
async function loadOrder(id) {
  const { data: row } = await admin.from('orders').select('*').eq('id', id).maybeSingle();
  if (!row) return null;
  const { data: items } = await admin.from('order_items').select('*').eq('order_id', id);
  const { data: history } = await admin.from('order_status_history').select('*').eq('order_id', id).order('created_at');
  return mapOrderRow(row, items, history);
}
function mapIntent(row) { return { id: row.id, orderId: row.order_id, method: row.method, amount: money(row.amount), kind: row.kind, status: row.status, provider: row.provider, providerReference: row.provider_reference, createdAt: row.created_at, settledAt: row.settled_at, failureReason: row.failure_reason }; }
function mapJob(row) { return { id: row.id, orderId: row.order_id, orderNumber: row.order_number, itemName: row.item_name, quantity: row.quantity, status: row.status, dueAt: row.due_at, startedAt: row.started_at, readyAt: row.ready_at, materials: row.materials ?? [], wastage: row.wastage ?? [] }; }
function mapInventory(row) { return { id: row.id, name: row.name, sku: row.sku, category: row.category, unit: row.unit, quantityOnHand: money(row.quantity_on_hand), reorderLevel: money(row.reorder_level), unitCost: money(row.unit_cost) }; }
function mapDelivery(row, riderName = null) { return { id: row.id, orderId: row.order_id, orderNumber: row.order_number, riderId: row.rider_id, riderName: riderName ?? null, status: row.status, fee: money(row.fee), addressLine: row.address_line, zoneId: row.zone_id, createdAt: row.created_at, deliveredAt: row.delivered_at }; }
function mapCustomRequest(row) { return { id: row.id, occasion: row.occasion, servings: row.servings, tiers: row.tiers, flavour: row.flavour, filling: row.filling, message: row.message, referencePhotoNames: row.reference_photo_names ?? [], referencePhotos: row.reference_photos ?? [], referenceAudio: row.reference_audio ?? null, referenceVideo: row.reference_video ?? null, neededFor: row.needed_for, budget: money(row.budget), notes: row.notes, status: row.status, quoteAmount: row.quote_amount != null ? money(row.quote_amount) : null, createdAt: row.created_at, customerName: row.customer_name, customerPhone: row.customer_phone, customerEmail: row.customer_email, source: row.source, customerId: row.customer_id }; }
function mapThread(row) { return { id: row.id, customerId: row.customer_id, customerName: row.customer_name, orderId: row.order_id, assignedTo: row.assigned_to, unreadForCustomer: row.unread_for_customer, unreadForStaff: row.unread_for_staff, updatedAt: row.updated_at }; }
function mapGiftCard(row) { return { id: row.id, code: row.code, initialBalance: money(row.initial_balance), balance: money(row.balance), active: row.active, createdAt: row.created_at, expiresAt: row.expires_at }; }
function mapSession(row, courseTitle) { return { id: row.id, courseId: row.course_id, courseTitle: courseTitle ?? '', startsAt: row.starts_at, fee: money(row.fee), seatsTotal: row.seats_total, seatsHeld: row.seats_held, seatsTaken: row.seats_taken }; }
function mapEnrolment(row) { return { id: row.id, sessionId: row.session_id, name: row.name, phone: row.phone, email: row.email, status: row.status, createdAt: row.created_at }; }

async function notify({ customerId = null, audience = 'staff', title, body, link = null }) {
  await admin.from('notifications').insert({ id: uid('ntf'), customer_id: customerId, audience, title, body, link, read: false });
}
async function audit(actor, action, entity, entityId, detail) {
  await admin.from('audit_logs').insert({ id: uid('aud'), actor, action, entity, entity_id: entityId, detail: detail ?? '' });
}
async function addHistory(orderId, previousStatus, newStatus, changedBy, reason = null) {
  await admin.from('order_status_history').insert({ id: uid('osh'), order_id: orderId, previous_status: previousStatus, new_status: newStatus, changed_by: changedBy, reason });
}

// ---------- Auth (Supabase Auth / GoTrue) ----------
// Customer and staff sessions are real Supabase Auth sessions (JWT access token +
// refresh token). The edge function checks the Bearer token on every protected route.
// The fixed test OTP is kept only while DEV_AUTH is on (no SMS provider yet).

const AUTH_BASE = `${SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;
// GoTrue admin calls need a legacy JWT key. New sb_secret keys are rejected as Bearer tokens.
const AUTH_ADMIN_KEY = Deno.env.get('AUTH_ADMIN_KEY') || SERVICE_KEY;
const ANON_KEY = Deno.env.get('AUTH_ANON_KEY') || Deno.env.get('SUPABASE_ANON_KEY') || SERVICE_KEY;
const DEV_AUTH = (Deno.env.get('DEV_AUTH') ?? '1') !== '0';
const OTP = '1234';
const encoder = new TextEncoder();

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (input) => Uint8Array.from(atob(input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)), (ch) => ch.charCodeAt(0));

async function hmacHex(message) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(`tc-auth:${SERVICE_KEY}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function sha256Hex(message) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(message));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
// The GoTrue password is derived from the server key, so logins never rotate it and
// never revoke other active sessions of the same user.
async function derivedPassword(email) {
  return `Tc-${await hmacHex(`password:${String(email).toLowerCase()}`)}`;
}
async function signChallenge(kind, data) {
  const payload = JSON.stringify({ k: kind, d: data, e: Date.now() + 5 * 60 * 1000 });
  return `${b64url(encoder.encode(payload))}.${(await hmacHex(payload)).slice(0, 32)}`;
}
async function readChallenge(kind, token) {
  const [encoded, sig] = String(token ?? '').split('.');
  if (!encoded || !sig) return null;
  try {
    const payload = new TextDecoder().decode(unb64url(encoded));
    const parsed = JSON.parse(payload);
    if (parsed.k !== kind || typeof parsed.e !== 'number' || parsed.e < Date.now()) return null;
    if ((await hmacHex(payload)).slice(0, 32) !== sig) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function authFetch(path, { method = 'GET', body, token, key = AUTH_ADMIN_KEY } = {}) {
  const headers = { apikey: ANON_KEY, 'content-type': 'application/json', authorization: `Bearer ${token ?? key}` };
  const res = await fetch(`${AUTH_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text().catch(() => '');
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  return { ok: res.ok, status: res.status, data, text };
}

async function findAuthUserByEmail(email) {
  const wanted = email.toLowerCase();
  for (let page = 1; page <= 10; page++) {
    const res = await authFetch(`/admin/users?page=${page}&per_page=200`);
    if (!res.ok) {
      console.error('auth list users failed', res.status, res.text);
      throw new ApiError(502, 'Could not reach the login service.');
    }
    const users = res.data?.users ?? (Array.isArray(res.data) ? res.data : []);
    const found = users.find((u) => String(u.email ?? '').toLowerCase() === wanted);
    if (found) return found;
    if (users.length < 200) break;
  }
  return null;
}

async function ensureAuthUser(email, metadata) {
  let user = await findAuthUserByEmail(email);
  if (!user) {
    const created = await authFetch('/admin/users', {
      method: 'POST',
      body: { email, password: await derivedPassword(email), email_confirm: true, app_metadata: metadata },
    });
    if (created.ok && created.data?.id) return created.data;
    user = await findAuthUserByEmail(email);
    if (!user) throw new ApiError(502, 'Could not create your login. Try again.');
    return user;
  }
  if (metadata) {
    const updated = await authFetch(`/admin/users/${user.id}`, { method: 'PUT', body: { app_metadata: { ...(user.app_metadata ?? {}), ...metadata } } });
    if (updated.ok && updated.data) return updated.data;
  }
  return user;
}

async function passwordGrant(email, password) {
  const res = await fetch(`${AUTH_BASE}/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw new ApiError(502, 'Could not start your session. Please try again.');
  return { token: data.access_token, refreshToken: data.refresh_token, expiresAt: data.expires_at };
}

async function issueSession(email, metadata) {
  const user = await ensureAuthUser(email, metadata);
  const password = await derivedPassword(email);
  try {
    return await passwordGrant(email, password);
  } catch {
    // First login for an older user, or the server key changed: set the derived password once.
    const updated = await authFetch(`/admin/users/${user.id}`, { method: 'PUT', body: { password, email_confirm: true } });
    if (!updated.ok) throw new ApiError(502, 'Could not start your session. Please try again.');
    return passwordGrant(email, password);
  }
}

const customerAuthEmail = (id) => `cust-${String(id).toLowerCase()}@customer.twin-cakery.local`;
const staffAuthEmail = (id) => `staff-${String(id).toLowerCase()}@staff.twin-cakery.local`;

async function customerSession(customer) {
  const email = customerAuthEmail(customer.id);
  const user = await ensureAuthUser(email, { customer_id: customer.id });
  if (!customer.auth_user_id) {
    const { error } = await admin.from('customers').update({ auth_user_id: user.id, updated_at: nowIso() }).eq('id', customer.id);
    if (error) throw new ApiError(500, error.message);
  }
  const session = await issueSession(email, { customer_id: customer.id });
  return { ...session, user: mapCustomer(customer) };
}

async function staffSession(member) {
  const session = await issueSession(staffAuthEmail(member.id), { staff_id: member.id });
  return { ...session, staff: mapStaff(member) };
}

async function authUserFromRequest(c) {
  const header = c.req.header('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return null;
  const jwt = header.slice(7).trim();
  if (!jwt) return null;
  const res = await authFetch('/user', { method: 'GET', token: jwt, key: jwt });
  if (!res.ok || !res.data?.id) return null;
  return res.data;
}

async function customerFromRequest(c) {
  const user = await authUserFromRequest(c);
  if (!user) return null;
  const { data } = await admin.from('customers').select('*').eq('auth_user_id', user.id).maybeSingle();
  return data ?? null;
}

async function requireCustomer(c) {
  const customer = await customerFromRequest(c);
  if (!customer) throw new ApiError(401, 'Please sign in again.');
  return customer;
}

async function staffFromAuthUser(user) {
  if (!user) return null;
  let id = user.app_metadata?.staff_id ?? null;
  if (!id) {
    const match = /^staff-([a-z0-9-]+)@staff\.twin-cakery\.local$/i.exec(String(user.email ?? ''));
    if (match) id = match[1];
  }
  if (!id) return null;
  const { data } = await admin.from('staff').select('*').eq('id', id).maybeSingle();
  return data ?? null;
}

async function staffFromRequest(c) {
  return staffFromAuthUser(await authUserFromRequest(c));
}

async function requireStaff(c, roles = null) {
  const user = await authUserFromRequest(c);
  if (!user) throw new ApiError(401, 'Please sign in again.');
  const member = await staffFromAuthUser(user);
  if (!member || !member.active) throw new ApiError(401, 'Please sign in again.');
  if (roles && !roles.includes(member.role)) throw new ApiError(403, 'You do not have permission for this action.');
  return member;
}

async function staffCodeMatches(member, raw) {
  const stored = String(member.access_code ?? '').trim();
  const input = raw.trim();
  if (!stored) return { match: false, upgrade: null };
  if (stored.startsWith('sha256:')) {
    return { match: stored.slice(7) === await sha256Hex(input.toUpperCase()), upgrade: null };
  }
  if (stored.toUpperCase() === input.toUpperCase()) {
    return { match: true, upgrade: `sha256:${await sha256Hex(input.toUpperCase())}` };
  }
  return { match: false, upgrade: null };
}

// Route guards: /admin/* needs an active admin staff session; /ops/* needs any active staff session.
app.use('*', async (c, next) => {
  if (c.req.method === 'OPTIONS') return next();
  const raw = new URL(c.req.raw.url).pathname;
  const idx = raw.indexOf('/api/');
  const path = idx >= 0 ? raw.slice(idx + 4) : raw;
  if (path === '/admin/uploadImage') await requireStaff(c);
  else if (path.startsWith('/admin/')) await requireStaff(c, ['admin']);
  else if (path.startsWith('/ops/')) await requireStaff(c);
  else if (path === '/orders/uploadReference') await requireCustomer(c);
  await next();
});

app.post('/auth/requestOtp', async (c) => {
  const body = await readBody(c);
  const phone = normalizePhone(body.phone);
  if (!phone) throw new ApiError(400, 'Enter a valid Ugandan phone number, e.g. 0758 461 389.');
  if (!DEV_AUTH) throw new ApiError(503, 'SMS login is not switched on yet.');
  const channel = body.channel === 'sms' ? 'sms' : 'whatsapp';
  const challengeId = await signChallenge('otp', phone);
  return ok(c, { challengeId, phone, channel, resendAfter: 60, devCode: OTP });
});

app.post('/auth/verifyOtp', async (c) => {
  const body = await readBody(c);
  const challenge = await readChallenge('otp', body.challengeId);
  if (!challenge) throw new ApiError(400, 'That code has expired. Request a new one.');
  if (!DEV_AUTH) throw new ApiError(503, 'SMS login is not switched on yet.');
  if (String(body.code ?? '') !== OTP) throw new ApiError(400, 'Incorrect code. Check the digits and try again.');
  const phone = challenge.d;
  const { data: existing } = await admin.from('customers').select('*').eq('phone', phone).maybeSingle();
  if (existing) {
    const session = await customerSession(existing);
    return ok(c, { session, isNewUser: false, needsPhone: false });
  }
  const signupToken = await signChallenge('signup', phone);
  return ok(c, { session: null, isNewUser: true, needsPhone: false, signupToken });
});

app.post('/auth/createProfile', async (c) => {
  const body = await readBody(c);
  const challenge = await readChallenge('signup', body.signupToken);
  if (!challenge) throw new ApiError(400, 'Your sign-up session expired. Please verify your phone again.');
  const phone = challenge.d;
  const profile = body.profile ?? {};
  const { data: taken } = await admin.from('customers').select('*').eq('phone', phone).maybeSingle();
  if (taken) return ok(c, await customerSession(taken));
  const firstName = String(profile.firstName ?? '').trim();
  const id = uid('cust');
  const { data, error } = await admin.from('customers').insert({
    id, phone, first_name: firstName, last_name: String(profile.lastName ?? '').trim(),
    email: String(profile.email ?? '').trim(), date_of_birth: profile.dateOfBirth || null, points: 0,
    referral_code: `${firstName.toUpperCase().slice(0, 5)}${Math.floor(100 + Math.random() * 900)}`,
  }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return ok(c, await customerSession(data));
});

app.post('/auth/social', async (c) => {
  const body = await readBody(c);
  const provider = body.provider === 'x' ? 'x' : 'google';
  const email = `demo.${provider}@example.com`;
  let { data: customer } = await admin.from('customers').select('*').eq('email', email).maybeSingle();
  if (!customer) {
    const id = uid('cust');
    const { data, error } = await admin.from('customers').insert({
      id, phone: `social-${provider}`, first_name: 'Demo', last_name: provider === 'google' ? 'Google' : 'X User',
      email, points: 0, referral_code: `DEMO${Math.floor(100 + Math.random() * 900)}`,
    }).select('*').single();
    if (error) throw new ApiError(500, error.message);
    customer = data;
  }
  const hasPhone = Boolean(customer.phone) && !String(customer.phone).startsWith('social-');
  const session = await customerSession(customer);
  return ok(c, { session, needsPhone: !hasPhone, isNewUser: !hasPhone });
});

app.post('/auth/completePhone', async (c) => {
  const body = await readBody(c);
  const customer = await requireCustomer(c);
  const phone = normalizePhone(body.phone);
  if (!phone) throw new ApiError(400, 'Enter a valid Ugandan phone number.');
  const { data: taken } = await admin.from('customers').select('id').eq('phone', phone).maybeSingle();
  if (taken && taken.id !== customer.id) throw new ApiError(400, 'That phone number is already linked to another account.');
  if (!DEV_AUTH) throw new ApiError(503, 'SMS login is not switched on yet.');
  const channel = body.channel === 'sms' ? 'sms' : 'whatsapp';
  const challengeId = await signChallenge('phone', `${customer.id}|${phone}`);
  return ok(c, { challengeId, phone, channel, resendAfter: 60, devCode: OTP });
});

app.post('/auth/verifyPhone', async (c) => {
  const body = await readBody(c);
  const challenge = await readChallenge('phone', body.challengeId);
  if (!challenge) throw new ApiError(400, 'That code has expired. Request a new one.');
  if (!DEV_AUTH) throw new ApiError(503, 'SMS login is not switched on yet.');
  if (String(body.code ?? '') !== OTP) throw new ApiError(400, 'Incorrect code. Check the digits and try again.');
  const [customerId, phone] = String(challenge.d ?? '').split('|');
  if (!customerId || !normalizePhone(phone)) throw new ApiError(400, 'That code has expired. Request a new one.');
  const profile = body.profile ?? {};
  const patch = { phone, updated_at: nowIso() };
  if (profile.firstName) patch.first_name = String(profile.firstName).trim();
  if (profile.lastName) patch.last_name = String(profile.lastName).trim();
  if (profile.email) patch.email = String(profile.email).trim();
  if (profile.dateOfBirth) patch.date_of_birth = profile.dateOfBirth;
  const { data, error } = await admin.from('customers').update(patch).eq('id', customerId).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return ok(c, await customerSession(data));
});

app.post('/auth/signInAsGuest', async (c) => {
  let { data: guest } = await admin.from('customers').select('*').eq('id', 'cust-guest').maybeSingle();
  if (!guest) {
    const { data, error } = await admin.from('customers').insert({ id: 'cust-guest', phone: '', first_name: 'Guest', last_name: '', email: '', points: 0, referral_code: 'GUEST' }).select('*').single();
    if (error) throw new ApiError(500, error.message);
    guest = data;
  }
  return ok(c, await customerSession(guest));
});

app.post('/auth/me', async (c) => {
  const customer = await customerFromRequest(c);
  return ok(c, customer ? mapCustomer(customer) : null);
});

app.post('/auth/updateProfile', async (c) => {
  const body = await readBody(c);
  const customer = await requireCustomer(c);
  const patchIn = body.patch ?? {};
  const patch = { updated_at: nowIso() };
  if (patchIn.phone !== undefined) {
    const phone = normalizePhone(patchIn.phone);
    if (!phone) throw new ApiError(400, 'Enter a valid Ugandan phone number.');
    const { data: taken } = await admin.from('customers').select('id').eq('phone', phone).maybeSingle();
    if (taken && taken.id !== customer.id) throw new ApiError(400, 'That phone number is already linked to another account.');
    patch.phone = phone;
  }
  if (patchIn.firstName !== undefined) patch.first_name = String(patchIn.firstName).trim();
  if (patchIn.lastName !== undefined) patch.last_name = String(patchIn.lastName).trim();
  if (patchIn.email !== undefined) patch.email = String(patchIn.email).trim();
  if (patchIn.dateOfBirth !== undefined) patch.date_of_birth = patchIn.dateOfBirth || null;
  const { data, error } = await admin.from('customers').update(patch).eq('id', customer.id).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return ok(c, mapCustomer(data));
});

app.post('/auth/staffLogin', async (c) => {
  const body = await readBody(c);
  const raw = String(body.phoneOrCode ?? body.code ?? '').trim();
  const { data: list } = await admin.from('staff').select('*').eq('active', true);
  let member = null;
  let upgrade = null;
  for (const row of list ?? []) {
    const result = await staffCodeMatches(row, raw);
    if (result.match) { member = row; upgrade = result.upgrade; break; }
  }
  if (!member) member = (list ?? []).find((s) => s.phone && s.phone === raw) ?? null;
  if (!member) throw new ApiError(401, 'That staff code is not recognised.');
  if (upgrade) {
    const { error } = await admin.from('staff').update({ access_code: upgrade }).eq('id', member.id);
    if (!error) member = { ...member, access_code: upgrade };
  }
  return ok(c, await staffSession(member));
});

app.post('/auth/staffMe', async (c) => {
  const member = await staffFromRequest(c);
  return ok(c, member && member.active ? mapStaff(member) : null);
});

app.on(['GET', 'POST'], '/catalogue/list', async (c) => {
  const q = c.req.method === 'GET' ? { categoryId: c.req.query('categoryId'), subcategory: c.req.query('subcategory'), search: c.req.query('search'), fulfilment: c.req.query('fulfilment') } : (await readBody(c)).q ?? (await readBody(c));
  const body = c.req.method === 'GET' ? {} : await readBody(c);
  const query = c.req.method === 'GET' ? q : body.q ?? body;
  const { data: products, error } = await admin.from('products').select('*, option_groups(*, option_choices(*))').eq('active', true).eq('catalogue_visible', true).order('created_at', { ascending: true });
  if (error) throw new ApiError(500, error.message);
  const term = String(query?.search ?? '').trim().toLowerCase();
  const rows = (products ?? [])
    .filter((p) => (query?.categoryId ? p.category_id === query.categoryId : true))
    .filter((p) => (query?.subcategory ? p.subcategory === query.subcategory : true))
    .filter((p) => (query?.fulfilment ? p.fulfilment === query.fulfilment : true))
    .filter((p) => {
      if (!term) return true;
      return p.name.toLowerCase().includes(term) || (p.description ?? '').toLowerCase().includes(term) ||
        (p.tags ?? []).some((t) => String(t).includes(term)) || (p.subcategory ?? '').toLowerCase().includes(term);
    });
  return ok(c, rows.map(mapProduct));
});

app.on(['GET', 'POST'], '/catalogue/get', async (c) => {
  const id = c.req.method === 'GET' ? c.req.query('id') : (await readBody(c)).id;
  const { data } = await admin.from('products').select('*, option_groups(*, option_choices(*))').eq('id', id).eq('active', true).maybeSingle();
  return ok(c, data ? mapProduct(data) : null);
});
app.on(['GET', 'POST'], '/catalogue/categories', async (c) => {
  const { data } = await admin.from('categories').select('*').order('display_order');
  return ok(c, (data ?? []).map(mapCategory));
});
app.on(['GET', 'POST'], '/catalogue/banners', async (c) => {
  const { data } = await admin.from('banners').select('*').eq('active', true);
  return ok(c, (data ?? []).map(mapBanner));
});
app.on(['GET', 'POST'], '/catalogue/zones', async (c) => {
  const { data } = await admin.from('delivery_zones').select('*').eq('active', true);
  return ok(c, (data ?? []).map(mapZone));
});

app.post('/addresses/list', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('customer_addresses').select('*').eq('customer_id', body.customerId);
  return ok(c, (data ?? []).map(mapAddress));
});
app.post('/addresses/save', async (c) => {
  const body = await readBody(c);
  const input = body.address ?? {};
  const id = input.id ?? uid('addr');
  const row = { id, customer_id: body.customerId, label: input.label ?? 'other', label_text: input.labelText ?? null, line: input.line ?? '', plot: input.plot ?? null, building: input.building ?? null, landmark: input.landmark ?? null, directions: input.directions ?? null, lat: input.lat ?? null, lng: input.lng ?? null, zone_id: input.zoneId ?? null, drop_off_preference: input.dropOffPreference ?? 'hand_to_me', note: input.note ?? null };
  const { data, error } = await admin.from('customer_addresses').upsert(row).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return ok(c, mapAddress(data));
});
app.post('/addresses/remove', async (c) => {
  const body = await readBody(c);
  await admin.from('customer_addresses').delete().eq('id', body.id);
  return ok(c, { ok: true });
});

async function loadProductsByIds(ids) {
  const uniq = [...new Set((ids ?? []).filter(Boolean))];
  if (!uniq.length) return new Map();
  const { data, error } = await admin.from('products').select('*, option_groups(*, option_choices(*))').in('id', uniq);
  if (error) throw new ApiError(500, error.message);
  return new Map((data ?? []).map((p) => [p.id, p]));
}

async function quoteOrder(input) {
  const linesIn = input.lines ?? [];
  const pmap = await loadProductsByIds(linesIn.map((l) => l.productId));
  const priced = [];
  for (const line of linesIn) {
    const product = pmap.get(line.productId);
    if (!product || product.active === false) throw new ApiError(400, 'One of your items is no longer available.');
    const optionIds = line.optionIds ?? [];
    const { unitPrice, labels } = optionPrice(product, optionIds);
    const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1));
    const note = line.note ?? input.itemNotes?.[line.productId];
    for (const group of product.option_groups ?? []) {
      if (!group.mandatory) continue;
      const chosen = (group.option_choices ?? []).some((ch) => optionIds.includes(ch.id));
      if (!chosen) throw new ApiError(400, `Please choose a ${group.name.toLowerCase()} for ${product.name}.`);
    }
    if (product.fulfilment === 'stock' && product.stock !== null && product.stock !== undefined && product.stock < quantity) {
      throw new ApiError(400, `Only ${Math.max(0, product.stock)} of ${product.name} left on the shelf.`);
    }
    priced.push({ product, optionIds, optionLabels: labels, quantity, unitPrice, lineTotal: unitPrice * quantity, note, key: `${product.id}:${[...optionIds].sort().join(',')}` });
  }
  if (priced.length === 0) throw new ApiError(400, 'Your cart is empty.');

  let promo = null;
  if (input.promoCode) {
    const { data: promos } = await admin.from('promo_codes').select('*');
    const code = String(input.promoCode).trim().toUpperCase();
    promo = (promos ?? []).find((p) => String(p.code).toUpperCase() === code) ?? null;
  }
  const promoValid = Boolean(promo && promo.active);
  const promoMessage = input.promoCode ? (promoValid ? 'Promo applied' : 'That promo code is not valid') : undefined;

  const zoneId = input.address?.zoneId ?? (input.addressId
    ? (await admin.from('customer_addresses').select('zone_id').eq('id', input.addressId).maybeSingle()).data?.zone_id
    : null);
  let zoneFee = null;
  if (zoneId) {
    const { data: z } = await admin.from('delivery_zones').select('fee').eq('id', zoneId).maybeSingle();
    if (z) zoneFee = money(z.fee);
  }

  let giftCard = null;
  if (input.giftCardCode) {
    const { data: cards } = await admin.from('gift_cards').select('*');
    const code = String(input.giftCardCode).trim().toUpperCase();
    giftCard = (cards ?? []).find((g) => String(g.code).toUpperCase() === code && g.active) ?? null;
  }

  let customer = null;
  if (input.customerId) {
    customer = (await admin.from('customers').select('*').eq('id', input.customerId).maybeSingle()).data ?? null;
  }
  const redeemPoints = customer && input.redeemPoints ? Math.min(customer.points, Math.max(0, input.redeemPoints)) : 0;

  const subtotal = priced.reduce((s, l) => s + l.lineTotal, 0);
  let discount = 0;
  if (promoValid && subtotal >= money(promo.min_subtotal)) {
    const raw = promo.kind === 'percent' ? (subtotal * money(promo.value)) / 100 : money(promo.value);
    discount = Math.min(subtotal, Math.max(0, Math.round(raw)));
  }
  const deliveryFee = input.fulfilment === 'pickup' ? 0 : Math.max(0, Math.round(zoneFee ?? 0));
  const afterDiscount = Math.max(0, subtotal - discount);
  const points = Math.max(0, Math.floor(redeemPoints));
  const pointsDiscount = points >= PRICING.minPointsToRedeem ? Math.min(afterDiscount, points * PRICING.pointValue) : 0;
  const beforeGiftCard = afterDiscount + deliveryFee - pointsDiscount;
  const giftCardApplied = Math.min(Math.max(0, beforeGiftCard), Math.max(0, Math.floor(giftCard ? money(giftCard.balance) : 0)));
  const total = Math.max(0, beforeGiftCard - giftCardApplied);

  const lines = priced.map(({ product, optionLabels, quantity, unitPrice, lineTotal, note, key }) => ({ key, productId: product.id, productName: product.name, optionLabels, quantity, unitPrice, lineTotal, image: product.image, fulfilment: product.fulfilment, note }));
  const maxLead = priced.reduce((max, { product }) => (product.fulfilment === 'made_to_order' ? Math.max(max, product.lead_time_hours ?? 0) : max), 0);
  return { quote: { subtotal, discount, deliveryFee, giftCardApplied, pointsDiscount, total, promoValid, promoMessage, allowsDeposit: lines.some((l) => l.fulfilment === 'made_to_order'), allowsCashOnDelivery: lines.length > 0 && lines.every((l) => l.fulfilment === 'stock'), depositDue: depositDue(total), maxLeadTimeHours: maxLead, lines }, priced, giftCard, customer, promo };
}

app.post('/orders/quote', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? body;
  const { quote } = await quoteOrder(input);
  return ok(c, quote);
});

async function saveAddress(customerId, input) {
  const id = input.id ?? uid('addr');
  const row = { id, customer_id: customerId, label: input.label ?? 'other', label_text: input.labelText ?? null, line: input.line ?? '', plot: input.plot ?? null, building: input.building ?? null, landmark: input.landmark ?? null, directions: input.directions ?? null, lat: input.lat ?? null, lng: input.lng ?? null, zone_id: input.zoneId ?? null, drop_off_preference: input.dropOffPreference ?? 'hand_to_me', note: input.note ?? null };
  const { data, error } = await admin.from('customer_addresses').upsert(row).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return mapAddress(data);
}

async function placeOrder(input, idempotencyKey, source = 'app', actor = 'customer') {
  if (idempotencyKey) {
    const { data: existing } = await admin.from('orders').select('id').eq('idempotency_key', idempotencyKey).maybeSingle();
    if (existing) return loadOrder(existing.id);
  }
  const linesIn = input.lines ?? [];
  if (!linesIn.length) throw new ApiError(400, 'Your cart is empty.');
  if (input.fulfilment === 'car' && !input.carDetails?.plate) throw new ApiError(400, 'Add your car make, colour and number plate for Bring to my car.');
  if (input.fulfilment === 'delivery' && !input.address && !input.addressId) throw new ApiError(400, 'Choose a delivery address.');
  const { quote, giftCard } = await quoteOrder(input);
  if (input.scheduledFor) {
    const requested = new Date(input.scheduledFor).getTime();
    if (requested < Date.now() + quote.maxLeadTimeHours * 3600 * 1000 - 60 * 1000) throw new ApiError(400, `This order needs at least ${quote.maxLeadTimeHours} hours. Choose a later time.`);
  }
  if (input.giftCardCode && quote.giftCardApplied === 0 && !giftCard) throw new ApiError(400, 'That gift card code is not valid.');

  let address = null;
  if (input.addressId) {
    const { data: a } = await admin.from('customer_addresses').select('*').eq('id', input.addressId).maybeSingle();
    if (a) address = mapAddress(a);
  } else if (input.address) {
    if (input.customerId) {
      address = await saveAddress(input.customerId, input.address);
    } else {
      address = { ...input.address };
    }
  }
  const orderId = uid('ord');
  const orderNumber = `TC-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
  const pointsRedeemed = quote.pointsDiscount > 0 ? Math.floor(quote.pointsDiscount / PRICING.pointValue) : 0;
  const orderRow = { id: orderId, order_number: orderNumber, customer_id: input.customerId ?? null, source, status: 'AWAITING_CONFIRMATION', payment_status: 'UNPAID', fulfilment: input.fulfilment, subtotal: quote.subtotal, discount: quote.discount, delivery_fee: quote.deliveryFee, fee_overridden: false, promo_code: quote.promoValid ? String(input.promoCode ?? '').trim().toUpperCase() : null, gift_card_code: quote.giftCardApplied > 0 ? String(input.giftCardCode ?? '').trim().toUpperCase() : null, gift_card_applied: quote.giftCardApplied, points_redeemed: pointsRedeemed, points_earned: 0, total: quote.total, amount_paid: 0, balance_due: quote.total, scheduled_for: input.scheduledFor ?? null,   address_id: (input.customerId && address?.id) ? address.id : null, address, car_details: input.carDetails ?? null, arrived_at: null, note: input.note ?? null, idempotency_key: idempotencyKey ?? null };
  const { data: order, error } = await admin.from('orders').insert(orderRow).select('*').single();
  if (error) throw new ApiError(500, error.message);

  const itemRows = quote.lines.map((line) => {
    const match = linesIn.find((l) => `${l.productId}:${[...(l.optionIds ?? [])].sort().join(',')}` === line.key) ?? linesIn.find((l) => l.productId === line.productId);
    return { id: uid('oi'), order_id: orderId, product_id: line.productId, product_name: line.productName, image: line.image, option_ids: match?.optionIds ?? [], option_labels: line.optionLabels, quantity: line.quantity, unit_price: line.unitPrice, line_total: line.lineTotal, note: line.note ?? null, fulfilment: line.fulfilment };
  });
  if (itemRows.length) {
    const { error: itemError } = await admin.from('order_items').insert(itemRows);
    if (itemError) throw new ApiError(500, itemError.message);
  }
  await addHistory(orderId, null, 'AWAITING_CONFIRMATION', actor);

  if (input.customerId && pointsRedeemed > 0) {
    const { data: cust } = await admin.from('customers').select('points').eq('id', input.customerId).maybeSingle();
    if (cust) {
      await admin.from('customers').update({ points: Math.max(0, cust.points - pointsRedeemed) }).eq('id', input.customerId);
      await admin.from('loyalty_transactions').insert({ id: uid('lt'), customer_id: input.customerId, delta: -pointsRedeemed, reason: `Redeemed on ${orderNumber}` });
    }
  }
  if (quote.giftCardApplied > 0 && giftCard) {
    const newBalance = Math.max(0, money(giftCard.balance) - quote.giftCardApplied);
    await admin.from('gift_cards').update({ balance: newBalance, active: newBalance > 0 }).eq('id', giftCard.id);
    await admin.from('gift_card_transactions').insert({ id: uid('gct'), card_id: giftCard.id, amount: -quote.giftCardApplied, kind: 'order' });
  }

  if (orderRow.customer_id) await notify({ customerId: orderRow.customer_id, audience: 'customer', title: 'Order received', body: `We received ${orderNumber}. We will confirm it shortly.`, link: `/orders/${orderId}` });
  await notify({ customerId: null, audience: 'staff', title: 'New order placed', body: `${orderNumber} · ${input.fulfilment} · ${itemRows.length} item(s)`, link: `/orders/${orderId}` });
  return loadOrder(orderId);
}

app.post('/orders/place', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? body;
  const order = await placeOrder(input, body.idempotencyKey ?? body.key, 'app', 'customer');
  return ok(c, order);
});

app.post('/orders/get', async (c) => {
  const body = await readBody(c);
  return ok(c, await loadOrder(body.id ?? body.orderId));
});

app.post('/orders/list', async (c) => {
  const body = await readBody(c);
  const { data: rows } = await admin.from('orders').select('*').eq('customer_id', body.customerId).order('created_at', { ascending: false });
  const result = [];
  for (const row of rows ?? []) result.push(await loadOrder(row.id));
  return ok(c, result);
});

app.post('/orders/repeat', async (c) => {
  const body = await readBody(c);
  const { data: original } = await admin.from('orders').select('*').eq('id', body.orderId).maybeSingle();
  if (!original) throw new ApiError(404, 'Order not found.');
  const { data: items } = await admin.from('order_items').select('*').eq('order_id', original.id);
  const input = { customerId: body.customerId ?? original.customer_id, fulfilment: original.fulfilment, lines: (items ?? []).map((item) => ({ productId: item.product_id, optionIds: item.option_ids ?? [], quantity: item.quantity, note: item.note ?? undefined })), addressId: original.address_id ?? null, address: original.address ?? null, carDetails: original.car_details ?? null, scheduledFor: null, note: original.note ?? undefined };
  const order = await placeOrder(input, `repeat-${original.id}-${Date.now()}`, original.source === 'walk_in' ? 'walk_in' : 'app', 'customer');
  return ok(c, order);
});

app.post('/orders/cancel', async (c) => {
  const body = await readBody(c);
  const { data: order } = await admin.from('orders').select('*').eq('id', body.orderId).maybeSingle();
  if (!order || (body.customerId && order.customer_id !== body.customerId)) throw new ApiError(404, 'Order not found.');
  if (!CANCELLABLE.includes(order.status)) throw new ApiError(400, 'Baking has started. Please chat with us and a manager can help.');
  await admin.from('orders').update({ status: 'CANCELLED', updated_at: nowIso() }).eq('id', order.id);
  await addHistory(order.id, order.status, 'CANCELLED', 'customer');
  await notify({ customerId: order.customer_id, audience: 'customer', title: 'Order cancelled', body: `${order.order_number} was cancelled.`, link: `/orders/${order.id}` });
  await notify({ customerId: null, audience: 'staff', title: 'Order cancelled', body: `${order.order_number} was cancelled by the customer.`, link: `/orders/${order.id}` });
  return ok(c, await loadOrder(order.id));
});

app.post('/orders/arrive', async (c) => {
  const body = await readBody(c);
  const { data: order } = await admin.from('orders').select('*').eq('id', body.orderId).maybeSingle();
  if (!order) throw new ApiError(404, 'Order not found.');
  await admin.from('orders').update({ arrived_at: nowIso(), updated_at: nowIso() }).eq('id', order.id);
  const car = order.car_details ? ` · ${order.car_details.colour} ${order.car_details.makeModel} (${order.car_details.plate})` : '';
  await notify({ customerId: null, audience: 'staff', title: 'Customer has arrived', body: `${order.order_number} is waiting at your car park${car}.`, link: `/orders/${order.id}` });
  return ok(c, await loadOrder(order.id));
});

app.post('/orders/customRequests', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('custom_cake_requests').select('*').eq('customer_id', body.customerId).order('created_at', { ascending: false });
  return ok(c, (data ?? []).map(mapCustomRequest));
});

app.post('/orders/submitCustomRequest', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? {};
  const id = uid('ccr');
  const photos = Array.isArray(input.referencePhotos) ? input.referencePhotos.filter((u) => typeof u === 'string' && u).slice(0, 2) : [];
  const audio = typeof input.referenceAudio === 'string' && input.referenceAudio ? input.referenceAudio : null;
  const video = typeof input.referenceVideo === 'string' && input.referenceVideo ? input.referenceVideo : null;
  const { data, error } = await admin.from('custom_cake_requests').insert({ id, customer_id: body.customerId ?? null, occasion: input.occasion ?? '', servings: input.servings ?? 0, tiers: input.tiers ?? 1, flavour: input.flavour ?? '', filling: input.filling ?? '', message: input.message ?? '', reference_photo_names: input.referencePhotoNames ?? [], reference_photos: photos, reference_audio: audio, reference_video: video, needed_for: input.neededFor ?? '', budget: input.budget ?? 0, notes: input.notes ?? '', status: 'submitted', source: input.source ?? 'app', customer_name: input.customerName ?? null, customer_phone: input.customerPhone ?? null, customer_email: input.customerEmail ?? null }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  if (body.customerId) await notify({ customerId: body.customerId, audience: 'customer', title: 'Request received', body: 'Our team will send you a quote for your custom cake.' });
  await notify({ customerId: null, audience: 'staff', title: 'New custom cake request', body: `${input.occasion ?? 'Custom cake'} · ${input.servings ?? 0} servings`, link: '/custom-requests' });
  return ok(c, mapCustomRequest(data));
});
// ---------- Payments ----------
app.post('/payments/start', async (c) => {
  const body = await readBody(c);
  const orderId = body.orderId;
  const input = body.input ?? {};
  const idempotencyKey = body.idempotencyKey;
  if (idempotencyKey) {
    const { data: existing } = await admin.from('payment_intents').select('*').eq('idempotency_key', idempotencyKey).maybeSingle();
    if (existing) return ok(c, mapIntent(existing));
  }
  const { data: order } = await admin.from('orders').select('*').eq('id', orderId).maybeSingle();
  if (!order) throw new ApiError(404, 'Order not found.');
  const balance = Math.max(0, money(order.total) - money(order.amount_paid));
  if (balance <= 0) throw new ApiError(400, 'This order is already paid.');
  if (order.status === 'CANCELLED') throw new ApiError(400, 'This order was cancelled.');
  const { data: items } = await admin.from('order_items').select('*').eq('order_id', orderId);
  const method = input.method ?? 'mtn_momo';
  const kind = input.kind ?? 'full';
  if (method === 'cash') {
    const allStock = (items ?? []).every((item) => item.fulfilment === 'stock');
    if (!allStock) throw new ApiError(400, 'Cash on delivery is only available when every item is ready stock.');
    if (order.fulfilment === 'pickup') throw new ApiError(400, 'Pay on pickup is not available. Choose mobile money or card.');
  }
  let amount = balance;
  if (kind === 'deposit') {
    const madeToOrder = (items ?? []).some((item) => item.fulfilment === 'made_to_order');
    if (!madeToOrder) throw new ApiError(400, 'Ready-stock orders are paid in full.');
    amount = Math.min(balance, depositDue(money(order.total)));
  }
  const intentId = uid('pi');
  const { data: intent, error } = await admin.from('payment_intents').insert({ id: intentId, order_id: orderId, method, amount, kind, status: 'pending', provider: 'fake', provider_reference: `FAKE-${intentId}`, idempotency_key: idempotencyKey ?? null }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  if (method !== 'cash') await admin.from('orders').update({ payment_status: 'PROCESSING', updated_at: nowIso() }).eq('id', orderId);
  return ok(c, mapIntent(intent));
});

app.post('/payments/poll', async (c) => {
  const body = await readBody(c);
  const intentId = body.intentId;
  const { data: intent } = await admin.from('payment_intents').select('*').eq('id', intentId).maybeSingle();
  if (!intent) throw new ApiError(404, 'Payment not found.');
  const age = Date.now() - new Date(intent.created_at).getTime();
  if (intent.status === 'pending' && intent.method !== 'cash' && age > 2000) {
    await admin.from('payment_intents').update({ status: 'paid', settled_at: nowIso() }).eq('id', intentId);
    await admin.from('payments').insert({ id: uid('pay'), order_id: intent.order_id, intent_id: intentId, amount: intent.amount, method: intent.method, status: 'paid' });
    if (String(intent.order_id ?? '').startsWith('giftcard:')) {
      const cardId = intent.order_id.slice('giftcard:'.length);
      await admin.from('gift_cards').update({ active: true }).eq('id', cardId);
    } else {
      const { data: order } = await admin.from('orders').select('*').eq('id', intent.order_id).maybeSingle();
      if (order) {
        const newPaid = money(order.amount_paid) + money(intent.amount);
        const balance = Math.max(money(order.total) - newPaid, 0);
        const patch = { amount_paid: newPaid, balance_due: balance, payment_status: balance <= 0 ? 'PAID' : 'PARTIALLY_PAID', updated_at: nowIso() };
        if (intent.kind === 'full' && order.customer_id) {
          const earned = pointsEarned(intent.amount);
          if (earned > 0) {
            patch.points_earned = (order.points_earned ?? 0) + earned;
            const { data: cust } = await admin.from('customers').select('points').eq('id', order.customer_id).maybeSingle();
            if (cust) {
              await admin.from('customers').update({ points: cust.points + earned }).eq('id', order.customer_id);
              await admin.from('loyalty_transactions').insert({ id: uid('lt'), customer_id: order.customer_id, delta: earned, reason: `Earned on ${order.order_number}` });
            }
          }
        }
        await admin.from('orders').update(patch).eq('id', order.id);
        await notify({ customerId: order.customer_id, audience: 'customer', title: 'Payment received', body: `${order.order_number} · payment of UGX ${money(intent.amount).toLocaleString('en-US')} received.`, link: `/orders/${order.id}` });
        await notify({ customerId: null, audience: 'staff', title: 'Payment received', body: `${order.order_number} · UGX ${money(intent.amount).toLocaleString('en-US')} (${String(intent.method).replace(/_/g, ' ')}).`, link: `/orders/${order.id}` });
        await audit('system', 'payment:settled', 'order', order.id, `UGX ${money(intent.amount).toLocaleString('en-US')} via ${intent.method}`);
      }
    }
  }
  const { data: updated } = await admin.from('payment_intents').select('*').eq('id', intentId).single();
  return ok(c, mapIntent(updated));
});

app.post('/payments/listForOrder', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('payment_intents').select('*').eq('order_id', body.orderId);
  return ok(c, (data ?? []).map(mapIntent));
});
// ---------- Ops ----------
async function loadOrderRaw(id) {
  const { data: row } = await admin.from('orders').select('*').eq('id', id).maybeSingle();
  if (!row) throw new ApiError(404, 'Order not found.');
  const { data: items } = await admin.from('order_items').select('*').eq('order_id', id);
  return { row, items: items ?? [] };
}

app.post('/ops/staff', async (c) => {
  const { data } = await admin.from('staff').select('*').eq('active', true);
  return ok(c, (data ?? []).map(mapStaff));
});

// ---------- Ops (production jobs + inventory + today + orders) ----------
app.post('/ops/today', async (c) => {
  const body = await readBody(c);
  const { data: orders } = await admin.from('orders').select('*');
  const active = (orders ?? []).filter((o) => o.status !== 'COMPLETED_DELIVERED' && o.status !== 'CANCELLED');
  const startOfToday = new Date(); startOfToday.setHours(0,0,0,0);
  const endOfToday = new Date(startOfToday); endOfToday.setDate(endOfToday.getDate()+1);
  const dueToday = active.filter((o) => {
    const due = o.scheduled_for ? new Date(o.scheduled_for) : new Date(o.created_at);
    return due >= startOfToday && due < endOfToday;
  });
  const lateOrders = active.filter((o) => {
    if (!o.scheduled_for) return false;
    const due = new Date(o.scheduled_for);
    return due < new Date() && !['READY_FOR_DELIVERY','AWAITING_COLLECTION','IN_TRANSIT'].includes(o.status);
  });
  const { data: invs } = await admin.from('inventory_items').select('*');
  const lowStock = (invs ?? []).filter((i) => money(i.quantity_on_hand) <= money(i.reorder_level));
  const newOrderCount = (orders ?? []).filter((o) => o.status === 'AWAITING_CONFIRMATION').length;
  const { data: reqs } = await admin.from('custom_cake_requests').select('id').eq('status','submitted');
  const { data: threads } = await admin.from('chat_threads').select('unread_for_staff');
  const unreadChats = (threads ?? []).reduce((s,t) => s + (t.unread_for_staff ?? 0), 0);
  const arrivedCarOrders = active.filter((o) => o.fulfilment === 'car' && o.arrived_at);
  return ok(c, { dueToday: await Promise.all(dueToday.map(async (o) => loadOrder(o.id))), lateOrders: await Promise.all(lateOrders.map(async (o) => loadOrder(o.id))), lowStock: (lowStock ?? []).map(mapInventory), newOrderCount, newCustomRequests: (reqs ?? []).length, unreadChats, arrivedCarOrders: await Promise.all(arrivedCarOrders.map(async (o) => loadOrder(o.id))) });
});

app.post('/ops/orders', async (c) => {
  const { data: rows } = await admin.from('orders').select('*').order('created_at', { ascending: false });
  const result = [];
  for (const row of rows ?? []) result.push(await loadOrder(row.id));
  return ok(c, result);
});

app.post('/ops/jobs', async (c) => {
  const { data } = await admin.from('production_jobs').select('*').order('due_at');
  return ok(c, (data ?? []).map(mapJob));
});

app.post('/ops/startJob', async (c) => {
  const body = await readBody(c);
  const jobId = body.jobId;
  const { data: job } = await admin.from('production_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!job) throw new ApiError(404, 'Job not found.');
  if (job.status !== 'QUEUED') throw new ApiError(400, 'This job has already started.');
  await admin.from('production_jobs').update({ status: 'BAKING', started_at: nowIso() }).eq('id', jobId);
  const { data: updated } = await admin.from('production_jobs').select('*').eq('id', jobId).single();
  return ok(c, mapJob(updated));
});

app.post('/ops/decorateJob', async (c) => {
  const body = await readBody(c);
  const jobId = body.jobId;
  const { data: job } = await admin.from('production_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!job) throw new ApiError(404, 'Job not found.');
  if (job.status !== 'BAKING') throw new ApiError(400, 'Start the job before decorating.');
  await admin.from('production_jobs').update({ status: 'DECORATING' }).eq('id', jobId);
  const { data: updated } = await admin.from('production_jobs').select('*').eq('id', jobId).single();
  return ok(c, mapJob(updated));
});

app.post('/ops/logMaterials', async (c) => {
  const body = await readBody(c);
  const jobId = body.jobId;
  const items = body.items ?? [];
  const { data: job } = await admin.from('production_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!job) throw new ApiError(404, 'Job not found.');
  const materials = [...(job.materials ?? []), ...items];
  await admin.from('production_jobs').update({ materials }).eq('id', jobId);
  for (const used of items) {
    const { data: invs } = await admin.from('inventory_items').select('*');
    const inv = (invs ?? []).find((i) => i.category === 'ingredient' && String(i.name).toLowerCase().includes(String(used.name ?? '').toLowerCase()));
    if (inv) await admin.from('inventory_items').update({ quantity_on_hand: Math.max(0, money(inv.quantity_on_hand) - money(used.quantity)) }).eq('id', inv.id);
  }
  const { data: updated } = await admin.from('production_jobs').select('*').eq('id', jobId).single();
  return ok(c, mapJob(updated));
});

app.post('/ops/logWastage', async (c) => {
  const body = await readBody(c);
  const jobId = body.jobId;
  const items = body.items ?? [];
  const { data: job } = await admin.from('production_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!job) throw new ApiError(404, 'Job not found.');
  const wastage = [...(job.wastage ?? []), ...items];
  await admin.from('production_jobs').update({ wastage }).eq('id', jobId);
  const { data: updated } = await admin.from('production_jobs').select('*').eq('id', jobId).single();
  return ok(c, mapJob(updated));
});

app.post('/ops/readyJob', async (c) => {
  const body = await readBody(c);
  const jobId = body.jobId;
  const { data: job } = await admin.from('production_jobs').select('*').eq('id', jobId).maybeSingle();
  if (!job) throw new ApiError(404, 'Job not found.');
  await admin.from('production_jobs').update({ status: 'READY', ready_at: nowIso() }).eq('id', jobId);
  const { data: siblings } = await admin.from('production_jobs').select('*').eq('order_id', job.order_id);
  const allReady = (siblings ?? []).every((j) => (j.id === jobId ? true : j.status === 'READY'));
  if (allReady) {
    const { data: order } = await admin.from('orders').select('*').eq('id', job.order_id).maybeSingle();
    if (order && ['CONFIRMED','IN_PRODUCTION','READY_FOR_PRODUCTION','PRODUCTION_REVIEW'].includes(order.status)) {
      await admin.from('orders').update({ status: 'QUALITY_CHECK', updated_at: nowIso() }).eq('id', job.order_id);
      await addHistory(job.order_id, order.status, 'QUALITY_CHECK', 'kitchen');
    }
  }
  const { data: updated } = await admin.from('production_jobs').select('*').eq('id', jobId).single();
  return ok(c, mapJob(updated));
});

app.post('/ops/inventory', async (c) => {
  const { data } = await admin.from('inventory_items').select('*');
  return ok(c, (data ?? []).map(mapInventory));
});

app.post('/ops/adjustStock', async (c) => {
  const body = await readBody(c);
  const itemId = body.itemId;
  const delta = Number(body.delta ?? 0);
  const reason = body.reason;
  const actor = body.actor;
  const { data: item } = await admin.from('inventory_items').select('*').eq('id', itemId).maybeSingle();
  if (!item) throw new ApiError(404, 'Item not found.');
  const next = Math.max(0, money(item.quantity_on_hand) + delta);
  await admin.from('inventory_items').update({ quantity_on_hand: next }).eq('id', itemId);
  await admin.from('inventory_transactions').insert({ id: uid('itx'), item_id: itemId, kind: delta >= 0 ? 'receive' : 'deduct', quantity: Math.abs(delta), reason: reason ?? '', actor: (typeof actor === 'string' ? actor : actor?.id ?? 'staff') });
  const { data: updated } = await admin.from('inventory_items').select('*').eq('id', itemId).single();
  return ok(c, mapInventory(updated));
});
app.post('/ops/confirm', async (c) => {
  const body = await readBody(c);
  const orderId = body.orderId;
  const actor = typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff');
  const { row, items } = await loadOrderRaw(orderId);
  if (['CONFIRMED', 'READY_FOR_DELIVERY', 'AWAITING_COLLECTION'].includes(row.status)) return ok(c, await loadOrder(orderId));
  if (row.status !== 'AWAITING_CONFIRMATION') throw new ApiError(400, `Cannot confirm an order that is ${row.status}.`);
  for (const item of items) {
    const { data: product } = await admin.from('products').select('*').eq('id', item.product_id).maybeSingle();
    if (!product) continue;
    if (item.fulfilment === 'stock') {
      if (product.stock !== null && product.stock !== undefined) {
        const next = product.stock < item.quantity ? 0 : product.stock - item.quantity;
        await admin.from('products').update({ stock: next }).eq('id', product.id);
      }
      const { data: invs } = await admin.from('inventory_items').select('*').eq('category', 'finished_good');
      const firstWord = String(product.name).split(' ')[0].toLowerCase();
      const inv = (invs ?? []).find((i) => i.name.toLowerCase().includes(firstWord));
      if (inv) await admin.from('inventory_items').update({ quantity_on_hand: Math.max(0, money(inv.quantity_on_hand) - item.quantity) }).eq('id', inv.id);
    } else {
      const dueMs = row.scheduled_for ? new Date(row.scheduled_for).getTime() : Date.now() + (product.lead_time_hours || 24) * 3600 * 1000;
      await admin.from('production_jobs').insert({ id: uid('job'), order_id: orderId, order_number: row.order_number, item_name: item.product_name, quantity: item.quantity, status: 'QUEUED', due_at: new Date(dueMs).toISOString() });
    }
  }
  const fullOrder = { fulfilment: row.fulfilment, items: items.map(mapOrderItem) };
  const next = statusAfterConfirm(fullOrder);
  await admin.from('orders').update({ status: next, updated_at: nowIso() }).eq('id', orderId);
  await addHistory(orderId, row.status, next, actor);
  const mapped = await loadOrder(orderId);
  if (next === 'READY_FOR_DELIVERY' || next === 'AWAITING_COLLECTION') await ensureDelivery(mapped);
  await notify({ customerId: row.customer_id, audience: 'customer', title: 'Order confirmed', body: `${row.order_number} is confirmed${hasMadeToOrder(mapped) ? ' and headed to the kitchen' : ' and ready soon'}.`, link: `/orders/${orderId}` });
  await audit(actor, 'order:confirmed', 'order', orderId, `${row.order_number} confirmed`);
  return ok(c, await loadOrder(orderId));
});

async function settleCashIfNeeded(orderRow) {
  const { data: cash } = await admin.from('payment_intents').select('*').eq('order_id', orderRow.id).eq('method', 'cash').eq('status', 'pending').maybeSingle();
  if (!cash) return;
  await admin.from('payment_intents').update({ status: 'paid', settled_at: nowIso() }).eq('id', cash.id);
  const newPaid = money(orderRow.amount_paid) + money(cash.amount);
  const balance = Math.max(money(orderRow.total) - newPaid, 0);
  await admin.from('orders').update({ amount_paid: newPaid, balance_due: balance, payment_status: balance <= 0 ? 'PAID' : 'PARTIALLY_PAID', updated_at: nowIso() }).eq('id', orderRow.id);
}

app.post('/ops/advance', async (c) => {
  const body = await readBody(c);
  const orderId = body.orderId;
  const staff = body.staff ?? {};
  const actor = staff.id ?? (typeof body.actor === 'string' ? body.actor : 'staff');
  const { row, items } = await loadOrderRaw(orderId);
  if (row.status === 'AWAITING_CONFIRMATION') {
    const r = await app.request('/api/ops/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId, actor }) });
    return ok(c, await r.json());
  }
  const mapped = { fulfilment: row.fulfilment, items: items.map(mapOrderItem) };
  const next = nextStatus(mapped, row.status);
  if (!next) throw new ApiError(400, `No next step from ${row.status}.`);
  await admin.from('orders').update({ status: next, updated_at: nowIso() }).eq('id', orderId);
  await addHistory(orderId, row.status, next, actor);
  if (next === 'IN_PRODUCTION') {
    const { data: jobs } = await admin.from('production_jobs').select('*').eq('order_id', orderId).eq('status', 'QUEUED');
    for (const job of jobs ?? []) await admin.from('production_jobs').update({ status: 'BAKING', started_at: nowIso() }).eq('id', job.id);
  }
  if (next === 'READY_FOR_DELIVERY' || next === 'AWAITING_COLLECTION') {
    await ensureDelivery(await loadOrder(orderId));
    await notify({ customerId: row.customer_id, audience: 'customer', title: next === 'AWAITING_COLLECTION' ? 'Ready for pickup' : 'Your order is ready', body: `${row.order_number} is ${next === 'AWAITING_COLLECTION' ? 'ready to collect' : 'ready for delivery'}.`, link: `/orders/${orderId}` });
  }
  if (next === 'IN_TRANSIT') {
    await admin.from('deliveries').update({ status: 'IN_TRANSIT' }).eq('order_id', orderId);
    await notify({ customerId: row.customer_id, audience: 'customer', title: 'On the way', body: `${row.order_number} is on its way to you.`, link: `/orders/${orderId}` });
  }
  if (next === 'COMPLETED_DELIVERED') {
    await admin.from('deliveries').update({ status: 'DELIVERED', delivered_at: nowIso() }).eq('order_id', orderId);
    await settleCashIfNeeded(row);
    await notify({ customerId: row.customer_id, audience: 'customer', title: 'Order completed', body: `Enjoy your order ${row.order_number}! Tap to rate your experience.`, link: `/orders/${orderId}` });
  }
  return ok(c, await loadOrder(orderId));
});

app.post('/ops/cancelOrder', async (c) => {
  const body = await readBody(c);
  const orderId = body.orderId;
  const actor = typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff');
  const { row } = await loadOrderRaw(orderId);
  if (row.status === 'COMPLETED_DELIVERED' || row.status === 'CANCELLED') throw new ApiError(400, 'This order can no longer be cancelled.');
  await admin.from('orders').update({ status: 'CANCELLED', updated_at: nowIso() }).eq('id', orderId);
  await addHistory(orderId, row.status, 'CANCELLED', actor, body.reason ?? null);
  const { data: jobs } = await admin.from('production_jobs').select('*').eq('order_id', orderId);
  for (const job of jobs ?? []) if (job.status !== 'READY') await admin.from('production_jobs').update({ status: 'QUEUED' }).eq('id', job.id);
  await notify({ customerId: row.customer_id, audience: 'customer', title: 'Order cancelled', body: `${row.order_number} was cancelled by our team. ${body.reason ?? ''}`.trim(), link: `/orders/${orderId}` });
  await audit(actor, 'order:cancelled', 'order', orderId, body.reason ?? '');
  return ok(c, await loadOrder(orderId));
});

app.post('/ops/overrideFee', async (c) => {
  const body = await readBody(c);
  const orderId = body.orderId;
  const actor = typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff');
  const fee = Number(body.fee);
  if (!Number.isFinite(fee) || fee < 0) throw new ApiError(400, 'Enter a valid delivery fee.');
  const { row } = await loadOrderRaw(orderId);
  const previous = money(row.delivery_fee);
  const nextFee = Math.round(fee);
  const pointsDiscount = (row.points_redeemed ?? 0) * PRICING.pointValue;
  const total = Math.max(0, money(row.subtotal) - money(row.discount) + nextFee - money(row.gift_card_applied) - pointsDiscount);
  const balance = Math.max(0, total - money(row.amount_paid));
  await admin.from('orders').update({ delivery_fee: nextFee, fee_overridden: true, total, balance_due: balance, updated_at: nowIso() }).eq('id', orderId);

  await admin.from('deliveries').update({ fee: nextFee }).eq('order_id', orderId);
  await audit(actor, 'delivery:fee_overridden', 'order', orderId, `${row.order_number}: UGX ${previous} → UGX ${nextFee}`);
  return ok(c, await loadOrder(orderId));
});

async function ensureDelivery(order) {
  if (order.fulfilment === 'pickup') return;
  const { data: existing } = await admin.from('deliveries').select('id').eq('order_id', order.id).maybeSingle();
  if (existing) return;
  await admin.from('deliveries').insert({ id: uid('del'), order_id: order.id, order_number: order.orderNumber, status: 'PENDING', fee: order.deliveryFee, address_line: order.address?.line ?? 'Bring to my car', zone_id: order.address?.zoneId ?? null });
}

async function staffNameMap() {
  const { data } = await admin.from('staff').select('id, name');
  return new Map((data ?? []).map((s) => [s.id, s.name]));
}
async function loadDelivery(id) {
  const { data: row } = await admin.from('deliveries').select('*').eq('id', id).maybeSingle();
  if (!row) throw new ApiError(404, 'Delivery not found.');
  const names = await staffNameMap();
  return mapDelivery(row, row.rider_id ? names.get(row.rider_id) ?? null : null);
}

app.post('/ops/deliveries', async (c) => {
  const { data } = await admin.from('deliveries').select('*');
  const names = await staffNameMap();
  return ok(c, (data ?? []).map((row) => mapDelivery(row, row.rider_id ? names.get(row.rider_id) ?? null : null)));
});

app.post('/ops/assignRider', async (c) => {
  const body = await readBody(c);
  const { data: rider } = await admin.from('staff').select('*').eq('id', body.riderId).maybeSingle();
  if (!rider) throw new ApiError(404, 'Rider not found.');
  const { data: delivery } = await admin.from('deliveries').select('*').eq('id', body.deliveryId).maybeSingle();
  if (!delivery) throw new ApiError(404, 'Delivery not found.');
  const patch = { rider_id: rider.id };
  if (delivery.status === 'PENDING') patch.status = 'ASSIGNED';
  await admin.from('deliveries').update(patch).eq('id', body.deliveryId);
  await audit(body.actor ?? 'staff', 'delivery:assigned', 'delivery', delivery.id, `${delivery.order_number} → ${rider.name}`);
  return ok(c, await loadDelivery(body.deliveryId));
});

app.post('/ops/dispatchDelivery', async (c) => {
  const body = await readBody(c);
  const { data: delivery } = await admin.from('deliveries').select('*').eq('id', body.deliveryId).maybeSingle();
  if (!delivery) throw new ApiError(404, 'Delivery not found.');
  await admin.from('deliveries').update({ status: 'IN_TRANSIT' }).eq('id', body.deliveryId);
  const { data: order } = await admin.from('orders').select('*').eq('id', delivery.order_id).maybeSingle();
  if (order && order.status !== 'IN_TRANSIT') {
    await admin.from('orders').update({ status: 'IN_TRANSIT', updated_at: nowIso() }).eq('id', order.id);
    await addHistory(order.id, order.status, 'IN_TRANSIT', body.actor ?? 'staff');
    await notify({ customerId: order.customer_id, audience: 'customer', title: 'On the way', body: `${order.order_number} is on its way.`, link: `/orders/${order.id}` });
  }
  const names = await staffNameMap();
  await notify({ customerId: null, audience: 'staff', title: 'Rider out for delivery', body: `${delivery.order_number} · ${delivery.rider_id ? names.get(delivery.rider_id) ?? 'Rider' : 'Unassigned'}`, link: '/deliveries' });
  return ok(c, await loadDelivery(body.deliveryId));
});

app.post('/ops/completeDelivery', async (c) => {
  const body = await readBody(c);
  const { data: delivery } = await admin.from('deliveries').select('*').eq('id', body.deliveryId).maybeSingle();
  if (!delivery) throw new ApiError(404, 'Delivery not found.');
  await admin.from('deliveries').update({ status: 'DELIVERED', delivered_at: nowIso() }).eq('id', body.deliveryId);
  const { data: order } = await admin.from('orders').select('*').eq('id', delivery.order_id).maybeSingle();
  if (order) {
    await admin.from('orders').update({ status: 'COMPLETED_DELIVERED', updated_at: nowIso() }).eq('id', order.id);
    await addHistory(order.id, order.status, 'COMPLETED_DELIVERED', body.actor ?? 'staff');
    await settleCashIfNeeded(order);
    await notify({ customerId: order.customer_id, audience: 'customer', title: 'Delivered', body: `${order.order_number} has been delivered. Enjoy!`, link: `/orders/${order.id}` });
  }
  return ok(c, await loadDelivery(body.deliveryId));
});

app.post('/ops/failDelivery', async (c) => {
  const body = await readBody(c);
  const { data: delivery } = await admin.from('deliveries').select('*').eq('id', body.deliveryId).maybeSingle();
  if (!delivery) throw new ApiError(404, 'Delivery not found.');
  await admin.from('deliveries').update({ status: 'FAILED', failure_reason: body.reason ?? null }).eq('id', body.deliveryId);
  const { data: order } = await admin.from('orders').select('*').eq('id', delivery.order_id).maybeSingle();
  if (order) {
    await admin.from('orders').update({ status: 'READY_FOR_DELIVERY', updated_at: nowIso() }).eq('id', order.id);
    await addHistory(order.id, order.status, 'READY_FOR_DELIVERY', body.actor ?? 'staff', body.reason ?? null);
    await notify({ customerId: order.customer_id, audience: 'customer', title: 'Delivery attempt failed', body: `We could not complete ${order.order_number}. We will call you to reschedule.`, link: `/orders/${order.id}` });
  }
  await audit(body.actor ?? 'staff', 'delivery:failed', 'delivery', delivery.id, body.reason ?? '');
  return ok(c, await loadDelivery(body.deliveryId));
});
// ---------- Custom requests / walk-in ----------
app.post('/ops/customRequests', async (c) => {
  const { data } = await admin.from('custom_cake_requests').select('*').order('created_at', { ascending: false });
  return ok(c, (data ?? []).map(mapCustomRequest));
});

app.post('/ops/quoteRequest', async (c) => {
  const body = await readBody(c);
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, 'Enter a quote amount.');
  const { data: reqRow } = await admin.from('custom_cake_requests').select('*').eq('id', body.requestId).maybeSingle();
  if (!reqRow) throw new ApiError(404, 'Request not found.');
  await admin.from('custom_cake_requests').update({ status: 'quoted', quote_amount: Math.round(amount) }).eq('id', body.requestId);
  if (reqRow.customer_id) await notify({ customerId: reqRow.customer_id, audience: 'customer', title: 'Your quote is ready', body: `Quote for ${reqRow.occasion}: UGX ${Math.round(amount).toLocaleString('en-US')}.` });
  await audit(typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff'), 'quotation:sent', 'custom_request', reqRow.id, `UGX ${Math.round(amount)}`);
  const { data } = await admin.from('custom_cake_requests').select('*').eq('id', body.requestId).single();
  return ok(c, mapCustomRequest(data));
});

app.post('/ops/staffChatThreads', async (c) => {
  const body = await readBody(c);
  const staff = body.staff ?? {};
  if (!CHAT_ROLES.includes(staff.role)) return ok(c, []);
  const { data } = await admin.from('chat_threads').select('*').order('updated_at', { ascending: false });
  return ok(c, (data ?? []).map(mapThread));
});

app.post('/ops/assignChatThread', async (c) => {
  const body = await readBody(c);
  const { data: thread } = await admin.from('chat_threads').select('*').eq('id', body.threadId).maybeSingle();
  if (!thread) throw new ApiError(404, 'Conversation not found.');
  let member = null;
  if (body.staffId) {
    const { data } = await admin.from('staff').select('*').eq('id', body.staffId).eq('active', true).maybeSingle();
    if (!data) throw new ApiError(404, 'Choose an active staff member.');
    member = data;
  }
  await admin.from('chat_threads').update({ assigned_to: member ? member.id : null }).eq('id', body.threadId);
  await audit(typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff'), 'chat:assigned', 'chat_thread', thread.id, member ? member.name : 'Unassigned');
  const { data } = await admin.from('chat_threads').select('*').eq('id', body.threadId).single();
  return ok(c, mapThread(data));
});

app.post('/ops/auditLog', async (c) => {
  const body = await readBody(c);
  if ((body.staff?.role ?? '') !== 'admin') return ok(c, []);
  const { data } = await admin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
  return ok(c, (data ?? []).map((r) => ({ id: r.id, actor: r.actor, action: r.action, entity: r.entity, entityId: r.entity_id, detail: r.detail, createdAt: r.created_at })));
});

app.post('/ops/createWalkIn', async (c) => {
  const body = await readBody(c);
  const input0 = body.input ?? {};
  const actor = typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'staff');
  let input = { ...input0 };
  let customerId = input.customerId ?? null;
  const phone = input.customerPhone ? normalizePhone(input.customerPhone) : null;
  if (!customerId && phone) {
    const { data: existing } = await admin.from('customers').select('*').eq('phone', phone).maybeSingle();
    if (existing) customerId = existing.id;
    else {
      const id = uid('cust');
      await admin.from('customers').insert({ id, phone, first_name: String(input.customerName ?? 'Walk-in').trim() || 'Walk-in', last_name: '', email: '', points: 0, referral_code: `WALK${Math.floor(100 + Math.random() * 900)}` });
      customerId = id;
    }
  }
  input = { ...input, customerId };
  if (input.fulfilment === 'delivery' && !input.address && !input.addressId) input = { ...input, fulfilment: 'pickup' };
  const order = await placeOrder(input, body.idempotencyKey ?? null, 'walk_in', actor);
  await audit(actor, 'order:walk_in_created', 'order', order.id, order.orderNumber);
  return ok(c, order);
});
// ---------- Chat ----------
app.post('/chat/threads', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('chat_threads').select('*').eq('customer_id', body.customerId);
  return ok(c, (data ?? []).map(mapThread));
});
app.post('/chat/messages', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('chat_messages').select('*').eq('thread_id', body.threadId).order('created_at', { ascending: true });
  return ok(c, (data ?? []).map((r) => ({ id: r.id, threadId: r.thread_id, sender: r.sender, senderName: r.sender_name, body: r.body, createdAt: r.created_at })));
});
app.post('/chat/send', async (c) => {
  const body = await readBody(c);
  const { data: thread } = await admin.from('chat_threads').select('*').eq('id', body.threadId).maybeSingle();
  if (!thread) throw new ApiError(404, 'Conversation not found.');
  const id = uid('cm');
  const { data, error } = await admin.from('chat_messages').insert({ id, thread_id: body.threadId, sender: body.sender, sender_name: body.senderName ?? '', body: body.body }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  const patch = { updated_at: nowIso() };
  if (body.sender === 'customer') {
    patch.unread_for_staff = (thread.unread_for_staff ?? 0) + 1;
    await notify({ customerId: null, audience: 'staff', title: 'New chat message', body: `${body.senderName ?? 'Customer'}: ${String(body.body).slice(0, 80)}`, link: '/chat' });
  } else {
    patch.unread_for_customer = (thread.unread_for_customer ?? 0) + 1;
    await notify({ customerId: thread.customer_id, audience: 'customer', title: 'Message from Twin Cakery', body: String(body.body).slice(0, 120), link: '/chat' });
  }
  await admin.from('chat_threads').update(patch).eq('id', body.threadId);
  return ok(c, { id: data.id, threadId: data.thread_id, sender: data.sender, senderName: data.sender_name, body: data.body, createdAt: data.created_at });
});
app.post('/chat/start', async (c) => {
  const body = await readBody(c);
  const { data: existingList } = await admin.from('chat_threads').select('*').eq('customer_id', body.customerId);
  const existing = (existingList ?? []).find((t) => (body.orderId ? t.order_id === body.orderId : true));
  if (existing) return ok(c, mapThread(existing));
  const id = uid('th');
  const { data, error } = await admin.from('chat_threads').insert({ id, customer_id: body.customerId, customer_name: body.name ?? '', order_id: body.orderId ?? null }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  return ok(c, mapThread(data));
});

// ---------- Notifications ----------
app.post('/notifications/list', async (c) => {
  const body = await readBody(c);
  const { data } = await admin.from('notifications').select('*').eq('audience', 'customer').order('created_at', { ascending: false });
  const rows = (data ?? []).filter((n) => body.customerId === null || body.customerId === undefined || n.customer_id === body.customerId || n.customer_id === null);
  return ok(c, rows.map((r) => ({ id: r.id, customerId: r.customer_id, audience: r.audience, title: r.title, body: r.body, link: r.link, read: r.read, createdAt: r.created_at })));
});
app.post('/notifications/markRead', async (c) => {
  const body = await readBody(c);
  await admin.from('notifications').update({ read: true }).eq('id', body.id);
  return ok(c, { ok: true });
});

// ---------- Rewards ----------
app.post('/rewards/summary', async (c) => {
  const body = await readBody(c);
  const { data: cust } = await admin.from('customers').select('*').eq('id', body.customerId).maybeSingle();
  const points = cust?.points ?? 0;
  const { current, next } = rewardLevelFor(points);
  const { data: hist } = await admin.from('loyalty_transactions').select('*').eq('customer_id', body.customerId).order('created_at', { ascending: false });
  return ok(c, { points, levelName: current.name, nextLevelName: next?.name ?? null, nextLevelPoints: next?.minPoints ?? null, benefits: [...current.benefits], history: (hist ?? []).map((h) => ({ id: h.id, label: h.reason, points: h.delta, createdAt: h.created_at })) });
});
app.post('/rewards/giftCards', async (c) => {
  const { data } = await admin.from('gift_cards').select('*');
  return ok(c, (data ?? []).map(mapGiftCard));
});
app.post('/rewards/checkGiftCard', async (c) => {
  const body = await readBody(c);
  const { data: cards } = await admin.from('gift_cards').select('*');
  const code = String(body.code ?? '').trim().toUpperCase();
  const card = (cards ?? []).find((g) => String(g.code).toUpperCase() === code && g.active);
  return ok(c, card ? mapGiftCard(card) : null);
});
app.post('/rewards/buyGiftCard', async (c) => {
  const body = await readBody(c);
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount < 10000) throw new ApiError(400, 'Gift cards start at UGX 10,000.');
  const id = uid('gc');
  const code = `TC-GIFT-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`;
  const { data: card, error } = await admin.from('gift_cards').insert({ id, code, initial_balance: amount, balance: amount, active: false }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  const intentId = uid('pi');
  const { data: intent } = await admin.from('payment_intents').insert({ id: intentId, order_id: `giftcard:${id}`, method: 'mtn_momo', amount, kind: 'full', status: 'pending', provider: 'fake', provider_reference: `FAKE-GIFT-${code}` }).select('*').single();
  if (body.customerId) await notify({ customerId: body.customerId, audience: 'customer', title: 'Gift card ready', body: `Your ${code} gift card for UGX ${amount.toLocaleString('en-US')} is ready to share.` });
  return ok(c, { giftCard: mapGiftCard(card), payment: mapIntent(intent) });
});
// ---------- Admin ----------
app.post('/admin/customers', async (c) => {
  const { data } = await admin.from('customers').select('*');
  const rows = [...(data ?? [])].sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
  return ok(c, rows.map(mapCustomer));
});
app.post('/admin/adjustPoints', async (c) => {
  const body = await readBody(c);
  const delta = Number(body.delta);
  if (!Number.isInteger(delta) || delta === 0) throw new ApiError(400, 'Enter a non-zero whole number of points.');
  if (!String(body.reason ?? '').trim()) throw new ApiError(400, 'Add a reason for the adjustment.');
  const { data: cust } = await admin.from('customers').select('*').eq('id', body.customerId).maybeSingle();
  if (!cust) throw new ApiError(404, 'Customer not found.');
  const newPts = cust.points + delta;
  if (newPts < 0) throw new ApiError(400, 'The adjustment would take the balance below zero.');
  await admin.from('customers').update({ points: newPts, updated_at: nowIso() }).eq('id', body.customerId);
  await admin.from('loyalty_transactions').insert({ id: uid('lt'), customer_id: body.customerId, delta, reason: String(body.reason).trim() });
  await audit(typeof body.actor === 'string' ? body.actor : (body.actor?.id ?? 'admin'), 'rewards:adjusted', 'customer', body.customerId, `${delta > 0 ? '+' : ''}${delta} pts · ${String(body.reason).trim()}`);
  const { data: d2 } = await admin.from('customers').select('*').eq('id', body.customerId).single();
  return ok(c, mapCustomer(d2));
});
app.post('/admin/giftCards', async (c) => {
  const { data } = await admin.from('gift_cards').select('*');
  return ok(c, (data ?? []).map(mapGiftCard));
});
app.post('/admin/saveGiftCard', async (c) => {
  const body = await readBody(c);
  const card = body.card ?? body;
  const { data: existing } = await admin.from('gift_cards').select('*').eq('id', card.id).maybeSingle();
  if (!existing) throw new ApiError(404, 'Gift card not found.');
  const { data } = await admin.from('gift_cards').update({ active: Boolean(card.active) }).eq('id', card.id).select('*').single();
  await audit('admin', card.active ? 'gift_card:enabled' : 'gift_card:disabled', 'gift_card', card.id, data.code);
  return ok(c, mapGiftCard(data));
});
app.post('/admin/products', async (c) => {
  const { data } = await admin.from('products').select('*, option_groups(*, option_choices(*))').order('created_at', { ascending: true });
  return ok(c, (data ?? []).map(mapProduct));
});
app.post('/admin/saveProduct', async (c) => {
  const body = await readBody(c);
  const p = body.product ?? body;
  const row = { id: p.id, sku: p.sku, name: p.name, description: p.description ?? '', category_id: p.categoryId ?? null, subcategory: p.subcategory ?? '', base_price: p.basePrice ?? 0, currency: p.currency ?? 'UGX', image: p.image ?? null, fulfilment: p.fulfilment ?? 'made_to_order', lead_time_hours: p.leadTimeHours ?? 0, stock: p.stock ?? null, tags: p.tags ?? [], active: p.active ?? true, catalogue_visible: p.catalogueVisible ?? true, updated_at: nowIso() };
  if (Array.isArray(p.images)) row.images = p.images.filter((url) => typeof url === 'string' && url.trim()).map((url) => url.trim()).slice(0, 12);
  const { error } = await admin.from('products').upsert(row);
  if (error) throw new ApiError(500, error.message);
  await admin.from('option_groups').delete().eq('product_id', p.id);
  for (const g of p.optionGroups ?? []) {
    const { error: gErr } = await admin.from('option_groups').insert({ id: g.id, product_id: p.id, name: g.name, mandatory: Boolean(g.mandatory), kind: g.kind ?? 'single' });
    if (gErr) throw new ApiError(500, gErr.message);
    for (const ch of g.choices ?? []) {
      const { error: cErr } = await admin.from('option_choices').insert({ id: ch.id, group_id: g.id, label: ch.label, price_delta: ch.priceDelta ?? 0, price: ch.price ?? null });
      if (cErr) throw new ApiError(500, cErr.message);
    }
  }
  const { data } = await admin.from('products').select('*, option_groups(*, option_choices(*))').eq('id', p.id).single();
  return ok(c, mapProduct(data));
});
app.post('/admin/categories', async (c) => {
  const { data } = await admin.from('categories').select('*').order('display_order');
  return ok(c, (data ?? []).map(mapCategory));
});
app.post('/admin/saveCategory', async (c) => {
  const body = await readBody(c);
  const cat = body.category ?? body;
  const { error } = await admin.from('categories').upsert({ id: cat.id, name: cat.name, description: cat.description ?? '', image: cat.image ?? null, display_order: cat.displayOrder ?? 0, subcategories: cat.subcategories ?? [] });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('categories').select('*').eq('id', cat.id).single();
  return ok(c, mapCategory(data));
});
app.post('/admin/banners', async (c) => {
  const { data } = await admin.from('banners').select('*');
  return ok(c, (data ?? []).map(mapBanner));
});
app.post('/admin/saveBanner', async (c) => {
  const body = await readBody(c);
  const b = body.banner ?? body;
  const { error } = await admin.from('banners').upsert({ id: b.id, title: b.title ?? '', subtitle: b.subtitle ?? '', image: b.image ?? null, link: b.link ?? null, active: b.active ?? true });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('banners').select('*').eq('id', b.id).single();
  return ok(c, mapBanner(data));
});
app.post('/admin/promos', async (c) => {
  const { data } = await admin.from('promo_codes').select('*');
  return ok(c, (data ?? []).map((r) => ({ code: r.code, kind: r.kind, value: money(r.value), minSubtotal: money(r.min_subtotal), active: r.active })));
});
app.post('/admin/savePromo', async (c) => {
  const body = await readBody(c);
  const p = body.promo ?? body;
  const { error } = await admin.from('promo_codes').upsert({ code: p.code, kind: p.kind, value: p.value ?? 0, min_subtotal: p.minSubtotal ?? 0, active: p.active ?? true });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('promo_codes').select('*').eq('code', p.code).single();
  return ok(c, { code: data.code, kind: data.kind, value: money(data.value), minSubtotal: money(data.min_subtotal), active: data.active });
});
app.post('/admin/zones', async (c) => {
  const { data } = await admin.from('delivery_zones').select('*');
  return ok(c, (data ?? []).map(mapZone));
});
app.post('/admin/saveZone', async (c) => {
  const body = await readBody(c);
  const z = body.zone ?? body;
  const { error } = await admin.from('delivery_zones').upsert({ id: z.id, name: z.name, fee: z.fee ?? 0, active: z.active ?? true });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('delivery_zones').select('*').eq('id', z.id).single();
  return ok(c, mapZone(data));
});
app.post('/admin/courses', async (c) => {
  const { data } = await admin.from('courses').select('*');
  return ok(c, (data ?? []).map((r) => ({ id: r.id, title: r.title, summary: r.summary, description: r.description, image: r.image, published: r.published })));
});
app.post('/admin/saveCourse', async (c) => {
  const body = await readBody(c);
  const co = body.course ?? body;
  const { error } = await admin.from('courses').upsert({ id: co.id, title: co.title, summary: co.summary ?? '', description: co.description ?? '', image: co.image ?? null, published: co.published ?? false });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('courses').select('*').eq('id', co.id).single();
  return ok(c, { id: data.id, title: data.title, summary: data.summary, description: data.description, image: data.image, published: data.published });
});
app.post('/admin/sessions', async (c) => {
  const { data: sessions } = await admin.from('course_sessions').select('*');
  const { data: courses } = await admin.from('courses').select('id, title');
  const cmap = new Map((courses ?? []).map((co) => [co.id, co.title]));
  return ok(c, (sessions ?? []).map((s) => mapSession(s, cmap.get(s.course_id) ?? '')));
});
app.post('/admin/saveSession', async (c) => {
  const body = await readBody(c);
  const s = body.session ?? body;
  const { error } = await admin.from('course_sessions').upsert({ id: s.id, course_id: s.courseId, starts_at: s.startsAt, fee: s.fee ?? 0, seats_total: s.seatsTotal ?? 0, seats_held: s.seatsHeld ?? 0, seats_taken: s.seatsTaken ?? 0 });
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('course_sessions').select('*').eq('id', s.id).single();
  const { data: course } = await admin.from('courses').select('title').eq('id', data.course_id).maybeSingle();
  return ok(c, mapSession(data, course?.title ?? s.courseTitle ?? ''));
});
app.post('/admin/enrolments', async (c) => {
  const { data } = await admin.from('enrolments').select('*').order('created_at', { ascending: false });
  return ok(c, (data ?? []).map(mapEnrolment));
});
app.post('/admin/siteContent', async (c) => {
  const { data } = await admin.from('site_content').select('*');
  const map = {};
  for (const r of data ?? []) map[r.key] = r.value;
  return ok(c, buildSiteContent(map));
});
app.post('/admin/saveSiteContent', async (c) => {
  const body = await readBody(c);
  const content = body.content ?? body;
  const rows = [ { key: 'hero', value: content.hero ?? {} }, { key: 'about', value: { body: content.about ?? '' } }, { key: 'contact', value: content.contact ?? {} }, { key: 'events', value: content.events ?? [] }, { key: 'offers', value: content.offers ?? [] } ];
  const { error } = await admin.from('site_content').upsert(rows);
  if (error) throw new ApiError(500, error.message);
  const { data } = await admin.from('site_content').select('*');
  const map = {};
  for (const r of data ?? []) map[r.key] = r.value;
  return ok(c, buildSiteContent(map));
});
function buildSiteContent(map) {
  return { hero: map.hero ?? { title: '', subtitle: '', image: null }, about: (map.about?.body) ?? map.about ?? '', contact: map.contact ?? { phone: '', email: '', address: '' }, events: (Array.isArray(map.events) ? map.events : []).map((e) => ({ id: e.id, title: e.title, date: e.date, description: e.description, published: e.published })), offers: (Array.isArray(map.offers) ? map.offers : []).map((o) => ({ id: o.id, title: o.title, description: o.description, published: o.published })) };
}

// ---------- Public ----------
app.post('/public/courses', async (c) => {
  const { data: courses } = await admin.from('courses').select('*').eq('published', true).order('id');
  const { data: sessions } = await admin.from('course_sessions').select('*').order('starts_at');
  const now = Date.now();
  const result = (courses ?? []).map((co) => ({ course: { id: co.id, title: co.title, summary: co.summary, description: co.description, image: co.image, published: co.published }, sessions: (sessions ?? []).filter((s) => s.course_id === co.id && new Date(s.starts_at).getTime() > now).map((s) => mapSession(s, co.title)) }));
  return ok(c, result);
});
app.post('/public/siteContent', async (c) => {
  const { data } = await admin.from('site_content').select('*');
  const map = {};
  for (const r of data ?? []) map[r.key] = r.value;
  return ok(c, buildSiteContent(map));
});
app.post('/public/submitEnquiry', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? body;
  if (!String(input.name ?? '').trim() || !String(input.message ?? '').trim()) throw new ApiError(400, 'Please add your name and message.');
  const id = uid('enq');
  await notify({ customerId: null, audience: 'staff', title: 'New website enquiry', body: `${input.name}: ${String(input.message).slice(0, 90)}` });
  await audit('website', 'enquiry:created', 'enquiry', id, `${input.name} (${input.phone || input.email || 'no contact'})`);
  return ok(c, { id });
});
app.post('/public/submitCustomRequest', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? body;
  const name = String(input.name ?? '').trim();
  const phone = String(input.phone ?? '').trim();
  const occasion = String(input.occasion ?? '').trim();
  if (!name || !phone) throw new ApiError(400, 'Add your name and phone number so we can send your quote.');
  if (!occasion) throw new ApiError(400, 'Tell us what you are celebrating.');
  const needed = input.neededFor ? new Date(input.neededFor) : null;
  if (!needed || Number.isNaN(needed.getTime())) throw new ApiError(400, 'Choose the date you need the cake.');
  const id = uid('ccr');
  const servings = Math.max(1, Math.round(Number(input.servings) || 1));
  const tiers = Math.max(1, Math.round(Number(input.tiers) || 1));
  const { data, error } = await admin.from('custom_cake_requests').insert({ id, customer_id: null, customer_name: name, customer_phone: phone, customer_email: String(input.email ?? '').trim() || null, source: 'website', occasion, servings, tiers, flavour: String(input.flavour ?? '').trim() || 'Vanilla', filling: String(input.filling ?? '').trim() || 'Buttercream', message: String(input.message ?? '').trim(), reference_photo_names: [], needed_for: needed.toISOString(), budget: Number.isFinite(input.budget) ? Math.max(0, input.budget) : 0, notes: String(input.notes ?? '').trim(), status: 'submitted' }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  await notify({ customerId: null, audience: 'staff', title: 'New website cake request', body: `${name}: ${occasion} · ${servings} servings`, link: '/requests' });
  await audit('website', 'custom_request:created', 'custom_cake_request', id, `${name} (${phone}) · ${occasion}`);
  return ok(c, mapCustomRequest(data));
});
app.post('/public/createEnrolment', async (c) => {
  const body = await readBody(c);
  const input = body.input ?? body;
  const { data: sess } = await admin.from('course_sessions').select('*').eq('id', input.sessionId).maybeSingle();
  if (!sess) throw new ApiError(404, 'That course session is not available.');
  const available = sess.seats_total - sess.seats_taken - sess.seats_held;
  if (available <= 0) throw new ApiError(400, 'That session is fully booked.');
  const id = uid('enr');
  await admin.from('course_sessions').update({ seats_held: sess.seats_held + 1 }).eq('id', input.sessionId);
  const { data: enr, error } = await admin.from('enrolments').insert({ id, session_id: input.sessionId, name: String(input.name ?? '').trim(), phone: String(input.phone ?? '').trim(), email: String(input.email ?? '').trim(), status: 'pending_payment' }).select('*').single();
  if (error) throw new ApiError(500, error.message);
  const intentId = uid('pi');
  const { data: intent } = await admin.from('payment_intents').insert({ id: intentId, order_id: null, enrolment_id: id, method: 'mtn_momo', amount: sess.fee, kind: 'seat', status: 'pending', provider: 'fake', provider_reference: `FAKE-SEAT-${id}` }).select('*').single();
  return ok(c, { enrolment: mapEnrolment(enr), payment: mapIntent(intent) });
});
app.post('/public/pollEnrolmentPayment', async (c) => {
  const body = await readBody(c);
  const intentId = body.intentId;
  const { data: intent } = await admin.from('payment_intents').select('*').eq('id', intentId).maybeSingle();
  if (!intent) throw new ApiError(404, 'Payment not found.');
  const age = Date.now() - new Date(intent.created_at).getTime();
  if (intent.status === 'pending' && age > 2000) {
    await admin.from('payment_intents').update({ status: 'paid', settled_at: nowIso() }).eq('id', intentId);
    if (intent.enrolment_id) {
      const { data: e } = await admin.from('enrolments').select('*').eq('id', intent.enrolment_id).maybeSingle();
      if (e && e.status === 'pending_payment') {
        await admin.from('enrolments').update({ status: 'confirmed' }).eq('id', e.id);
        const { data: sess } = await admin.from('course_sessions').select('*').eq('id', e.session_id).maybeSingle();
        if (sess) {
          await admin.from('course_sessions').update({ seats_held: Math.max(0, sess.seats_held - 1), seats_taken: sess.seats_taken + 1 }).eq('id', sess.id);
          const { data: course } = await admin.from('courses').select('title').eq('id', sess.course_id).maybeSingle();
          await notify({ customerId: null, audience: 'staff', title: 'Course enrolment', body: `${e.name} booked a seat${course ? ` · ${course.title}` : ''}.` });
          await audit('website', 'enrolment:confirmed', 'enrolment', e.id, `${e.name} · ${course?.title ?? ''}`);
        }
      }
    }
  }
  const { data: updated } = await admin.from('payment_intents').select('*').eq('id', intentId).single();
  return ok(c, mapIntent(updated));
});

const UPLOAD_BUCKET = 'twin-cakery-images';
const UPLOAD_TYPES = { 'image/gif': 'gif', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const UPLOAD_PATH = /^(brand|banners|promos|products|categories|website|courses)\/[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
const REFERENCE_UPLOAD_TYPES = {
  'image/jpeg': ['photo', 'jpg'], 'image/png': ['photo', 'png'], 'image/webp': ['photo', 'webp'],
  'audio/mp4': ['audio', 'm4a'], 'audio/m4a': ['audio', 'm4a'], 'audio/x-m4a': ['audio', 'm4a'], 'audio/mpeg': ['audio', 'mp3'], 'audio/aac': ['audio', 'aac'], 'audio/wav': ['audio', 'wav'], 'audio/x-wav': ['audio', 'wav'], 'audio/webm': ['audio', 'webm'], 'audio/ogg': ['audio', 'ogg'],
  'video/mp4': ['video', 'mp4'], 'video/quicktime': ['video', 'mov'], 'video/webm': ['video', 'webm'], 'video/3gpp': ['video', '3gp'],
};
const REFERENCE_MAX_BYTES = { photo: 5 * 1024 * 1024, audio: 10 * 1024 * 1024, video: 20 * 1024 * 1024 };
app.post('/orders/uploadReference', async (c) => {
  const body = await readBody(c);
  const kind = String(body.kind ?? '');
  if (!['photo', 'audio', 'video'].includes(kind)) throw new ApiError(400, 'Choose a photo, audio or video file.');
  const match = /^data:([a-z0-9.+/-]+);base64,([\s\S]+)$/i.exec(String(body.dataUrl ?? ''));
  if (!match) throw new ApiError(400, 'Send the file as a base64 data URL.');
  const contentType = match[1].toLowerCase();
  const typeInfo = REFERENCE_UPLOAD_TYPES[contentType];
  if (!typeInfo || typeInfo[0] !== kind) {
    throw new ApiError(400, kind === 'photo' ? 'Use a JPEG, PNG or WebP photo.' : kind === 'audio' ? 'Use an M4A, MP3, AAC, WAV, OGG or WebM audio file.' : 'Use an MP4, MOV, WebM or 3GP video.');
  }
  const bytes = Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0));
  if (bytes.length === 0) throw new ApiError(400, 'The file is empty.');
  if (bytes.length > REFERENCE_MAX_BYTES[kind]) {
    throw new ApiError(413, kind === 'photo' ? 'Keep each photo under 5 MB.' : kind === 'audio' ? 'Keep the audio under 10 MB.' : 'Keep the video under 20 MB.');
  }
  const path = `references/${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${typeInfo[1]}`;
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${UPLOAD_BUCKET}/${path}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${SERVICE_KEY}`,
      apikey: SERVICE_KEY,
      'content-type': contentType,
      'cache-control': 'max-age=60',
      'x-upsert': 'true',
    },
    body: bytes,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(500, text || `Upload failed (${res.status})`);
  }
  return ok(c, { path, url: `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/public/${UPLOAD_BUCKET}/${path}` });
});

app.post('/admin/uploadImage', async (c) => {
  const body = await readBody(c);
  const path = String(body.path ?? '').trim();
  const dataUrl = String(body.dataUrl ?? '');
  if (!UPLOAD_PATH.test(path) || path.includes('..')) throw new ApiError(400, 'Choose a valid image path.');
  const match = /^data:(image\/[a-z+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new ApiError(400, 'Send the image as a base64 data URL.');
  const contentType = match[1];
  if (!UPLOAD_TYPES[contentType]) throw new ApiError(400, 'Use a GIF, PNG, JPEG or WebP image.');
  const bytes = Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0));
  if (bytes.length === 0) throw new ApiError(400, 'The image file is empty.');
  if (bytes.length > 4 * 1024 * 1024) throw new ApiError(413, 'Keep the image under 4 MB.');
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${UPLOAD_BUCKET}/${path}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${SERVICE_KEY}`,
      apikey: SERVICE_KEY,
      'content-type': contentType,
      'cache-control': 'max-age=60',
      'x-upsert': 'true',
    },
    body: bytes,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(500, text || `Upload failed (${res.status})`);
  }
  return ok(c, { path });
});

app.get('/health', (c) => c.json({ ok: true, service: 'twin-cakery-api' }));

Deno.serve(app.fetch);
