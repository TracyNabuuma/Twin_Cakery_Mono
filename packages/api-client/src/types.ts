import type {
  Address,
  AppNotification,
  AppRole,
  AuditLogEntry,
  AuthSession,
  Banner,
  CartLineInput,
  Category,
  ChatMessage,
  ChatThread,
  Course,
  CourseSession,
  CustomCakeRequest,
  CustomerProfile,
  Delivery,
  DeliveryZone,
  Enrolment,
  Fulfilment,
  GiftCard,
  InventoryItem,
  Order,
  OrderStatus,
  PayMethod,
  PaymentIntent,
  Product,
  ProductionJob,
  PromoCode,
  Staff,
} from '@twin-cakery/domain';

export type CatalogueQuery = {
  categoryId?: string;
  subcategory?: string;
  search?: string;
  /** 'stock' ready-now items only, 'made_to_order' cakes only. */
  fulfilment?: 'stock' | 'made_to_order';
};

export type OtpChannel = 'sms' | 'whatsapp';
export type SocialProvider = 'google' | 'x';

export type OtpRequestResult = {
  challengeId: string;
  phone: string;
  channel: OtpChannel;
  /** Seconds until resend is allowed. */
  resendAfter: number;
  /** Stub-only: the code that would have been sent. Never returned by the real backend. */
  devCode?: string;
};

export type OtpVerifyResult = {
  session: AuthSession | null;
  isNewUser: boolean;
  needsPhone: boolean;
  /** Present when the phone is verified but the customer has not finished sign-up yet. */
  signupToken?: string;
};

export type PlaceOrderInput = {
  customerId: string | null;
  fulfilment: Fulfilment;
  lines: CartLineInput[];
  promoCode?: string;
  giftCardCode?: string;
  redeemPoints?: number;
  scheduledFor: string | null;
  addressId?: string | null;
  address?: Omit<Address, 'id'> | null;
  carDetails?: { makeModel: string; colour: string; plate: string } | null;
  note?: string;
  itemNotes?: Record<string, string>;
  /** Display only. The server re-prices every line from the catalogue. */
  clientTotal?: number;
};

export type QuoteResult = {
  subtotal: number;
  discount: number;
  deliveryFee: number;
  giftCardApplied: number;
  pointsDiscount: number;
  total: number;
  promoValid: boolean;
  promoMessage?: string;
  allowsDeposit: boolean;
  allowsCashOnDelivery: boolean;
  depositDue: number;
  maxLeadTimeHours: number;
  lines: {
    key: string;
    productId: string;
    productName: string;
    optionLabels: string[];
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    image: string | null;
    fulfilment: 'stock' | 'made_to_order';
    note?: string;
  }[];
};

export type StartPaymentInput = {
  method: PayMethod;
  kind?: 'full' | 'deposit' | 'balance';
  /** For gift card purchases (amount chosen by customer). */
  giftCardAmount?: number;
  giftCardRecipientPhone?: string;
};

export type RewardsSummary = {
  points: number;
  levelName: string;
  nextLevelName: string | null;
  nextLevelPoints: number | null;
  benefits: string[];
  history: { id: string; label: string; points: number; createdAt: string }[];
};

export type OpsToday = {
  dueToday: Order[];
  lateOrders: Order[];
  lowStock: InventoryItem[];
  newOrderCount: number;
  newCustomRequests: number;
  unreadChats: number;
  arrivedCarOrders: Order[];
};

export type SiteContent = {
  hero: { title: string; subtitle: string; image: string | null };
  about: string;
  contact: { phone: string; email: string; address: string };
  events: { id: string; title: string; date: string; description: string; published: boolean }[];
  offers: { id: string; title: string; description: string; published: boolean }[];
};

export type EnquiryInput = {
  name: string;
  phone: string;
  email?: string;
  message: string;
  source: 'website' | 'app';
};

export type WebsiteCustomRequestInput = {
  name: string;
  phone: string;
  email?: string;
  occasion: string;
  servings: number;
  tiers: number;
  flavour: string;
  filling: string;
  message: string;
  neededFor: string;
  budget: number;
  notes: string;
};

export type TwinApi = {
  catalogue: {
    list(q?: CatalogueQuery): Promise<Product[]>;
    get(id: string): Promise<Product | null>;
    categories(): Promise<Category[]>;
    banners(): Promise<Banner[]>;
  };
  auth: {
    requestOtp(phone: string, channel: OtpChannel): Promise<OtpRequestResult>;
    verifyOtp(challengeId: string, code: string): Promise<OtpVerifyResult>;
    social(provider: SocialProvider): Promise<{ session: AuthSession | null; needsPhone: boolean; isNewUser: boolean }>;
    completePhone(sessionToken: string, phone: string, channel: OtpChannel): Promise<OtpRequestResult>;
    verifyPhone(challengeId: string, code: string, profile: { firstName: string; lastName: string; email: string; dateOfBirth?: string }): Promise<AuthSession>;
    createProfile(signupToken: string, profile: { firstName: string; lastName: string; email: string; dateOfBirth?: string }): Promise<AuthSession>;
    signInAsGuest(): Promise<AuthSession>;
    me(token: string): Promise<CustomerProfile | null>;
    updateProfile(token: string, patch: Partial<Pick<CustomerProfile, 'firstName' | 'lastName' | 'email' | 'dateOfBirth' | 'phone'>>): Promise<CustomerProfile>;
    staffLogin(phoneOrCode: string): Promise<{ token: string; refreshToken?: string; expiresAt?: number; staff: Staff }>;
    staffMe(token: string): Promise<Staff | null>;
  };
  addresses: {
    list(customerId: string): Promise<Address[]>;
    save(customerId: string, address: Omit<Address, 'id'> & { id?: string }): Promise<Address>;
    remove(customerId: string, id: string): Promise<void>;
    zones(): Promise<DeliveryZone[]>;
  };
  orders: {
    quote(input: PlaceOrderInput): Promise<QuoteResult>;
    place(input: PlaceOrderInput, idempotencyKey: string): Promise<Order>;
    get(id: string): Promise<Order | null>;
    list(customerId: string): Promise<Order[]>;
    repeat(orderId: string, customerId: string): Promise<Order>;
    cancel(orderId: string, customerId: string): Promise<Order>;
    arrive(orderId: string): Promise<Order>;
    customRequests(customerId: string): Promise<CustomCakeRequest[]>;
    submitCustomRequest(customerId: string, input: Omit<CustomCakeRequest, 'id' | 'status' | 'quoteAmount' | 'createdAt'> & { referencePhotoNames: string[] }): Promise<CustomCakeRequest>;
    uploadCustomReference(kind: 'photo' | 'audio' | 'video', dataUrl: string): Promise<{ path: string; url: string }>;
  };
  payments: {
    start(orderId: string, input: StartPaymentInput, idempotencyKey: string): Promise<PaymentIntent>;
    poll(intentId: string): Promise<PaymentIntent>;
    listForOrder(orderId: string): Promise<PaymentIntent[]>;
  };
  rewards: {
    summary(customerId: string): Promise<RewardsSummary>;
    giftCards(customerId: string): Promise<GiftCard[]>;
    checkGiftCard(code: string): Promise<GiftCard | null>;
    buyGiftCard(customerId: string, amount: number, recipientPhone: string): Promise<{ giftCard: GiftCard; payment: PaymentIntent }>;
  };
  chat: {
    threads(customerId: string): Promise<ChatThread[]>;
    messages(threadId: string): Promise<ChatMessage[]>;
    send(threadId: string, sender: 'customer' | 'staff', senderName: string, body: string): Promise<ChatMessage>;
    start(customerId: string, name: string, orderId?: string | null): Promise<ChatThread>;
  };
  notifications: {
    list(customerId: string | null): Promise<AppNotification[]>;
    markRead(id: string): Promise<void>;
  };
  ops: {
    today(staff: Staff): Promise<OpsToday>;
    orders(staff: Staff): Promise<Order[]>;
    confirm(orderId: string, actor: string): Promise<Order>;
    advance(orderId: string, staff: Staff): Promise<Order>;
    cancelOrder(orderId: string, actor: string, reason: string): Promise<Order>;
    overrideFee(orderId: string, fee: number, actor: string): Promise<Order>;
    createWalkIn(input: PlaceOrderInput & { customerName?: string; customerPhone?: string }, actor: string): Promise<Order>;
    customRequests(staff: Staff): Promise<CustomCakeRequest[]>;
    quoteRequest(requestId: string, amount: number, actor: string): Promise<CustomCakeRequest>;
    jobs(staff: Staff): Promise<ProductionJob[]>;
    startJob(jobId: string): Promise<ProductionJob>;
    decorateJob(jobId: string): Promise<ProductionJob>;
    logMaterials(jobId: string, items: { name: string; quantity: number; unit: string }[]): Promise<ProductionJob>;
    logWastage(jobId: string, items: { name: string; quantity: number; unit: string; reason: string }[]): Promise<ProductionJob>;
    readyJob(jobId: string): Promise<ProductionJob>;
    inventory(staff: Staff): Promise<InventoryItem[]>;
    adjustStock(itemId: string, delta: number, reason: string, actor: string): Promise<InventoryItem>;
    deliveries(staff: Staff): Promise<Delivery[]>;
    assignRider(deliveryId: string, riderId: string, actor: string): Promise<Delivery>;
    dispatchDelivery(deliveryId: string, actor: string): Promise<Delivery>;
    completeDelivery(deliveryId: string, actor: string): Promise<Delivery>;
    failDelivery(deliveryId: string, actor: string, reason: string): Promise<Delivery>;
    staffChatThreads(staff: Staff): Promise<ChatThread[]>;
    assignChatThread(threadId: string, staffId: string | null, actor: string): Promise<ChatThread>;
    staff(): Promise<Staff[]>;
    auditLog(staff: Staff): Promise<AuditLogEntry[]>;
  };
  admin: {
    customers(): Promise<CustomerProfile[]>;
    adjustPoints(customerId: string, delta: number, reason: string, actor: string): Promise<CustomerProfile>;
    giftCards(): Promise<GiftCard[]>;
    saveGiftCard(card: GiftCard): Promise<GiftCard>;
    products(): Promise<Product[]>;
    saveProduct(product: Product): Promise<Product>;
    categories(): Promise<Category[]>;
    saveCategory(category: Category): Promise<Category>;
    banners(): Promise<Banner[]>;
    saveBanner(banner: Banner): Promise<Banner>;
    promos(): Promise<PromoCode[]>;
    savePromo(promo: PromoCode): Promise<PromoCode>;
    zones(): Promise<DeliveryZone[]>;
    saveZone(zone: DeliveryZone): Promise<DeliveryZone>;
    courses(): Promise<Course[]>;
    saveCourse(course: Course): Promise<Course>;
    sessions(): Promise<CourseSession[]>;
    saveSession(session: CourseSession): Promise<CourseSession>;
    enrolments(): Promise<Enrolment[]>;
    siteContent(): Promise<SiteContent>;
    saveSiteContent(content: SiteContent): Promise<SiteContent>;
    uploadImage(path: string, dataUrl: string): Promise<{ path: string; url: string }>;
  };
  public: {
    courses(): Promise<{ course: Course; sessions: CourseSession[] }[]>;
    siteContent(): Promise<SiteContent>;
    submitEnquiry(input: EnquiryInput): Promise<{ id: string }>;
    submitCustomRequest(input: WebsiteCustomRequestInput): Promise<CustomCakeRequest>;
    createEnrolment(input: { sessionId: string; name: string; phone: string; email: string }): Promise<{ enrolment: Enrolment; payment: PaymentIntent }>;
    pollEnrolmentPayment(intentId: string): Promise<PaymentIntent>;
  };
};
