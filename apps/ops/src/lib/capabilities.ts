import type { AppRole, Staff } from '@twin-cakery/domain';

export type Capability =
  | 'orders.view'
  | 'orders.confirm'
  | 'orders.create'
  | 'orders.quote'
  | 'production.view'
  | 'production.manage'
  | 'stock.view'
  | 'stock.adjust'
  | 'deliveries.view'
  | 'deliveries.manage'
  | 'chat.use'
  | 'audit.view'
  | 'brand.manage';

const BY_ROLE: Record<AppRole, Capability[]> = {
  admin: [
    'orders.view', 'orders.confirm', 'orders.create', 'orders.quote',
    'production.view', 'production.manage', 'stock.view', 'stock.adjust',
    'deliveries.view', 'deliveries.manage', 'chat.use', 'audit.view', 'brand.manage',
  ],
  production_manager: [
    'orders.view', 'orders.confirm', 'production.view', 'production.manage',
    'stock.view', 'stock.adjust', 'deliveries.view', 'deliveries.manage',
  ],
  sales_manager: [
    'orders.view', 'orders.create', 'orders.quote', 'production.view',
    'stock.view', 'deliveries.view', 'deliveries.manage', 'chat.use',
  ],
  customer_service: [
    'orders.view', 'orders.create', 'orders.quote', 'production.view',
    'stock.view', 'deliveries.view', 'chat.use',
  ],
  rider: ['deliveries.view', 'deliveries.manage'],
};

export function can(staff: Staff | null | undefined, capability: Capability): boolean {
  if (!staff) return false;
  return BY_ROLE[staff.role]?.includes(capability) ?? false;
}

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: 'Admin / Proprietor',
  production_manager: 'Production Manager',
  sales_manager: 'Sales Manager',
  customer_service: 'Customer Service',
  rider: 'Rider',
};
