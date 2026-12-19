import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import { configureApi, readEnvBackend } from '@twin-cakery/api-client';

/** On a phone or emulator, 127.0.0.1 points to the device itself, not the PC. */
function resolveSupabaseUrl(url: string | undefined): string | undefined {
  if (!url || Platform.OS === 'web') return url;
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) return url;
  // The Metro bundle URL points at the PC that served the app (localhost when using adb reverse).
  const scriptUrl = (NativeModules as any)?.SourceCode?.scriptURL as string | undefined;
  const scriptHost = /^https?:\/\/([^/:]+)/.exec(scriptUrl ?? '')?.[1];
  if (scriptHost) return url.replace(/(127\.0\.0\.1|localhost)/, scriptHost);
  const expoGoHost = (Constants as any).expoGoConfig?.debuggerHost as string | undefined;
  const rawHost = Constants.expoConfig?.hostUri ?? expoGoHost;
  const host = rawHost?.replace(/^https?:\/\//, '').split(/[:/]/)[0];
  if (host && host !== '127.0.0.1' && host !== 'localhost') {
    return url.replace(/(127\.0\.0\.1|localhost)/, host);
  }
  if (Platform.OS === 'android') return url.replace(/(127\.0\.0\.1|localhost)/, '10.0.2.2');
  return url;
}

configureApi({
  backend: readEnvBackend(),
  storage: AsyncStorage,
  supabaseUrl: resolveSupabaseUrl(process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});

export const BRAND = {
  name: 'Twin Cakery',
  tagline: 'Baked with love in Kampala',
};
