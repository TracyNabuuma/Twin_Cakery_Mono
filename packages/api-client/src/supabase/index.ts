// @ts-nocheck
import type { TwinApi } from '../types';
import type {
  Address, AppNotification, AuditLogEntry, AuthSession, Banner, CartLineInput, Category, ChatMessage, ChatThread,
  Course, CourseSession, CustomCakeRequest, CustomerProfile, Delivery, DeliveryZone, Enrolment, GiftCard,
  InventoryItem, Order, PaymentIntent, Product, ProductionJob, PromoCode, Staff, RewardsSummary, SiteContent,
  OpsToday, OtpRequestResult, OtpVerifyResult, PlaceOrderInput, QuoteResult, StartPaymentInput, CatalogueQuery,
  WebsiteCustomRequestInput, EnquiryInput,
} from '@twin-cakery/domain';

export type SupabaseConfig = { url: string; anonKey: string };
export type AuthTokens = { token: string; refreshToken?: string; expiresAt?: number };

// Kept in memory; each app restores it from storage at boot and passes it to setAuthTokens().
let authTokens: AuthTokens | null = null;
let refreshHandler: ((tokens: AuthTokens) => void) | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setAuthTokens(tokens: AuthTokens | null): void {
  authTokens = tokens;
}
export function getAuthTokens(): AuthTokens | null {
  return authTokens;
}
/** The app registers this so a refreshed token is saved back to its session store. */
export function setAuthRefreshHandler(handler: ((tokens: AuthTokens) => void) | null): void {
  refreshHandler = handler;
}

export function createSupabaseApi(config: SupabaseConfig): TwinApi {
  const root = config.url.replace(/\/$/, '');
  const base = `${root}/functions/v1/api`;

  const refreshSession = async (): Promise<string | null> => {
    if (!authTokens?.refreshToken) return null;
    if (!refreshInFlight) {
      refreshInFlight = (async () => {
        try {
          const res = await fetch(`${root}/auth/v1/token?grant_type=refresh_token`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', apikey: config.anonKey, authorization: `Bearer ${config.anonKey}` },
            body: JSON.stringify({ refresh_token: authTokens!.refreshToken }),
          });
          if (!res.ok) return null;
          const data = await res.json().catch(() => null);
          if (!data?.access_token) return null;
          const next: AuthTokens = {
            token: data.access_token as string,
            refreshToken: (data.refresh_token as string) ?? authTokens!.refreshToken,
            expiresAt: data.expires_at as number | undefined,
          };
          authTokens = next;
          refreshHandler?.(next);
          return next.token;
        } catch {
          return null;
        } finally {
          refreshInFlight = null;
        }
      })();
    }
    return refreshInFlight;
  };

  const call = async (path: string, init?: RequestInit) => {
    const send = () => {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
        apikey: config.anonKey,
        ...((init?.headers as Record<string, string> | undefined) ?? {}),
        authorization: `Bearer ${authTokens?.token ?? config.anonKey}`,
      };
      return fetch(`${base}${path}`, { ...init, headers });
    };
    if (authTokens?.expiresAt && Date.now() / 1000 > authTokens.expiresAt - 30) await refreshSession();
    let response = await send();
    if (response.status === 401 && authTokens?.refreshToken) {
      const fresh = await refreshSession();
      if (fresh) response = await send();
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      let message = text;
      try {
        const parsed = JSON.parse(text);
        message = parsed?.error ?? parsed?.message ?? text;
      } catch {
        // plain text error body
      }
      throw new Error(message || `Request failed (${response.status})`);
    }
    return response.json();
  };
  const post = (path: string, body?: unknown) => call(path, { method: 'POST', body: JSON.stringify(body ?? {}) });
  const get = (path: string) => call(path, { method: 'GET' });

  return {
    catalogue: {
      list: async (q?: CatalogueQuery) => post('/catalogue/list', { q }),
      get: async (id: string) => post('/catalogue/get', { id }),
      categories: async () => post('/catalogue/categories', {}),
      banners: async () => post('/catalogue/banners', {}),
    },
    auth: {
      requestOtp: async (phone, channel) => post('/auth/requestOtp', { phone, channel }),
      verifyOtp: async (challengeId, code) => post('/auth/verifyOtp', { challengeId, code }),
      social: async (provider) => post('/auth/social', { provider }),
      completePhone: async (sessionToken, phone, channel) => post('/auth/completePhone', { sessionToken, phone, channel }),
      verifyPhone: async (challengeId, code, profile) => post('/auth/verifyPhone', { challengeId, code, profile }),
      createProfile: async (signupToken, profile) => post('/auth/createProfile', { signupToken, profile }),
      signInAsGuest: async () => post('/auth/signInAsGuest', {}),
      me: async (token) => post('/auth/me', { token }),
      updateProfile: async (token, patch) => post('/auth/updateProfile', { token, patch }),
      staffLogin: async (phoneOrCode) => post('/auth/staffLogin', { phoneOrCode }),
      staffMe: async (token) => post('/auth/staffMe', { token }),
    },
    addresses: {
      list: async (customerId) => post('/addresses/list', { customerId }),
      save: async (customerId, address) => post('/addresses/save', { customerId, address }),
      remove: async (customerId, id) => post('/addresses/remove', { customerId, id }),
      zones: async () => post('/catalogue/zones', {}),
    },
    orders: {
      quote: async (input) => post('/orders/quote', { input }),
      place: async (input, idempotencyKey) => post('/orders/place', { input, idempotencyKey }),
      get: async (id) => post('/orders/get', { id }),
      list: async (customerId) => post('/orders/list', { customerId }),
      repeat: async (orderId, customerId) => post('/orders/repeat', { orderId, customerId }),
      cancel: async (orderId, customerId) => post('/orders/cancel', { orderId, customerId }),
      arrive: async (orderId) => post('/orders/arrive', { orderId }),
      customRequests: async (customerId) => post('/orders/customRequests', { customerId }),
      submitCustomRequest: async (customerId, input) => post('/orders/submitCustomRequest', { customerId, input }),
      uploadCustomReference: async (kind, dataUrl) => post('/orders/uploadReference', { kind, dataUrl }),
    },
    payments: {
      start: async (orderId, input, idempotencyKey) => post('/payments/start', { orderId, input, idempotencyKey }),
      poll: async (intentId) => post('/payments/poll', { intentId }),
      listForOrder: async (orderId) => post('/payments/listForOrder', { orderId }),
    },
    rewards: {
      summary: async (customerId) => post('/rewards/summary', { customerId }),
      giftCards: async (customerId) => post('/rewards/giftCards', { customerId }),
      checkGiftCard: async (code) => post('/rewards/checkGiftCard', { code }),
      buyGiftCard: async (customerId, amount, recipientPhone) => post('/rewards/buyGiftCard', { customerId, amount, recipientPhone }),
    },
    chat: {
      threads: async (customerId) => post('/chat/threads', { customerId }),
      messages: async (threadId) => post('/chat/messages', { threadId }),
      send: async (threadId, sender, senderName, body) => post('/chat/send', { threadId, sender, senderName, body }),
      start: async (customerId, name, orderId) => post('/chat/start', { customerId, name, orderId }),
    },
    notifications: {
      list: async (customerId) => post('/notifications/list', { customerId }),
      markRead: async (id) => post('/notifications/markRead', { id }),
    },
    ops: {
      today: async (staff) => post('/ops/today', { staff }),
      orders: async (staff) => post('/ops/orders', { staff }),
      confirm: async (orderId, actor) => post('/ops/confirm', { orderId, actor }),
      advance: async (orderId, staff) => post('/ops/advance', { orderId }),
      cancelOrder: async (orderId, actor, reason) => post('/ops/cancelOrder', { orderId, actor, reason }),
      overrideFee: async (orderId, fee, actor) => post('/ops/overrideFee', { orderId, fee, actor }),
      createWalkIn: async (input, actor) => post('/ops/createWalkIn', { input, actor }),
      customRequests: async (staff) => post('/ops/customRequests', { staff }),
      quoteRequest: async (requestId, amount, actor) => post('/ops/quoteRequest', { requestId, amount, actor }),
      jobs: async (staff) => post('/ops/jobs', { staff }),
      startJob: async (jobId) => post('/ops/startJob', { jobId }),
      decorateJob: async (jobId) => post('/ops/decorateJob', { jobId }),
      logMaterials: async (jobId, items) => post('/ops/logMaterials', { jobId, items }),
      logWastage: async (jobId, items) => post('/ops/logWastage', { jobId, items }),
      readyJob: async (jobId) => post('/ops/readyJob', { jobId }),
      inventory: async (staff) => post('/ops/inventory', { staff }),
      adjustStock: async (itemId, delta, reason, actor) => post('/ops/adjustStock', { itemId, delta, reason, actor }),
      deliveries: async (staff) => post('/ops/deliveries', { staff }),
      assignRider: async (deliveryId, riderId, actor) => post('/ops/assignRider', { deliveryId, riderId, actor }),
      dispatchDelivery: async (deliveryId, actor) => post('/ops/dispatchDelivery', { deliveryId, actor }),
      completeDelivery: async (deliveryId, actor) => post('/ops/completeDelivery', { deliveryId, actor }),
      failDelivery: async (deliveryId, actor, reason) => post('/ops/failDelivery', { deliveryId, actor, reason }),
      staffChatThreads: async (staff) => post('/ops/staffChatThreads', { staff }),
      assignChatThread: async (threadId, staffId, actor) => post('/ops/assignChatThread', { threadId, staffId, actor }),
      staff: async () => post('/ops/staff', {}),
      auditLog: async (staff) => post('/ops/auditLog', { staff }),
    },
    admin: {
      customers: async () => post('/admin/customers', {}),
      adjustPoints: async (customerId, delta, reason, actor) => post('/admin/adjustPoints', { customerId, delta, reason, actor }),
      giftCards: async () => post('/admin/giftCards', {}),
      saveGiftCard: async (card) => post('/admin/saveGiftCard', { card }),
      products: async () => post('/admin/products', {}),
      saveProduct: async (product) => post('/admin/saveProduct', { product }),
      categories: async () => post('/admin/categories', {}),
      saveCategory: async (category) => post('/admin/saveCategory', { category }),
      banners: async () => post('/admin/banners', {}),
      saveBanner: async (banner) => post('/admin/saveBanner', { banner }),
      promos: async () => post('/admin/promos', {}),
      savePromo: async (promo) => post('/admin/savePromo', { promo }),
      zones: async () => post('/admin/zones', {}),
      saveZone: async (zone) => post('/admin/saveZone', { zone }),
      courses: async () => post('/admin/courses', {}),
      saveCourse: async (course) => post('/admin/saveCourse', { course }),
      sessions: async () => post('/admin/sessions', {}),
      saveSession: async (session) => post('/admin/saveSession', { session }),
      enrolments: async () => post('/admin/enrolments', {}),
      siteContent: async () => post('/admin/siteContent', {}),
      saveSiteContent: async (content) => post('/admin/saveSiteContent', { content }),
      uploadImage: async (path, dataUrl) => {
        await post('/admin/uploadImage', { path, dataUrl });
        return { path, url: `${config.url.replace(/\/$/, '')}/storage/v1/object/public/twin-cakery-images/${path}` };
      },
    },
    public: {
      courses: async () => post('/public/courses', {}),
      siteContent: async () => post('/public/siteContent', {}),
      submitEnquiry: async (input) => post('/public/submitEnquiry', { input }),
      submitCustomRequest: async (input) => post('/public/submitCustomRequest', { input }),
      createEnrolment: async (input) => post('/public/createEnrolment', { input }),
      pollEnrolmentPayment: async (intentId) => post('/public/pollEnrolmentPayment', { intentId }),
    },
  } as unknown as TwinApi;
}
