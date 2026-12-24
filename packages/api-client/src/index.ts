import type { TwinApi } from './types';
import { createStubApi, type StorageLike, type StubTwinApi } from './stub';
import { createSupabaseApi } from './supabase';

export * from './types';
export { createStubApi, ApiError, STAFF_ACCESS_CODES } from './stub';
export type { StorageLike, StubTwinApi } from './stub';
export { createSupabaseApi, setAuthTokens, getAuthTokens, setAuthRefreshHandler } from './supabase';
export type { AuthTokens } from './supabase';

export type BackendKind = 'stub' | 'supabase';

export type ApiConfig = {
  backend: BackendKind;
  /** For the stub: persist the in-memory database (e.g. AsyncStorage on mobile). */
  storage?: StorageLike;
  /** For Supabase: used to build the edge function client. */
  supabaseUrl?: string;
  supabaseAnonKey?: string;
};

let configured: ApiConfig | null = null;
let instance: Promise<StubTwinApi> | null = null;

export function readEnvBackend(env?: Record<string, string | undefined>): BackendKind {
  // Expo/Metro only puts `process.env.EXPO_PUBLIC_*` into the app bundle when it is
  // read as a direct property. Reading it through a variable falls back to 'stub'.
  let expoBackend: string | undefined;
  try {
    expoBackend = process.env.EXPO_PUBLIC_BACKEND;
  } catch {
    expoBackend = undefined;
  }
  const source = env ?? (typeof process !== 'undefined' ? process.env : {});
  const value = expoBackend ?? source.EXPO_PUBLIC_BACKEND ?? source.VITE_BACKEND ?? source.BACKEND ?? 'stub';
  return value === 'supabase' ? 'supabase' : 'stub';
}

/** Call once at app boot (after restoring persisted storage). Screens never need to call this. */
export function configureApi(config: ApiConfig): void {
  configured = config;
  if (config.backend === 'stub') instance = createStubApi({ storage: config.storage });
  else instance = null;
}

export async function getApi(): Promise<TwinApi> {
  if (!configured) {
    configureApi({ backend: readEnvBackend() });
  }
  if (configured!.backend === 'supabase' && configured!.supabaseUrl && configured!.supabaseAnonKey) {
    return createSupabaseApi({ url: configured!.supabaseUrl, anonKey: configured!.supabaseAnonKey });
  }
  instance ??= createStubApi({ storage: configured?.storage });
  return instance;
}

/** Convenience for tests and the stub-backed dev screens. */
export async function getStubApi(): Promise<StubTwinApi> {
  return createStubApi({ storage: configured?.storage });
}

/**
 * Lazy typed proxy so screens import `api` and call `api.catalogue.list()` directly.
 * Resolution of the concrete adapter happens on first call.
 */
export const api: TwinApi = new Proxy({} as TwinApi, {
  get(_target, moduleKey: string) {
    return new Proxy(
      {},
      {
        get(_t, methodKey: string) {
          return async (...args: unknown[]) => {
            const client = (await getApi()) as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>>;
            const fn = client[moduleKey]?.[methodKey];
            if (!fn) throw new Error(`api.${moduleKey}.${methodKey} is not implemented`);
            return fn(...args);
          };
        },
      },
    );
  },
});
