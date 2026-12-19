import type { AppRole, Fulfilment, OrderSource, OrderStatus, PayMethod, PaymentStatus } from '@twin-cakery/domain';

export { formatUGX } from '@twin-cakery/domain';

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  AWAITING_CONFIRMATION: 'Awaiting confirmation',
  CONFIRMED: 'Confirmed',
  PRODUCTION_REVIEW: 'Production review',
  READY_FOR_PRODUCTION: 'Ready for production',
  IN_PRODUCTION: 'In production',
  QUALITY_CHECK: 'Quality check',
  READY_FOR_DELIVERY: 'Ready for delivery',
  AWAITING_COLLECTION: 'Awaiting collection',
  IN_TRANSIT: 'In transit',
  COMPLETED_DELIVERED: 'Completed / delivered',
  CANCELLED: 'Cancelled',
};

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status] ?? status;
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: 'Unpaid',
  PARTIALLY_PAID: 'Partially paid',
  PROCESSING: 'Processing',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
};

export const FULFILMENT_LABELS: Record<Fulfilment, string> = {
  delivery: 'Delivery',
  pickup: 'Pickup',
  car: 'Bring to my car',
};

export const SOURCE_LABELS: Record<OrderSource, string> = {
  app: 'Customer app',
  website: 'Website',
  walk_in: 'Walk-in',
  phone: 'Phone',
};

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrator',
  production_manager: 'Production manager',
  sales_manager: 'Sales manager',
  customer_service: 'Customer service',
  rider: 'Rider',
};

export const PAY_METHOD_LABELS: Record<PayMethod, string> = {
  mtn_momo: 'MTN MoMo',
  airtel_money: 'Airtel Money',
  visa: 'Visa',
  cash: 'Cash',
};

export function statusTone(status: OrderStatus): string {
  if (status === 'CANCELLED') return 'danger';
  if (status === 'COMPLETED_DELIVERED') return 'success';
  if (status === 'AWAITING_CONFIRMATION') return 'warning';
  if (status === 'IN_PRODUCTION' || status === 'PRODUCTION_REVIEW' || status === 'READY_FOR_PRODUCTION' || status === 'QUALITY_CHECK') return 'gold';
  if (status === 'IN_TRANSIT') return 'info';
  return 'neutral';
}

export function paymentTone(status: PaymentStatus): string {
  if (status === 'PAID') return 'success';
  if (status === 'UNPAID') return 'danger';
  if (status === 'PARTIALLY_PAID' || status === 'PROCESSING') return 'warning';
  return 'neutral';
}
