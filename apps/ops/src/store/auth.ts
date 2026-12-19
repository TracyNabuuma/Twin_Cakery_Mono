import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Staff } from '@twin-cakery/domain';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type AuthState = {
  token: string | null;
  staff: Staff | null;
  hydrated: boolean;
  signIn: (token: string, staff: Staff) => void;
  signOut: () => void;
  markHydrated: () => void;
};

export const useStaffAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      staff: null,
      hydrated: false,
      signIn: (token, staff) => set({ token, staff }),
      signOut: () => set({ token: null, staff: null }),
      markHydrated: () => set({ hydrated: true }),
    }),
    {
      name: 'tc.ops.auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ token: state.token, staff: state.staff }),
      onRehydrateStorage: () => (state) => state?.markHydrated(),
    },
  ),
);
