import AsyncStorage from '@react-native-async-storage/async-storage';
import { addCartLine, makeCartLine, removeCartLine, setLineNote, setLineQuantity, type CartLine, type Fulfilment, type Order } from '@twin-cakery/domain';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type CarDetails = { makeModel: string; colour: string; plate: string };

type CartState = {
  lines: CartLine[];
  fulfilment: Fulfilment;
  scheduledFor: string | null;
  addressId: string | null;
  carDetails: CarDetails | null;
  promoCode: string;
  giftCardCode: string;
  redeemPoints: number;
  note: string;
  guestDisplayName: string;
  hasCompletedOnboarding: boolean;
  add: (productId: string, optionIds: string[], quantity?: number, note?: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  setNote: (key: string, note: string) => void;
  setFulfilment: (fulfilment: Fulfilment) => void;
  setScheduledFor: (iso: string | null) => void;
  setAddressId: (id: string | null) => void;
  setCarDetails: (details: CarDetails | null) => void;
  setPromoCode: (code: string) => void;
  setGiftCardCode: (code: string) => void;
  setRedeemPoints: (points: number) => void;
  setOrderNote: (note: string) => void;
  markOnboardingComplete: () => void;
  addOrderItems: (order: Order) => void;
  clear: () => void;
  prune: (knownProductIds: Set<string>) => void;
};

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      fulfilment: 'delivery',
      scheduledFor: null,
      addressId: null,
      carDetails: null,
      promoCode: '',
      giftCardCode: '',
      redeemPoints: 0,
      note: '',
      guestDisplayName: 'Guest',
      hasCompletedOnboarding: false,
      add: (productId, optionIds, quantity = 1, note) =>
        set((state) => ({ lines: addCartLine(state.lines, { productId, optionIds, quantity, note }) })),
      setQuantity: (key, quantity) => set((state) => ({ lines: setLineQuantity(state.lines, key, quantity) })),
      remove: (key) => set((state) => ({ lines: removeCartLine(state.lines, key) })),
      setNote: (key, note) => set((state) => ({ lines: setLineNote(state.lines, key, note) })),
      setFulfilment: (fulfilment) => set({ fulfilment }),
      setScheduledFor: (scheduledFor) => set({ scheduledFor }),
      setAddressId: (addressId) => set({ addressId }),
      setCarDetails: (carDetails) => set({ carDetails }),
      setPromoCode: (promoCode) => set({ promoCode }),
      setGiftCardCode: (giftCardCode) => set({ giftCardCode }),
      setRedeemPoints: (redeemPoints) => set({ redeemPoints }),
      setOrderNote: (note) => set({ note }),
      markOnboardingComplete: () => set({ hasCompletedOnboarding: true }),
      addOrderItems: (order) =>
        set((state) => ({
          lines: order.items.reduce(
            (lines, item) =>
              addCartLine(lines, { productId: item.productId, optionIds: item.optionIds, quantity: item.quantity, note: item.note }),
            state.lines,
          ),
          fulfilment: order.fulfilment,
          addressId: order.address?.id ?? state.addressId,
        })),
      clear: () =>
        set({ lines: [], scheduledFor: null, promoCode: '', giftCardCode: '', redeemPoints: 0, note: '', carDetails: null }),
      prune: (knownProductIds) =>
        set((state) => ({ lines: state.lines.filter((line) => knownProductIds.has(line.productId)) })),
    }),
    {
      name: 'tc.cart',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        lines: state.lines,
        fulfilment: state.fulfilment,
        scheduledFor: state.scheduledFor,
        addressId: state.addressId,
        carDetails: state.carDetails,
        promoCode: state.promoCode,
        giftCardCode: state.giftCardCode,
        redeemPoints: state.redeemPoints,
        note: state.note,
      }),
    },
  ),
);

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function linesToInputs(lines: CartLine[]) {
  return lines.map((line) => ({ productId: line.productId, optionIds: line.optionIds, quantity: line.quantity, note: line.note }));
}

export { makeCartLine };
