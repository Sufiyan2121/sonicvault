import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useSettingsStore } from '../stores/useSettingsStore';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

let cachedKey = '';
let cachedClient: SupabaseClient | null = null;

export function getSupabaseConfig(): SupabaseConfig | null {
  const settings = useSettingsStore.getState().settings;
  const settingUrl = (settings.supabaseUrl ?? '').trim().replace(/\/+$/, '');
  const settingKey = (settings.supabaseAnonKey ?? '').trim();

  const envUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '')
    .trim()
    .replace(/\/+$/, '');
  const envKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim();

  const url = settingUrl || envUrl;
  const anonKey = settingKey || envKey;

  if (!url || !anonKey) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  } catch {
    return null;
  }

  return { url, anonKey };
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    cachedKey = '';
    cachedClient = null;
    return null;
  }

  const nextKey = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedKey === nextKey) {
    return cachedClient;
  }

  cachedKey = nextKey;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export function resetSupabaseClientCache(): void {
  cachedKey = '';
  cachedClient = null;
}
