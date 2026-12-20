import { one, type Req } from './_http.js'

// Só atende quem está logado e com acesso liberado (profiles.status = 'active').
export async function requireActive(req: Req): Promise<boolean> {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  const auth = one(req.headers.authorization)
  if (!url || !key || !auth.startsWith('Bearer ')) return false
  const h = { apikey: key, Authorization: auth }
  const u = await fetch(`${url}/auth/v1/user`, { headers: h })
  if (!u.ok) return false
  const user = (await u.json()) as { id?: string }
  if (!user.id || !/^[0-9a-f-]{36}$/i.test(user.id)) return false
  const p = await fetch(`${url}/rest/v1/profiles?select=status&id=eq.${user.id}`, { headers: h })
  if (!p.ok) return false
  const rows = (await p.json()) as { status?: string }[]
  return rows[0]?.status === 'active'
}
