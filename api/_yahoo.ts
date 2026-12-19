// Proxy mínimo para a API pública (não oficial) do Yahoo Finance.
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; investimentos-app)' }
export const RANGES: Record<string, string> = { '1d': '5m', '5d': '15m', '1mo': '1d', '6mo': '1d', '1y': '1d', '5y': '1wk' }

export type Quote = {
  symbol: string; name: string; currency: string; price: number; prevClose: number | null
  marketTime: number; high52: number | null; low52: number | null; points: [number, number][]
}

export async function chart(symbol: string, range = '1y'): Promise<Quote> {
  if (!/^[A-Za-z0-9.\-^=]{1,15}$/.test(symbol)) throw new Error('Símbolo inválido')
  if (!RANGES[range]) throw new Error('Período inválido')
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${RANGES[range]}`
  const r = await fetch(url, { headers: UA })
  if (!r.ok) throw new Error(r.status === 404 ? 'Ativo não encontrado' : `Erro na fonte de dados (${r.status})`)
  const j = (await r.json()) as any
  const res = j?.chart?.result?.[0]
  if (!res) throw new Error(j?.chart?.error?.description ?? 'Sem dados')
  const close: (number | null)[] = res.indicators.quote[0].close
  const points: [number, number][] = []
  ;(res.timestamp ?? []).forEach((t: number, i: number) => { if (close[i] != null) points.push([t, close[i] as number]) })
  const m = res.meta
  let prevClose: number | null = m.chartPreviousClose ?? null
  if (RANGES[range] === '1d' && points.length >= 2) prevClose = points[points.length - 2][1]
  return {
    symbol: m.symbol, name: m.longName ?? m.shortName ?? m.symbol, currency: m.currency, price: m.regularMarketPrice,
    prevClose, marketTime: m.regularMarketTime, high52: m.fiftyTwoWeekHigh ?? null, low52: m.fiftyTwoWeekLow ?? null, points,
  }
}

export async function search(q: string) {
  if (!q || q.length > 40) return []
  const r = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`, { headers: UA })
  if (!r.ok) throw new Error('Erro na busca')
  const j = (await r.json()) as any
  return ((j.quotes ?? []) as any[])
    .filter((x) => x.quoteType === 'EQUITY' || x.quoteType === 'ETF')
    .map((x) => ({ symbol: x.symbol as string, name: (x.shortname ?? x.longname ?? x.symbol) as string, exchange: (x.exchDisp ?? '') as string }))
}
