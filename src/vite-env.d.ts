interface ImportMetaEnv {
  readonly SUPABASE_URL: string
  readonly SUPABASE_ANON_KEY: string
  /** Versión que se adjunta a los errores registrados en Supabase. */
  readonly VITE_APP_VERSION?: string
}
