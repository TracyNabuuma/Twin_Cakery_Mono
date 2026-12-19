import type { Fulfilment, Order, OrderStatus } from './types';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_CONFIRMATION: 'Awaiting confirmation',
  CONFIRMED: 'Confirmed',
  PRODUCTION_REVIEW: 'In review',
  READY_FOR_PRODUCTION: 'Queued for baking',
  IN_PRODUCTION: 'Baking & decorating',
  QUALITY_CHECK: 'Quality check',
  READY_FOR_DELIVERY: 'Ready',
  AWAITING_COLLECTION: 'Ready for pickup',
  IN_TRANSIT: 'On the way',
  COMPLETED_DELIVERED: 'Completed',
  CANCELLED: 'Cancelled',
};

/** Customer-facing tracking steps for the order screen. */
export const CUSTOMER_TRACKING_STEPS = [
  { key: 'received', label: 'Received', statuses: ['AWAITING_CONFIRMATION'] },
  { key: 'confirmed', label: 'Confirmed', statuses: ['CONFIRMED', 'PRODUCTION_REVIEW', 'READY_FOR_PRODUCTION'] },
  { key: 'baking', label: 'Baking', statuses: ['IN_PRODUCTION'] },
  { key: 'decorating', label: 'Decorating', statuses: ['QUALITY_CHECK'] },
  { key: 'ready', label: 'Ready', statuses: ['READY_FOR_DELIVERY', 'AWAITING_COLLECTION'] },
  { key: 'on_the_way', label: 'On the way', statuses: ['IN_TRANSIT'] },
  { key: 'completed', label: 'Completed', statuses: ['COMPLETED_DELIVERED'] },
] as const;

export type TrackingStepKey = (typeof CUSTOMER_TRACKING_STEPS)[number]['key'];

export const CANCELLABLE_STATUSES: OrderStatus[] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PRODUCTION_REVIEW',
  'READY_FOR_PRODUCTION',
];

export function canCustomerCancel(status: OrderStatus): boolean {
  return CANCELLABLE_STATUSES.includes(status);
}

export function canManagerCancel(status: OrderStatus): boolean {
  return status !== 'COMPLETED_DELIVERED' && status !== 'CANCELLED';
}

export function isTerminal(status: OrderStatus): boolean {
  return status === 'COMPLETED_DELIVERED' || status === 'CANCELLED';
}

export function hasMadeToOrderItems(order: Pick<Order, 'items'>): boolean {
  return order.items.some((item) => item.fulfilment === 'made_to_order');
}

export function isStockOnly(order: Pick<Order, 'items'>): boolean {
  return order.items.length > 0 && !hasMadeToOrderItems(order);
}

/** Where a newly confirmed order lands: shelf-only orders skip the kitchen. */
export function statusAfterConfirm(order: Pick<Order, 'items' | 'fulfilment'>): OrderStatus {
  if (hasMadeToOrderItems(order)) return 'CONFIRMED';
  return order.fulfilment === 'pickup' ? 'AWAITING_COLLECTION' : 'READY_FOR_DELIVERY';
}

/** Next statuses allowed from the current one. Shelf-only orders skip the kitchen. */
export function allowedTransitions(
  order: Pick<Order, 'items' | 'fulfilment'>,
  current: OrderStatus,
): OrderStatus[] {
  if (isTerminal(current)) return [];

  if (!hasMadeToOrderItems(order)) {
    // Shelf-only flow.
    const table: Partial<Record<OrderStatus, OrderStatus[]>> = {
      AWAITING_CONFIRMATION: ['READY_FOR_DELIVERY', 'AWAITING_COLLECTION', 'CANCELLED'],
      CONFIRMED: ['READY_FOR_DELIVERY', 'AWAITING_COLLECTION', 'CANCELLED'],
      READY_FOR_DELIVERY: order.fulfilment === 'pickup' ? ['AWAITING_COLLECTION'] : ['IN_TRANSIT'],
      AWAITING_COLLECTION: ['COMPLETED_DELIVERED'],
      IN_TRANSIT: ['COMPLETED_DELIVERED'],
    };
    return table[current] ?? [];
  }

  // Made-to-order / kitchen flow.
  const table: Partial<Record<OrderStatus, OrderStatus[]>> = {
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
  const options = table[current] ?? [];
  if (current === 'QUALITY_CHECK' && order.fulfilment === 'pickup') {
    return ['AWAITING_COLLECTION'];
  }
  return options;
}

/** The everyday "advance this order" action for staff in the Ops app. */
export function nextStatus(
  order: Pick<Order, 'items' | 'fulfilment'>,
  current: OrderStatus,
): OrderStatus | null {
  return allowedTransitions(order, current).filter((s) => s !== 'CANCELLED')[0] ?? null;
}

export function currentStepIndex(status: OrderStatus): number {
  if (status === 'CANCELLED') return -1;
  const index = CUSTOMER_TRACKING_STEPS.findIndex((step) =>
    (step.statuses as readonly string[]).includes(status),
  );
  return index < 0 ? 0 : index;
}

export function fulfilmentLabel(fulfilment: Fulfilment): string {
  if (fulfilment === 'pickup') return 'Pickup';
  if (fulfilment === 'car') return 'Bring to my car';
  return 'Delivery';
}
