import type { Address } from '@twin-cakery/domain';
import { create } from 'zustand';

type AddressState = {
  items: Address[];
  loaded: boolean;
  setItems: (items: Address[]) => void;
  upsert: (address: Address) => void;
  remove: (id: string) => void;
};

export const useAddresses = create<AddressState>((set) => ({
  items: [],
  loaded: false,
  setItems: (items) => set({ items, loaded: true }),
  upsert: (address) =>
    set((state) => ({
      items: state.items.some((a) => a.id === address.id)
        ? state.items.map((a) => (a.id === address.id ? address : a))
        : [address, ...state.items],
    })),
  remove: (id) => set((state) => ({ items: state.items.filter((a) => a.id !== id) })),
}));
