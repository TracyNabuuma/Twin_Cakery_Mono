import type { CartLineInput } from './types';

export type CartLine = CartLineInput & {
  /** productId + sorted option ids, so identical choices merge into one line. */
  key: string;
};

export const lineKey = (productId: string, optionIds: string[]) =>
  `${productId}:${[...optionIds].sort().join(',')}`;

export function makeCartLine(input: CartLineInput): CartLine {
  return {
    ...input,
    optionIds: [...input.optionIds].sort(),
    quantity: Math.max(1, Math.floor(input.quantity)),
    key: lineKey(input.productId, input.optionIds),
  };
}

export function addCartLine(lines: CartLine[], input: CartLineInput): CartLine[] {
  const line = makeCartLine(input);
  const existing = lines.find((l) => l.key === line.key);
  if (!existing) return [...lines, line];
  return lines.map((l) =>
    l.key === line.key
      ? { ...l, quantity: l.quantity + line.quantity, note: line.note ?? l.note }
      : l,
  );
}

export function setLineQuantity(lines: CartLine[], key: string, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((l) => l.key !== key);
  return lines.map((l) => (l.key === key ? { ...l, quantity: Math.floor(quantity) } : l));
}

export function setLineNote(lines: CartLine[], key: string, note: string): CartLine[] {
  return lines.map((l) => (l.key === key ? { ...l, note } : l));
}

export function removeCartLine(lines: CartLine[], key: string): CartLine[] {
  return lines.filter((l) => l.key !== key);
}

/**
 * The client total is for display only. The api function re-prices every line
 * from the catalogue when the order is placed.
 */
export function cartItemCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function maxLeadTimeHours(
  lines: { fulfilment: 'stock' | 'made_to_order'; leadTimeHours: number }[],
): number {
  return lines.reduce(
    (max, line) => (line.fulfilment === 'made_to_order' ? Math.max(max, line.leadTimeHours) : max),
    0,
  );
}
