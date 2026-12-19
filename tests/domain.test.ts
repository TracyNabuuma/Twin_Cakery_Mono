import { describe, expect, it } from 'vitest';
import {
  addCartLine,
  allowsCashOnDelivery,
  allowsDeposit,
  computeOrderTotals,
  depositDue,
  formatUGX,
  lineKey,
  normalizeUgandaPhone,
  priceLine,
  statusAfterConfirm,
  nextStatus,
  canCustomerCancel,
  validatePersonalInfo,
  type Product,
} from '@twin-cakery/domain';

const cake: Product = {
  id: 'p1', sku: 'S1', name: 'Cake', description: '', categoryId: 'c1', subcategory: 'x',
  basePrice: 100000, currency: 'UGX', image: null, fulfilment: 'made_to_order', leadTimeHours: 24, stock: null,
  optionGroups: [
    { id: 'g1', name: 'Size', mandatory: true, kind: 'single', choices: [{ id: 'o1', label: '8 inch', priceDelta: 40000 }] },
    { id: 'g2', name: 'Extras', mandatory: false, kind: 'multi', choices: [{ id: 'o2', label: 'Candles', priceDelta: 3000 }] },
  ],
  tags: [], active: true, catalogueVisible: true,
};

const bun: Product = {
  ...cake, id: 'p2', sku: 'S2', name: 'Bun', basePrice: 8000, fulfilment: 'stock', leadTimeHours: 0, stock: 5, optionGroups: [],
};

describe('domain', () => {
  it('normalises Uganda phone numbers', () => {
    expect(normalizeUgandaPhone('0758461389')).toBe('+256758461389');
    expect(normalizeUgandaPhone('+256 758 461 389')).toBe('+256758461389');
    expect(normalizeUgandaPhone('256758461389')).toBe('+256758461389');
    expect(normalizeUgandaPhone('12345')).toBeNull();
  });

  it('merges identical cart lines regardless of option order', () => {
    expect(lineKey('p1', ['b', 'a'])).toBe(lineKey('p1', ['a', 'b']));
    const lines = addCartLine([], { productId: 'p1', optionIds: ['o2', 'o1'], quantity: 1 });
    const merged = addCartLine(lines, { productId: 'p1', optionIds: ['o1', 'o2'], quantity: 2 });
    expect(merged).toHaveLength(1);
    expect(merged[0]?.quantity).toBe(3);
  });

  it('prices options and computes totals with promo, delivery and gift card', () => {
    const line = priceLine(cake, { productId: 'p1', optionIds: ['o1', 'o2'], quantity: 1 });
    expect(line.unitPrice).toBe(143000);
    const totals = computeOrderTotals({
      lines: [line], fulfilment: 'delivery', zoneFee: 7000,
      promo: { code: 'SAVE10', kind: 'percent', value: 10, minSubtotal: 50000, active: true },
      giftCardBalance: 10000,
    });
    expect(totals.subtotal).toBe(143000);
    expect(totals.discount).toBe(14300);
    expect(totals.deliveryFee).toBe(7000);
    expect(totals.giftCardApplied).toBe(10000);
    expect(totals.total).toBe(143000 - 14300 + 7000 - 10000);
  });

  it('applies deposit and cash rules', () => {
    expect(allowsDeposit([{ fulfilment: 'made_to_order' }])).toBe(true);
    expect(allowsDeposit([{ fulfilment: 'stock' }])).toBe(false);
    expect(allowsCashOnDelivery([{ fulfilment: 'stock' }])).toBe(true);
    expect(allowsCashOnDelivery([{ fulfilment: 'stock' }, { fulfilment: 'made_to_order' }])).toBe(false);
    expect(depositDue(100000)).toBe(30000);
    expect(depositDue(50000)).toBe(20000);
  });

  it('routes shelf-only orders straight to ready', () => {
    const stockOrder = { fulfilment: 'delivery' as const, items: [{ fulfilment: 'stock' as const }] as never[] };
    const kitchenOrder = { fulfilment: 'delivery' as const, items: [{ fulfilment: 'made_to_order' as const }] as never[] };
    expect(statusAfterConfirm(stockOrder)).toBe('READY_FOR_DELIVERY');
    expect(statusAfterConfirm({ ...stockOrder, fulfilment: 'pickup' })).toBe('AWAITING_COLLECTION');
    expect(statusAfterConfirm(kitchenOrder)).toBe('CONFIRMED');
    expect(nextStatus(kitchenOrder, 'CONFIRMED')).toBe('IN_PRODUCTION');
    expect(nextStatus(stockOrder, 'READY_FOR_DELIVERY')).toBe('IN_TRANSIT');
    expect(nextStatus({ ...stockOrder, fulfilment: 'pickup' }, 'READY_FOR_DELIVERY')).toBe('AWAITING_COLLECTION');
    expect(canCustomerCancel('CONFIRMED')).toBe(true);
    expect(canCustomerCancel('IN_PRODUCTION')).toBe(false);
  });

  it('validates personal info and formats UGX', () => {
    expect(validatePersonalInfo({ firstName: '', lastName: 'N', email: 'bad' })).toEqual({
      firstName: 'Enter your first name',
      email: 'Enter a valid email address',
    });
    expect(formatUGX(34000)).toBe('UGX 34,000');
    expect(priceLine(bun, { productId: 'p2', optionIds: [], quantity: 2 }).lineTotal).toBe(16000);
  });
});
