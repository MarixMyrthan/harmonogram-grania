import { monitoredBackendFetch } from './backendHealth'
import { Capacitor } from '@capacitor/core'
import { nativeSessionStorage } from './nativeSessionStorage'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)
export const backendConfig = supabaseUrl && supabasePublishableKey ? { url: supabaseUrl, key: supabasePublishableKey } : null

export const supabase = createClient(
  supabaseUrl || 'https://missing-config.supabase.co',
  supabasePublishableKey || 'missing-publishable-key',
  {
    global: { fetch: monitoredBackendFetch },
    auth: {
      persistSession: true,
      ...(Capacitor.isNativePlatform() ? { storage: nativeSessionStorage } : {}),
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
)
