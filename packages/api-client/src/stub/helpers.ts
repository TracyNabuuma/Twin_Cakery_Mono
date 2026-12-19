import {
  allowsCashOnDelivery,
  allowsDeposit,
  computeOrderTotals,
  depositDue,
  formatUGX,
  maxLeadTimeHours,
  priceLine,
  type Product,
} from '@twin-cakery/domain';
import type { PlaceOrderInput, QuoteResult } from '../types';
import type { StubStore } from './store';

export class ApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const nowIso = () => new Date().toISOString();

export function pushNotification(
  store: StubStore,
  n: { customerId: string | null; audience: 'customer' | 'staff'; title: string; body: string; link?: string },
) {
  store.db.notifications.unshift({
    id: store.nextId('ntf'),
    customerId: n.customerId,
    audience: n.audience,
    title: n.title,
    body: n.body,
    link: n.link,
    read: false,
    createdAt: nowIso(),
  });
}

export function audit(store: StubStore, actor: string, action: string, entity: string, entityId: string, detail: string) {
  store.db.audit.unshift({
    id: store.nextId('aud'),
    actor,
    action,
    entity,
    entityId,
    detail,
    createdAt: nowIso(),
  });
}

/** Re-price a cart from the catalogue. The client-sent total is never trusted. */
export function quoteOrder(store: StubStore, input: PlaceOrderInput): QuoteResult {
  const db = store.db;
  const priced = input.lines.map((line) => {
    const product = db.products.find((p) => p.id === line.productId && p.active);
    if (!product) throw new ApiError('product_unavailable', 'One of your items is no longer available.');
    const note = line.note ?? input.itemNotes?.[line.productId];
    const result = priceLine(product, { ...line, note });
    if (product.optionGroups.some((g) => g.mandatory)) {
      for (const group of product.optionGroups) {
        if (!group.mandatory) continue;
        const chosen = group.choices.some((c) => line.optionIds.includes(c.id));
        if (!chosen) throw new ApiError('option_required', `Please choose a ${group.name.toLowerCase()} for ${product.name}.`);
      }
    }
    if (product.fulfilment === 'stock' && product.stock !== null && product.stock < line.quantity) {
      throw new ApiError('out_of_stock', `Only ${Math.max(0, product.stock)} of ${product.name} left on the shelf.`);
    }
    return { product, line, result };
  });
  if (priced.length === 0) throw new ApiError('empty_cart', 'Your cart is empty.');

  const promo = input.promoCode
    ? db.promos.find((p) => p.code.toUpperCase() === input.promoCode?.trim().toUpperCase())
    : null;
  const promoValid = Boolean(promo && promo.active);
  const promoMessage = input.promoCode
    ? promoValid
      ? 'Promo applied'
      : 'That promo code is not valid'
    : undefined;

  const zoneId = input.address?.zoneId ?? db.addresses.find((a) => a.id === input.addressId)?.zoneId;
  const zoneFee = db.zones.find((z) => z.id === zoneId)?.fee ?? null;

  const giftCard = input.giftCardCode
    ? db.giftCards.find((g) => g.code.toUpperCase() === input.giftCardCode?.trim().toUpperCase() && g.active)
    : null;

  const customer = input.customerId ? db.customers.find((c) => c.id === input.customerId) : null;
  const redeemPoints =
    customer && input.redeemPoints ? Math.min(customer.points, Math.max(0, input.redeemPoints)) : 0;

  const totals = computeOrderTotals({
    lines: priced.map((p) => p.result),
    fulfilment: input.fulfilment,
    zoneFee,
    promo: promoValid ? promo : null,
    giftCardBalance: input.giftCardCode && !giftCard ? 0 : giftCard?.balance ?? 0,
    redeemPoints,
  });

  const simplifiedLines = priced.map(({ product, line, result }) => ({
    key: `${product.id}:${[...line.optionIds].sort().join(',')}`,
    productId: product.id,
    productName: product.name,
    optionLabels: result.optionLabels,
    quantity: result.quantity,
    unitPrice: result.unitPrice,
    lineTotal: result.lineTotal,
    image: product.image,
    fulfilment: product.fulfilment,
    note: line.note,
  }));

  const deposit = depositDue(totals.total);
  return {
    ...totals,
    promoValid,
    promoMessage,
    allowsDeposit: allowsDeposit(simplifiedLines),
    allowsCashOnDelivery: input.fulfilment !== 'pickup' || true ? allowsCashOnDelivery(simplifiedLines) : false,
    depositDue: deposit,
    maxLeadTimeHours: maxLeadTimeHours(
      priced.map(({ product }) => ({ fulfilment: product.fulfilment, leadTimeHours: product.leadTimeHours })),
    ),
    lines: simplifiedLines,
  };
}

export function findProduct(db: { products: Product[] }, id: string): Product | null {
  return db.products.find((p) => p.id === id) ?? null;
}

export function formatOrderMessage(orderNumber: string, total: number) {
  return `Order ${orderNumber} (${formatUGX(total)})`;
}
