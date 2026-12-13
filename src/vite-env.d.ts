/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PUSH_ANDROID_ENABLED?: string
  readonly VITE_PUSH_IOS_ENABLED?: string
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
