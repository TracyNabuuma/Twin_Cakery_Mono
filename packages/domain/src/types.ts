export type Fulfilment = 'delivery' | 'pickup' | 'car';
export type ProductFulfilment = 'stock' | 'made_to_order';

export type OrderStatus =
  | 'AWAITING_CONFIRMATION'
  | 'CONFIRMED'
  | 'PRODUCTION_REVIEW'
  | 'READY_FOR_PRODUCTION'
  | 'IN_PRODUCTION'
  | 'QUALITY_CHECK'
  | 'READY_FOR_DELIVERY'
  | 'AWAITING_COLLECTION'
  | 'IN_TRANSIT'
  | 'COMPLETED_DELIVERED'
  | 'CANCELLED';

export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PROCESSING' | 'PAID' | 'REFUNDED';
export type OrderSource = 'app' | 'website' | 'walk_in' | 'phone';
export type PayMethod = 'mtn_momo' | 'airtel_money' | 'visa' | 'cash';
export type PaymentIntentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';
export type ThemeMode = 'system' | 'light' | 'dark';
export type AppRole =
  | 'admin'
  | 'production_manager'
  | 'sales_manager'
  | 'customer_service'
  | 'rider';

export type OptionChoice = {
  id: string;
  label: string;
  /** Added to the product base price when chosen. Server re-prices on order placement. */
  priceDelta: number;
  /** Optional per-unit absolute price override; when set takes priority over priceDelta. */
  price?: number;
};

export type OptionGroup = {
  id: string;
  name: string;
  mandatory: boolean;
  /** 'single' renders chips, 'multi' renders checkboxes. */
  kind: 'single' | 'multi';
  choices: OptionChoice[];
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  categoryId: string;
  subcategory: string;
  basePrice: number;
  currency: 'UGX';
  image: string | null;
  /** Extra images shown with the main image in the product details carousel. */
  images?: string[];
  /** stock = on shelf (ready now); made_to_order = baked to order with leadTimeHours. */
  fulfilment: ProductFulfilment;
  leadTimeHours: number;
  /** Units on the shelf for stock items. Made-to-order items report null. */
  stock: number | null;
  optionGroups: OptionGroup[];
  tags: string[];
  active: boolean;
  catalogueVisible: boolean;
};

export type Category = {
  id: string;
  name: string;
  description: string;
  image: string | null;
  displayOrder: number;
  subcategories: string[];
};

export type DeliveryZone = {
  id: string;
  name: string;
  fee: number;
  active: boolean;
};

export type AddressLabel = 'home' | 'work' | 'other';

export type Address = {
  id: string;
  label: AddressLabel;
  labelText?: string;
  line: string;
  plot?: string;
  building?: string;
  landmark?: string;
  directions?: string;
  lat: number | null;
  lng: number | null;
  zoneId: string;
  dropOffPreference: 'hand_to_me' | 'leave_at_door' | 'call_on_arrival';
  note?: string;
};

export type CartLineInput = {
  productId: string;
  optionIds: string[];
  quantity: number;
  note?: string;
};

export type OrderItem = {
  id: string;
  productId: string;
  productName: string;
  image: string | null;
  optionIds: string[];
  optionLabels: string[];
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note?: string;
  fulfilment: ProductFulfilment;
};

export type OrderStatusEntry = {
  status: OrderStatus;
  at: string;
  changedBy: string;
  reason?: string;
};

export type CarDetails = {
  makeModel: string;
  colour: string;
  plate: string;
};

export type Order = {
  id: string;
  orderNumber: string;
  customerId: string | null;
  source: OrderSource;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  fulfilment: Fulfilment;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  /** Staff override of the zone fee; audit-logged when changed. */
  feeOverridden: boolean;
  promoCode?: string;
  giftCardCode?: string;
  giftCardApplied?: number;
  pointsRedeemed?: number;
  pointsEarned?: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  scheduledFor: string | null;
  address: Address | null;
  carDetails: CarDetails | null;
  arrivedAt: string | null;
  note?: string;
  history: OrderStatusEntry[];
  createdAt: string;
  updatedAt: string;
};

export type PaymentIntent = {
  id: string;
  orderId: string;
  method: PayMethod;
  amount: number;
  kind: 'full' | 'deposit' | 'balance' | 'seat';
  status: PaymentIntentStatus;
  provider: 'fake' | 'pesapal';
  providerReference: string;
  createdAt: string;
  settledAt: string | null;
  failureReason: string | null;
};

export type CustomerProfile = {
  id: string;
  phone: string;
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string | null;
  points: number;
  referralCode: string;
};

export type AuthSession = {
  token: string;
  /** Supabase refresh token (real backend only). */
  refreshToken?: string;
  /** Unix time in seconds when the access token expires. */
  expiresAt?: number;
  user: CustomerProfile;
};

export type RewardLevel = {
  name: string;
  minPoints: number;
  benefits: string[];
};

export type GiftCard = {
  id: string;
  code: string;
  initialBalance: number;
  balance: number;
  active: boolean;
  createdAt: string;
  expiresAt: string | null;
};

export type CustomCakeRequest = {
  id: string;
  occasion: string;
  servings: number;
  tiers: number;
  flavour: string;
  filling: string;
  message: string;
  referencePhotoNames: string[];
  /** Public storage URLs for up to 2 reference photos, 1 audio and 1 video. */
  referencePhotos?: string[];
  referenceAudio?: string | null;
  referenceVideo?: string | null;
  neededFor: string;
  budget: number;
  notes: string;
  status: 'submitted' | 'quoted' | 'accepted' | 'declined';
  quoteAmount: number | null;
  createdAt: string;
  /** Contact details captured from the public website order form. */
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  source?: 'app' | 'website';
  customerId?: string | null;
};

export type ChatThread = {
  id: string;
  customerId: string;
  customerName: string;
  orderId: string | null;
  assignedTo: string | null;
  unreadForCustomer: number;
  unreadForStaff: number;
  updatedAt: string;
};

export type ChatMessage = {
  id: string;
  threadId: string;
  sender: 'customer' | 'staff';
  senderName: string;
  body: string;
  createdAt: string;
};

export type AppNotification = {
  id: string;
  customerId: string | null;
  audience: 'customer' | 'staff';
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
};

export type Banner = {
  id: string;
  title: string;
  subtitle: string;
  image: string | null;
  /** Destination for the "Explore" button: an app route (e.g. /menu) or an https URL. */
  link?: string | null;
  active: boolean;
};

export type PromoCode = {
  code: string;
  kind: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  active: boolean;
};

export type Staff = {
  id: string;
  name: string;
  phone: string;
  role: AppRole;
  active: boolean;
};

export type ProductionJob = {
  id: string;
  orderId: string;
  orderNumber: string;
  itemName: string;
  quantity: number;
  status: 'QUEUED' | 'BAKING' | 'DECORATING' | 'READY';
  dueAt: string;
  startedAt: string | null;
  readyAt: string | null;
  materials: { name: string; quantity: number; unit: string }[];
  wastage: { name: string; quantity: number; unit: string; reason: string }[];
};

export type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  category: 'ingredient' | 'packaging' | 'finished_good';
  unit: string;
  quantityOnHand: number;
  reorderLevel: number;
  unitCost: number;
};

export type Delivery = {
  id: string;
  orderId: string;
  orderNumber: string;
  riderId: string | null;
  riderName: string | null;
  status: 'PENDING' | 'ASSIGNED' | 'IN_TRANSIT' | 'DELIVERED' | 'FAILED';
  fee: number;
  addressLine: string;
  zoneId: string | null;
  createdAt: string;
  deliveredAt: string | null;
};

export type CourseSession = {
  id: string;
  courseId: string;
  courseTitle: string;
  startsAt: string;
  fee: number;
  seatsTotal: number;
  seatsHeld: number;
  seatsTaken: number;
};

export type Course = {
  id: string;
  title: string;
  summary: string;
  description: string;
  image: string | null;
  published: boolean;
};

export type Enrolment = {
  id: string;
  sessionId: string;
  name: string;
  phone: string;
  email: string;
  status: 'pending_payment' | 'confirmed' | 'cancelled';
  createdAt: string;
};

export type AuditLogEntry = {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  detail: string;
  createdAt: string;
};
