import { supabase } from './supabase'

export type Quote = {
  symbol: string; name: string; currency: string; price: number; prevClose: number | null
  marketTime: number; high52: number | null; low52: number | null; points: [number, number][]
}
export type SearchHit = { symbol: string; name: string; exchange: string }

async function call<T>(path: string): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const r = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error ?? 'Erro ao buscar dados')
  return j as T
}
export const getQuote = (symbol: string, range = '1y') => call<Quote>(`/api/quote?symbol=${encodeURIComponent(symbol)}&range=${range}`)
export const searchSymbols = (q: string) => call<SearchHit[]>(`/api/search?q=${encodeURIComponent(q)}`)

// Digitar PETR4 vira PETR4.SA (B3)
export const normalizeSymbol = (s: string) => {
  const u = s.trim().toUpperCase()
  return /^[A-Z]{4}\d{1,2}$/.test(u) ? `${u}.SA` : u
}
export const shortSymbol = (s: string) => s.replace(/\.SA$/, '')
