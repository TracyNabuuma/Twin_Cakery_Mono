import type {
  Address,
  Banner,
  Category,
  Course,
  CourseSession,
  CustomCakeRequest,
  CustomerProfile,
  Delivery,
  DeliveryZone,
  Enrolment,
  GiftCard,
  InventoryItem,
  Order,
  PaymentIntent,
  Product,
  ProductionJob,
  PromoCode,
  Staff,
} from '@twin-cakery/domain';
import type { SiteContent } from '../types';

export type StubDb = {
  version: number;
  seq: number;
  products: Product[];
  categories: Category[];
  zones: DeliveryZone[];
  banners: Banner[];
  promos: PromoCode[];
  staff: Staff[];
  customers: CustomerProfile[];
  addresses: Address[];
  orders: Order[];
  paymentIntents: PaymentIntent[];
  orderIdempotency: Record<string, string>;
  intentIdempotency: Record<string, string>;
  customRequests: CustomCakeRequest[];
  productionJobs: ProductionJob[];
  inventory: InventoryItem[];
  deliveries: Delivery[];
  giftCards: GiftCard[];
  giftCardTransactions: { id: string; giftCardId: string; amount: number; orderId: string | null; createdAt: string }[];
  pointHistory: Record<string, { id: string; label: string; points: number; createdAt: string }[]>;
  threads: { id: string; customerId: string; customerName: string; orderId: string | null; assignedTo: string | null; unreadForCustomer: number; unreadForStaff: number; updatedAt: string }[];
  messages: { id: string; threadId: string; sender: 'customer' | 'staff'; senderName: string; body: string; createdAt: string }[];
  notifications: { id: string; customerId: string | null; audience: 'customer' | 'staff'; title: string; body: string; link?: string; read: boolean; createdAt: string }[];
  courses: Course[];
  sessions: CourseSession[];
  enrolments: Enrolment[];
  site: SiteContent;
  audit: { id: string; actor: string; action: string; entity: string; entityId: string; detail: string; createdAt: string }[];
  otpChallenges: Record<string, { phone: string; channel: 'sms' | 'whatsapp'; code: string; expiresAt: number; signupToken?: string }>;
  sessionsByToken: Record<string, string>;
  staffByToken: Record<string, string>;
  signupTokens: Record<string, string>;
  savedPaymentMethods: Record<string, { id: string; method: string; label: string; last4?: string }[]>;
};

const now = new Date();
const iso = (offsetMinutes = 0) => new Date(now.getTime() + offsetMinutes * 60000).toISOString();

const categories: Category[] = [
  { id: 'cat-celebration', name: 'Celebration Cakes', description: 'Birthdays, weddings and milestones', image: null, displayOrder: 1, subcategories: ['Birthday', 'Wedding', 'Anniversary'] },
  { id: 'cat-cupcakes', name: 'Cupcakes', description: 'Boxes of six and twelve', image: null, displayOrder: 2, subcategories: ['Vanilla', 'Chocolate', 'Red Velvet'] },
  { id: 'cat-pastries', name: 'Pastries', description: 'Baked fresh every morning', image: null, displayOrder: 3, subcategories: ['Croissants', 'Rolls', 'Slices'] },
  { id: 'cat-bread', name: 'Bread & Savoury', description: 'Loaves, puffs and pies', image: null, displayOrder: 4, subcategories: ['Loaves', 'Savoury'] },
  { id: 'cat-treats', name: 'Cookies & Treats', description: 'Jars, brownies and macarons', image: null, displayOrder: 5, subcategories: ['Cookies', 'Brownies', 'Macarons'] },
  { id: 'cat-custom', name: 'Custom Cakes', description: 'Designed with you, baked to order', image: null, displayOrder: 6, subcategories: [] },
];

const product = (p: Partial<Product> & Pick<Product, 'id' | 'sku' | 'name' | 'description' | 'categoryId' | 'subcategory' | 'basePrice' | 'fulfilment' | 'leadTimeHours' | 'stock'>): Product => ({
  currency: 'UGX',
  image: null,
  optionGroups: [],
  tags: [],
  active: true,
  catalogueVisible: true,
  ...p,
});

const products: Product[] = [
  product({
    id: 'p-classic-vanilla', sku: 'TC-CK-001', name: 'Classic Vanilla Celebration Cake',
    description: 'Soft vanilla sponge layered with buttercream. Pick a size, flavour and add a message on the cake.',
    categoryId: 'cat-celebration', subcategory: 'Birthday', basePrice: 120000, fulfilment: 'made_to_order', leadTimeHours: 24, stock: null,
    tags: ['bestseller'],
    optionGroups: [
      { id: 'og-size', name: 'Size', mandatory: true, kind: 'single', choices: [
        { id: 'size-6', label: '6 inch (serves 8)', priceDelta: 0 },
        { id: 'size-8', label: '8 inch (serves 14)', priceDelta: 40000 },
        { id: 'size-10', label: '10 inch (serves 24)', priceDelta: 90000 },
      ] },
      { id: 'og-flavour', name: 'Flavour', mandatory: true, kind: 'single', choices: [
        { id: 'flav-vanilla', label: 'Vanilla', priceDelta: 0 },
        { id: 'flav-choc', label: 'Chocolate', priceDelta: 10000 },
        { id: 'flav-redvelvet', label: 'Red velvet', priceDelta: 15000 },
      ] },
      { id: 'og-extras', name: 'Optional extras', mandatory: false, kind: 'multi', choices: [
        { id: 'extra-candles', label: 'Birthday candles', priceDelta: 3000 },
        { id: 'extra-topper', label: 'Custom topper', priceDelta: 8000 },
      ] },
    ],
  }),
  product({
    id: 'p-red-velvet', sku: 'TC-CK-002', name: 'Red Velvet Dream Cake',
    description: 'Deep red velvet with cream cheese frosting and velvet crumb finish.',
    categoryId: 'cat-celebration', subcategory: 'Birthday', basePrice: 145000, fulfilment: 'made_to_order', leadTimeHours: 24, stock: null,
    tags: ['bestseller'],
    optionGroups: [
      { id: 'og-rv-size', name: 'Size', mandatory: true, kind: 'single', choices: [
        { id: 'rv-6', label: '6 inch (serves 8)', priceDelta: 0 },
        { id: 'rv-8', label: '8 inch (serves 14)', priceDelta: 45000 },
      ] },
      { id: 'og-rv-extra', name: 'Optional extras', mandatory: false, kind: 'multi', choices: [
        { id: 'rv-candles', label: 'Birthday candles', priceDelta: 3000 },
        { id: 'rv-topper', label: 'Custom topper', priceDelta: 8000 },
      ] },
    ],
  }),
  product({
    id: 'p-choc-fudge', sku: 'TC-CK-003', name: 'Chocolate Fudge Indulgence',
    description: 'Triple chocolate layers with silky fudge ganache.',
    categoryId: 'cat-celebration', subcategory: 'Anniversary', basePrice: 135000, fulfilment: 'made_to_order', leadTimeHours: 24, stock: null,
    optionGroups: [
      { id: 'og-cf-size', name: 'Size', mandatory: true, kind: 'single', choices: [
        { id: 'cf-6', label: '6 inch (serves 8)', priceDelta: 0 },
        { id: 'cf-8', label: '8 inch (serves 14)', priceDelta: 42000 },
      ] },
    ],
  }),
  product({
    id: 'p-rainbow', sku: 'TC-CK-004', name: 'Rainbow Sprinkle Cake',
    description: 'Six colourful sponge layers with vanilla buttercream and sprinkles.',
    categoryId: 'cat-celebration', subcategory: 'Wedding', basePrice: 150000, fulfilment: 'made_to_order', leadTimeHours: 48, stock: null,
  }),
  product({
    id: 'p-vanilla-cupcakes', sku: 'TC-CP-001', name: 'Vanilla Buttercream Cupcakes (box of 6)',
    description: 'Light vanilla cupcakes with swirled buttercream. Ready from the shelf today.',
    categoryId: 'cat-cupcakes', subcategory: 'Vanilla', basePrice: 36000, fulfilment: 'stock', leadTimeHours: 0, stock: 12,
    tags: ['bestseller'],
    optionGroups: [
      { id: 'og-cp-box', name: 'Box', mandatory: true, kind: 'single', choices: [
        { id: 'cp-6', label: 'Box of 6', priceDelta: 0 },
        { id: 'cp-12', label: 'Box of 12', priceDelta: 33000 },
      ] },
    ],
  }),
  product({
    id: 'p-choc-cupcakes', sku: 'TC-CP-002', name: 'Chocolate Ganache Cupcakes (box of 6)',
    description: 'Dark cocoa cupcakes topped with ganache and a chocolate curl.',
    categoryId: 'cat-cupcakes', subcategory: 'Chocolate', basePrice: 42000, fulfilment: 'stock', leadTimeHours: 0, stock: 8,
  }),
  product({
    id: 'p-redvelvet-cupcakes', sku: 'TC-CP-003', name: 'Red Velvet Cupcakes (box of 6)',
    description: 'Red velvet cupcakes with cream cheese frosting, baked to order.',
    categoryId: 'cat-cupcakes', subcategory: 'Red Velvet', basePrice: 45000, fulfilment: 'made_to_order', leadTimeHours: 12, stock: null,
  }),
  product({
    id: 'p-croissant', sku: 'TC-PA-001', name: 'Butter Croissant',
    description: 'Flaky, golden and baked fresh this morning.',
    categoryId: 'cat-pastries', subcategory: 'Croissants', basePrice: 8000, fulfilment: 'stock', leadTimeHours: 0, stock: 20,
    tags: ['bestseller'],
  }),
  product({
    id: 'p-choc-croissant', sku: 'TC-PA-002', name: 'Chocolate Croissant',
    description: 'Butter croissant filled with dark chocolate.',
    categoryId: 'cat-pastries', subcategory: 'Croissants', basePrice: 10000, fulfilment: 'stock', leadTimeHours: 0, stock: 15,
  }),
  product({
    id: 'p-cinnamon-roll', sku: 'TC-PA-003', name: 'Cinnamon Roll',
    description: 'Soft swirled roll with cinnamon sugar and vanilla glaze.',
    categoryId: 'cat-pastries', subcategory: 'Rolls', basePrice: 12000, fulfilment: 'stock', leadTimeHours: 0, stock: 10,
  }),
  product({
    id: 'p-vanilla-slice', sku: 'TC-PA-004', name: 'Vanilla Custard Slice',
    description: 'Crisp puff pastry with vanilla custard and a dusting of icing sugar.',
    categoryId: 'cat-pastries', subcategory: 'Slices', basePrice: 9000, fulfilment: 'stock', leadTimeHours: 0, stock: 6,
  }),
  product({
    id: 'p-banana-bread', sku: 'TC-BR-001', name: 'Banana Bread Loaf',
    description: 'Moist banana loaf with walnuts. Great with morning tea.',
    categoryId: 'cat-bread', subcategory: 'Loaves', basePrice: 25000, fulfilment: 'stock', leadTimeHours: 0, stock: 5,
  }),
  product({
    id: 'p-chicken-puff', sku: 'TC-BR-002', name: 'Chicken Puff (2 pieces)',
    description: 'Golden puff pastry parcels filled with seasoned chicken.',
    categoryId: 'cat-bread', subcategory: 'Savoury', basePrice: 14000, fulfilment: 'stock', leadTimeHours: 0, stock: 18,
  }),
  product({
    id: 'p-cookie-jar', sku: 'TC-TR-001', name: 'Cookie Gift Jar',
    description: 'A glass jar packed with assorted butter cookies. Lovely as a gift.',
    categoryId: 'cat-treats', subcategory: 'Cookies', basePrice: 30000, fulfilment: 'stock', leadTimeHours: 0, stock: 7,
  }),
  product({
    id: 'p-brownie-box', sku: 'TC-TR-002', name: 'Brownie Box (4 pieces)',
    description: 'Fudgy chocolate brownies with a crackly top.',
    categoryId: 'cat-treats', subcategory: 'Brownies', basePrice: 32000, fulfilment: 'stock', leadTimeHours: 0, stock: 10,
  }),
  product({
    id: 'p-macarons', sku: 'TC-TR-003', name: 'Macaron Box (6 pieces)',
    description: 'Delicate almond macarons in seasonal flavours.',
    categoryId: 'cat-treats', subcategory: 'Macarons', basePrice: 38000, fulfilment: 'made_to_order', leadTimeHours: 24, stock: null,
  }),
];

const zones: DeliveryZone[] = [
  { id: 'zone-central', name: 'Kampala Central', fee: 5000, active: true },
  { id: 'zone-kawempe', name: 'Kawempe', fee: 7000, active: true },
  { id: 'zone-makindye', name: 'Makindye', fee: 7000, active: true },
  { id: 'zone-nakawa', name: 'Nakawa', fee: 8000, active: true },
  { id: 'zone-lubaga', name: 'Lubaga', fee: 7000, active: true },
  { id: 'zone-kira', name: 'Kira Town', fee: 10000, active: true },
];

const banners: Banner[] = [
  { id: 'ban-1', title: 'A cake for every occasion', subtitle: 'Celebration cakes ready to order for tomorrow', image: null, active: true },
  { id: 'ban-2', title: 'Fresh from the oven', subtitle: 'Pastries and treats on the shelf today', image: null, active: true },
  { id: 'ban-3', title: 'Custom cakes, made with you', subtitle: 'Tell us the occasion and we will quote you', image: null, active: true },
];

const promos: PromoCode[] = [
  { code: 'SWEET10', kind: 'percent', value: 10, minSubtotal: 50000, active: true },
  { code: 'TWIN5K', kind: 'fixed', value: 5000, minSubtotal: 30000, active: true },
];

const staff: Staff[] = [
  { id: 'staff-admin', name: 'Tracy Nabuuma', phone: '+256700000001', role: 'admin', active: true },
  { id: 'staff-prod', name: 'Brenda Bakery', phone: '+256700000002', role: 'production_manager', active: true },
  { id: 'staff-sales', name: 'Ssemakula Sales', phone: '+256700000003', role: 'sales_manager', active: true },
  { id: 'staff-care', name: 'Carol Care', phone: '+256700000004', role: 'customer_service', active: true },
  { id: 'staff-rider', name: 'Rashid Rider', phone: '+256700000005', role: 'rider', active: true },
];

export const STAFF_ACCESS_CODES: Record<string, string> = {
  ADMIN1: 'staff-admin',
  BAKE11: 'staff-prod',
  SALES1: 'staff-sales',
  CARE11: 'staff-care',
  RIDE11: 'staff-rider',
};

const inventory: InventoryItem[] = [
  { id: 'inv-flour', name: 'All-purpose flour', sku: 'ING-001', category: 'ingredient', unit: 'kg', quantityOnHand: 45, reorderLevel: 20, unitCost: 3800 },
  { id: 'inv-sugar', name: 'Caster sugar', sku: 'ING-002', category: 'ingredient', unit: 'kg', quantityOnHand: 18, reorderLevel: 20, unitCost: 5200 },
  { id: 'inv-butter', name: 'Unsalted butter', sku: 'ING-003', category: 'ingredient', unit: 'kg', quantityOnHand: 9, reorderLevel: 12, unitCost: 18000 },
  { id: 'inv-eggs', name: 'Eggs', sku: 'ING-004', category: 'ingredient', unit: 'tray', quantityOnHand: 14, reorderLevel: 6, unitCost: 12500 },
  { id: 'inv-cocoa', name: 'Cocoa powder', sku: 'ING-005', category: 'ingredient', unit: 'kg', quantityOnHand: 6, reorderLevel: 4, unitCost: 26000 },
  { id: 'inv-cream', name: 'Fresh cream', sku: 'ING-006', category: 'ingredient', unit: 'litre', quantityOnHand: 7, reorderLevel: 8, unitCost: 14000 },
  { id: 'inv-box6', name: 'Cake box 6 inch', sku: 'PKG-001', category: 'packaging', unit: 'pcs', quantityOnHand: 60, reorderLevel: 25, unitCost: 2500 },
  { id: 'inv-box8', name: 'Cake box 8 inch', sku: 'PKG-002', category: 'packaging', unit: 'pcs', quantityOnHand: 22, reorderLevel: 20, unitCost: 3200 },
  { id: 'inv-cupcake-box', name: 'Cupcake box (6)', sku: 'PKG-003', category: 'packaging', unit: 'pcs', quantityOnHand: 40, reorderLevel: 15, unitCost: 1800 },
  { id: 'inv-fg-croissant', name: 'Butter Croissant (shelf)', sku: 'FG-001', category: 'finished_good', unit: 'pcs', quantityOnHand: 20, reorderLevel: 8, unitCost: 4000 },
  { id: 'inv-fg-vanilla-cupcakes', name: 'Vanilla Cupcakes box (shelf)', sku: 'FG-002', category: 'finished_good', unit: 'box', quantityOnHand: 12, reorderLevel: 5, unitCost: 18000 },
  { id: 'inv-fg-cookie-jar', name: 'Cookie Gift Jar (shelf)', sku: 'FG-003', category: 'finished_good', unit: 'jar', quantityOnHand: 7, reorderLevel: 4, unitCost: 15000 },
];

const giftCards: GiftCard[] = [
  { id: 'gc-demo', code: 'TC-GIFT-50K', initialBalance: 50000, balance: 50000, active: true, createdAt: iso(-1440), expiresAt: null },
];

const courses: Course[] = [
  { id: 'course-basics', title: 'Cake Decorating Basics', summary: 'Learn buttercream, levelling and simple piping.', description: 'A hands-on half-day class covering sponge preparation, buttercream consistency, stacking and simple floral piping. All tools and ingredients provided.', image: null, published: true },
  { id: 'course-cupcakes', title: 'Cupcake & Buttercream Masterclass', summary: 'Swirl, colour and finish cupcakes like a pro.', description: 'Spend a morning mastering buttercream swirls, colour blending and cupcake presentation. Take home a box of your own bakes.', image: null, published: true },
];

const sessions: CourseSession[] = [
  { id: 'session-basics-1', courseId: 'course-basics', courseTitle: 'Cake Decorating Basics', startsAt: iso(60 * 24 * 14), fee: 120000, seatsTotal: 10, seatsHeld: 0, seatsTaken: 3 },
  { id: 'session-basics-2', courseId: 'course-basics', courseTitle: 'Cake Decorating Basics', startsAt: iso(60 * 24 * 28), fee: 120000, seatsTotal: 10, seatsHeld: 0, seatsTaken: 1 },
  { id: 'session-cupcakes-1', courseId: 'course-cupcakes', courseTitle: 'Cupcake & Buttercream Masterclass', startsAt: iso(60 * 24 * 21), fee: 90000, seatsTotal: 8, seatsHeld: 0, seatsTaken: 2 },
];

const site: SiteContent = {
  hero: { title: 'Baked with love in Kampala', subtitle: 'Celebration cakes, fresh pastries and custom bakes for every moment.', image: null },
  about: 'Twin Cakery is a family-run bakery in Kampala baking celebration cakes, pastries and sweet treats fresh every day. Order for delivery, pickup, or bring-to-your-car.',
  contact: { phone: '+256 700 000 000', email: 'hello@twincakery.ug', address: 'Kampala, Uganda' },
  events: [
    { id: 'ev-1', title: 'Weekend Baking Open Day', date: iso(60 * 24 * 10), description: 'Taste our seasonal bakes and meet the bakers.', published: true },
  ],
  offers: [
    { id: 'of-1', title: '10% off orders over UGX 50,000', description: 'Use promo code SWEET10 at checkout in the Twin Cakery app.', published: true },
  ],
};

export function createSeedDb(): StubDb {
  return {
    version: 1,
    seq: 1000,
    products: JSON.parse(JSON.stringify(products)),
    categories: JSON.parse(JSON.stringify(categories)),
    zones: JSON.parse(JSON.stringify(zones)),
    banners: JSON.parse(JSON.stringify(banners)),
    promos: JSON.parse(JSON.stringify(promos)),
    staff: JSON.parse(JSON.stringify(staff)),
    customers: [
      {
        id: 'cust-demo', phone: '+256758461389', firstName: 'Amina', lastName: 'Nakato',
        email: 'amina@example.com', dateOfBirth: '1994-06-12', points: 320, referralCode: 'AMINA320',
      },
    ],
    addresses: [
      {
        id: 'addr-demo-work', label: 'work', line: '82b Kabowa 14782, Kawempe Division', plot: '82b', building: 'Twin Plaza',
        landmark: 'Opposite the market', directions: 'Ask for the bakery entrance on the second floor', lat: 0.3175, lng: 32.556,
        zoneId: 'zone-kawempe', dropOffPreference: 'call_on_arrival',
      },
    ],
    orders: [],
    paymentIntents: [],
    orderIdempotency: {},
    intentIdempotency: {},
    customRequests: [],
    productionJobs: [],
    inventory: JSON.parse(JSON.stringify(inventory)),
    deliveries: [],
    giftCards: JSON.parse(JSON.stringify(giftCards)),
    giftCardTransactions: [],
    pointHistory: { 'cust-demo': [{ id: 'ph-1', label: 'Order bonus points', points: 320, createdAt: iso(-2880) }] },
    threads: [],
    messages: [],
    notifications: [],
    courses: JSON.parse(JSON.stringify(courses)),
    sessions: JSON.parse(JSON.stringify(sessions)),
    enrolments: [],
    site: JSON.parse(JSON.stringify(site)),
    audit: [],
    otpChallenges: {},
    sessionsByToken: {},
    staffByToken: {},
    signupTokens: {},
    savedPaymentMethods: {
      'cust-demo': [
        { id: 'pm-1', method: 'mtn_momo', label: 'MTN MoMo', last4: '786543' },
      ],
    },
  };
}

/** Sample order history for the demo customer so Reorder/Rewards look alive on first open. */
export function seedPastOrder(db: StubDb): void {
  if (db.orders.length > 0) return;
  const croissant = db.products.find((p) => p.id === 'p-croissant')!;
  const cupcake = db.products.find((p) => p.id === 'p-vanilla-cupcakes')!;
  const createdAt = iso(-60 * 24 * 3);
  db.orders.push({
    id: 'ord-demo-past',
    orderNumber: 'TC-100001',
    customerId: 'cust-demo',
    source: 'app',
    status: 'COMPLETED_DELIVERED',
    paymentStatus: 'PAID',
    fulfilment: 'delivery',
    items: [
      { id: 'oi-1', productId: croissant.id, productName: croissant.name, image: null, optionIds: [], optionLabels: [], quantity: 3, unitPrice: 8000, lineTotal: 24000, fulfilment: 'stock' },
      { id: 'oi-2', productId: cupcake.id, productName: cupcake.name, image: null, optionIds: ['cp-6'], optionLabels: ['Box of 6'], quantity: 1, unitPrice: 36000, lineTotal: 36000, fulfilment: 'stock' },
    ],
    subtotal: 60000, discount: 0, deliveryFee: 7000, feeOverridden: false, total: 67000,
    amountPaid: 67000, balanceDue: 0, scheduledFor: null,
    address: db.addresses[0] ?? null, carDetails: null, arrivedAt: null,
    history: [
      { status: 'AWAITING_CONFIRMATION', at: createdAt, changedBy: 'customer' },
      { status: 'READY_FOR_DELIVERY', at: iso(-60 * 24 * 3 + 5), changedBy: 'staff-sales' },
      { status: 'IN_TRANSIT', at: iso(-60 * 24 * 3 + 30), changedBy: 'staff-rider' },
      { status: 'COMPLETED_DELIVERED', at: iso(-60 * 24 * 3 + 50), changedBy: 'staff-rider' },
    ],
    createdAt, updatedAt: iso(-60 * 24 * 3 + 50),
  });
  db.seq = Math.max(db.seq, 100001);
}
