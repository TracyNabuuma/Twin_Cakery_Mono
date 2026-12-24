import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Staff } from '@twin-cakery/domain';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type AuthState = {
  token: string | null;
  refreshToken?: string | null;
  expiresAt?: number | null;
  staff: Staff | null;
  hydrated: boolean;
  signIn: (token: string, staff: Staff, refreshToken?: string, expiresAt?: number) => void;
  signOut: () => void;
  markHydrated: () => void;
};

export const useStaffAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      refreshToken: null,
      expiresAt: null,
      staff: null,
      hydrated: false,
      signIn: (token, staff, refreshToken, expiresAt) => set({ token, refreshToken: refreshToken ?? null, expiresAt: expiresAt ?? null, staff }),
      signOut: () => set({ token: null, refreshToken: null, expiresAt: null, staff: null }),
      markHydrated: () => set({ hydrated: true }),
    }),
    {
      name: 'tc.ops.auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ token: state.token, refreshToken: state.refreshToken, expiresAt: state.expiresAt, staff: state.staff }),
      onRehydrateStorage: () => (state) => state?.markHydrated(),
    },
  ),
);
