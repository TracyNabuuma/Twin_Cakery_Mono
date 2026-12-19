import type { Product, CartLineInput, PromoCode, Fulfilment } from './types';

export const CURRENCY = 'UGX';

/** Pricing constants. Everything computed here is re-computed server-side on order placement. */
export const PRICING = {
  /** Made-to-order orders take a deposit of at least 30% and at least UGX 20,000. */
  depositMinPercent: 0.3,
  depositMinAmount: 20000,
  /** Rewards: 1 point per UGX 1,000 paid; 100 points = UGX 5,000 off. */
  pointsPerShilling: 1000,
  pointValueShillings: 50,
  minPointsToRedeem: 100,
} as const;

export function formatUGX(amount: number): string {
  const whole = Math.round(amount);
  return `UGX ${whole.toLocaleString('en-US')}`;
}

export function optionPrice(product: Product, optionIds: string[]): {
  unitPrice: number;
  labels: string[];
} {
  let unitPrice = product.basePrice;
  const labels: string[] = [];
  for (const group of product.optionGroups) {
    for (const choice of group.choices) {
      if (!optionIds.includes(choice.id)) continue;
      labels.push(choice.label);
      if (typeof choice.price === 'number') {
        unitPrice = unitPrice + choice.price;
      } else {
        unitPrice += choice.priceDelta;
      }
    }
  }
  return { unitPrice, labels };
}

export type PricedLine = {
  product: Product;
  optionIds: string[];
  optionLabels: string[];
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  note?: string;
};

export function priceLine(product: Product, line: CartLineInput): PricedLine {
  const { unitPrice, labels } = optionPrice(product, line.optionIds);
  const quantity = Math.max(1, Math.floor(line.quantity));
  return {
    product,
    optionIds: line.optionIds,
    optionLabels: labels,
    quantity,
    unitPrice,
    lineTotal: unitPrice * quantity,
    note: line.note,
  };
}

export function computeSubtotal(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + line.lineTotal, 0);
}

export function applyPromo(subtotal: number, promo: PromoCode | null | undefined): number {
  if (!promo || !promo.active) return 0;
  if (subtotal < promo.minSubtotal) return 0;
  const raw = promo.kind === 'percent' ? (subtotal * promo.value) / 100 : promo.value;
  return Math.min(subtotal, Math.max(0, Math.round(raw)));
}

export function computeDeliveryFee(fulfilment: Fulfilment, zoneFee: number | null | undefined, overrideFee?: number | null): number {
  if (fulfilment === 'pickup') return 0;
  if (typeof overrideFee === 'number' && overrideFee >= 0) return Math.round(overrideFee);
  return Math.max(0, Math.round(zoneFee ?? 0));
}

export type OrderTotalsInput = {
  lines: PricedLine[];
  fulfilment: Fulfilment;
  zoneFee: number | null;
  overrideFee?: number | null;
  promo?: PromoCode | null;
  giftCardBalance?: number;
  redeemPoints?: number;
};

export type OrderTotals = {
  subtotal: number;
  discount: number;
  deliveryFee: number;
  giftCardApplied: number;
  pointsDiscount: number;
  total: number;
};

export function computeOrderTotals(input: OrderTotalsInput): OrderTotals {
  const subtotal = computeSubtotal(input.lines);
  const discount = applyPromo(subtotal, input.promo);
  const deliveryFee = computeDeliveryFee(input.fulfilment, input.zoneFee, input.overrideFee);
  const afterDiscount = Math.max(0, subtotal - discount);

  const points = Math.max(0, Math.floor(input.redeemPoints ?? 0));
  const pointsDiscount =
    points >= PRICING.minPointsToRedeem
      ? Math.min(afterDiscount, points * PRICING.pointValueShillings)
      : 0;

  const beforeGiftCard = afterDiscount + deliveryFee - pointsDiscount;
  const giftCardApplied = Math.min(
    Math.max(0, beforeGiftCard),
    Math.max(0, Math.floor(input.giftCardBalance ?? 0)),
  );

  return {
    subtotal,
    discount,
    deliveryFee,
    giftCardApplied,
    pointsDiscount,
    total: Math.max(0, beforeGiftCard - giftCardApplied),
  };
}

/** Deposit rules: ready-stock orders are paid in full or cash on delivery; made-to-order can take a deposit. */
export function allowsDeposit(lines: { fulfilment: 'stock' | 'made_to_order' }[]): boolean {
  return lines.some((line) => line.fulfilment === 'made_to_order');
}

export function allowsCashOnDelivery(lines: { fulfilment: 'stock' | 'made_to_order' }[]): boolean {
  return lines.length > 0 && lines.every((line) => line.fulfilment === 'stock');
}

export function depositDue(total: number): number {
  return Math.min(total, Math.max(Math.ceil(total * PRICING.depositMinPercent), PRICING.depositMinAmount));
}

export function pointsEarned(total: number): number {
  return Math.floor(Math.max(0, total) / PRICING.pointsPerShilling);
}

export const REWARD_LEVELS = [
  { name: 'Sweet Starter', minPoints: 0, benefits: ['Earn points on every order', 'Birthday treat reminder'] },
  { name: 'Cake Lover', minPoints: 500, benefits: ['5% off custom cakes', 'Early access to seasonal bakes'] },
  { name: 'Twin VIP', minPoints: 2000, benefits: ['10% off custom cakes', 'Free delivery in zone 1', 'Priority scheduling'] },
] as const;

export function rewardLevelFor(points: number) {
  let current: (typeof REWARD_LEVELS)[number] = REWARD_LEVELS[0];
  for (const level of REWARD_LEVELS) {
    if (points >= level.minPoints) current = level;
  }
  const next = REWARD_LEVELS.find((level) => level.minPoints > points) ?? null;
  return { current, next };
}
