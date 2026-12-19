import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthSession, Fulfilment } from '@twin-cakery/domain';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type SessionStatus = 'loading' | 'authenticated' | 'guest' | 'unauthenticated';

type SessionState = {
  status: SessionStatus;
  session: AuthSession | null;
  onboardingDone: boolean;
  serviceType: Fulfilment | null;
  hydrated: boolean;
  setSession: (session: AuthSession) => void;
  setGuest: (session: AuthSession) => void;
  signOut: () => void;
  completeOnboarding: (serviceType: Fulfilment | null) => void;
  setServiceType: (serviceType: Fulfilment) => void;
  markHydrated: () => void;
  refreshProfile: (profile: AuthSession['user']) => void;
};

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      status: 'unauthenticated',
      session: null,
      onboardingDone: false,
      serviceType: 'delivery',
      hydrated: false,
      setSession: (session) => set({ status: 'authenticated', session }),
      setGuest: (session) => set({ status: 'guest', session }),
      signOut: () => set({ status: 'unauthenticated', session: null }),
      completeOnboarding: (serviceType) =>
        set((state) => ({ onboardingDone: true, serviceType: serviceType ?? state.serviceType ?? 'delivery' })),
      setServiceType: (serviceType) => set({ serviceType }),
      markHydrated: () => set({ hydrated: true }),
      refreshProfile: (profile) =>
        set((state) => (state.session ? { session: { ...state.session, user: profile } } : {})),
    }),
    {
      name: 'tc.session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        status: state.status,
        session: state.session,
        onboardingDone: state.onboardingDone,
        serviceType: state.serviceType,
      }),
      onRehydrateStorage: () => (state) => {
        state?.markHydrated();
      },
    },
  ),
);

export function customerIdOf(state: SessionState): string | null {
  return state.session?.user.id ?? null;
}
