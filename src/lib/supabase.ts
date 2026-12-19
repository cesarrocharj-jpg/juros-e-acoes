import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const configured = Boolean(url && key)
export const supabase = createClient(url ?? 'https://not-configured.supabase.co', key ?? 'not-configured')

export type Profile = { id: string; email: string; status: 'pending' | 'active' | 'blocked'; is_admin: boolean; created_at: string; last_seen_at: string | null }
