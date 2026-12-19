import { configureApi, readEnvBackend } from '@twin-cakery/api-client';

const env = import.meta.env;

configureApi({
  backend: readEnvBackend(env),
  storage: {
    async getItem(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    async setItem(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // storage may be unavailable (private mode); state stays in memory
      }
    },
    async removeItem(key) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    },
  },
  supabaseUrl: env.VITE_SUPABASE_URL,
  supabaseAnonKey: env.VITE_SUPABASE_ANON_KEY,
});
