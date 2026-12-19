import { useCallback, type ReactElement } from 'react';
import { RefreshControl } from 'react-native';
import { useFocusEffect as useRouterFocusEffect } from 'expo-router';
import { create } from 'zustand';

type RefreshState = {
  tick: number;
  refreshing: boolean;
  refresh: () => void;
};

let timer: ReturnType<typeof setTimeout> | undefined;

export const useRefreshStore = create<RefreshState>((set) => ({
  tick: 0,
  refreshing: false,
  refresh: () => {
    set((s) => ({ tick: s.tick + 1, refreshing: true }));
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => set({ refreshing: false }), 1200);
  },
}));

// Same as expo-router's useFocusEffect, but it runs again when pull-to-refresh fires.
export function useFocusEffect(effect: () => void | (() => void)) {
  const tick = useRefreshStore((s) => s.tick);
  useRouterFocusEffect(useCallback(() => effect(), [effect, tick]));
}

export function useRefreshControl(tintColor?: string): ReactElement {
  const refreshing = useRefreshStore((s) => s.refreshing);
  const refresh = useRefreshStore((s) => s.refresh);
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      tintColor={tintColor}
      colors={tintColor ? [tintColor] : undefined}
    />
  );
}
