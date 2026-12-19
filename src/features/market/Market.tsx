import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getQuote, normalizeSymbol, searchSymbols, shortSymbol, type Quote, type SearchHit } from '../../lib/api'
import { trend } from '../../lib/calc'
import { money, pct } from '../../lib/format'
import { LineChart, Spark } from '../../components/LineChart'
import type { CalcParams } from '../../lib/calc'

const DEFAULTS = ['PETR4.SA', 'VALE3.SA', 'ITUB4.SA', 'WEGE3.SA', 'AAPL', 'MSFT', 'VOO']
type Entry = Quote | { error: string }
const RANGES: [string, string][] = [['1d', '1D'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1A'], ['5y', '5A']]

const fmtX = (r: string) => (v: number) => {
  const d = new Date(v * 1000)
  return r === '1d' || r === '5d' ? d.toLocaleString('pt-BR', { day: '2-digit', hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
}

export function Market({ userId, onSimulate }: { userId: string; onSimulate: (p: Partial<CalcParams>) => void }) {
  const [watch, setWatch] = useState<string[] | null>(null)
  const [data, setData] = useState<Record<string, Entry>>({})
  const [flash, setFlash] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [range, setRange] = useState('1y')
  const [detail, setDetail] = useState<Quote | { error: string } | null>(null)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const prices = useRef<Record<string, number>>({})

  // Carrega a lista do banco (cria a padrão no primeiro acesso)
  useEffect(() => {
    void (async () => {
      const { data: rows } = await supabase.from('watchlist').select('symbol').order('position').order('created_at')
      if (rows && rows.length) return setWatch(rows.map((r) => r.symbol as string))
      await supabase.from('watchlist').insert(DEFAULTS.map((symbol, position) => ({ user_id: userId, symbol, position })))
      setWatch(DEFAULTS)
    })()
  }, [userId])

  const refresh = useCallback(async (list: string[]) => {
    setStatus('Atualizando…')
    const changed = new Set<string>()
    let fails = 0
    const results = await Promise.all(list.map(async (s) => {
      try {
        const qt = await getQuote(s, '1y')
        if (prices.current[s] != null && prices.current[s] !== qt.price) changed.add(s)
        prices.current[s] = qt.price
        return [s, qt] as const
      } catch (e) { fails++; return [s, { error: e instanceof Error ? e.message : 'Erro' }] as const }
    }))
    setData((old) => {
      const next = { ...old }
      for (const [s, v] of results) if (!('error' in v) || !next[s] || 'error' in next[s]) next[s] = v
      return next
    })
    setFlash(changed)
    setStatus(fails === list.length && list.length ? 'Sem conexão com a fonte de dados' : `Atualizado às ${new Date().toLocaleTimeString('pt-BR')}`)
  }, [])

  useEffect(() => {
    if (!watch) return
    void refresh(watch)
    const t = setInterval(() => { if (!document.hidden) void refresh(watch) }, 30000)
    const vis = () => { if (!document.hidden) void refresh(watch) }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [watch, refresh])

  useEffect(() => {
    if (!selected) return
    let alive = true
    setDetail(null)
    getQuote(selected, range).then((d) => alive && setDetail(d)).catch((e) => alive && setDetail({ error: e.message }))
    return () => { alive = false }
  }, [selected, range])

  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) return setHits(null)
      try { setHits(await searchSymbols(q.trim())) } catch { setHits(null) }
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  async function add(raw: string) {
    const symbol = normalizeSymbol(raw)
    setQ(''); setHits(null)
    if (!symbol || watch?.includes(symbol)) return setSelected(symbol)
    try {
      const qt = await getQuote(symbol, '1y')
      const { error } = await supabase.from('watchlist').insert({ user_id: userId, symbol, position: watch?.length ?? 0 })
      if (error) throw error
      setData((d) => ({ ...d, [symbol]: qt }))
      setWatch((w) => [...(w ?? []), symbol])
      setSelected(symbol)
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Não foi possível adicionar') }
  }
  async function remove(symbol: string) {
    await supabase.from('watchlist').delete().eq('symbol', symbol)
    setWatch((w) => (w ?? []).filter((s) => s !== symbol))
    if (selected === symbol) setSelected(null)
  }

  if (!watch) return <p className="text-slate-400">Carregando…</p>
  const sel = selected ? data[selected] : null
  const selTrend = sel && !('error' in sel) ? trend(sel.points.map((p) => p[1])) : null

  return (
    <section>
      <div className="mb-3.5 flex flex-wrap items-center gap-3.5">
        <div className="relative min-w-60 max-w-md flex-1">
          <input className="input" type="search" placeholder="Buscar ativo (ex.: ITUB4, AAPL, VOO)" value={q} autoComplete="off"
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) void add(q) }} />
          {hits && (
            <ul className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-slate-700/60 bg-[#121b2e] p-1">
              {hits.length ? hits.map((h) => (
                <li key={h.symbol} onClick={() => void add(h.symbol)} className="flex cursor-pointer justify-between gap-2.5 rounded-md px-2.5 py-2 hover:bg-[#1b2742]">
                  <span><b>{shortSymbol(h.symbol)}</b> {h.name}</span><span className="text-xs text-slate-400">{h.exchange}</span>
                </li>
              )) : <li className="px-2.5 py-2 text-sm text-slate-400">Nada encontrado</li>}
            </ul>
          )}
        </div>
        <span className="text-sm text-slate-400">{status}</span>
      </div>

      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
        {watch.map((s) => {
          const d = data[s]
          const t = d && !('error' in d) ? trend(d.points.map((p) => p[1])) : null
          const change = d && !('error' in d) && d.prevClose ? d.price / d.prevClose - 1 : 0
          const tone = { up: 'text-emerald-400', down: 'text-red-400', flat: 'text-amber-400' }
          return (
            <div key={s} onClick={() => setSelected(s)}
              className={`panel relative cursor-pointer hover:border-blue-500 ${selected === s ? 'border-blue-500' : ''} ${flash.has(s) ? 'flash' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold">{shortSymbol(s)}</div>
                  <div className="max-w-[150px] truncate text-xs text-slate-400">{!d ? 'carregando…' : 'error' in d ? <span className="text-red-400">{d.error}</span> : d.name}</div>
                </div>
                {t && <span className={`rounded-full border border-current px-2 py-0.5 text-[11px] font-bold ${tone[t.cls]}`}>{t.label}</span>}
              </div>
              {d && !('error' in d) && t && (
                <>
                  <div className="mt-2 text-[22px] font-bold">{money(d.price, d.currency)}</div>
                  <div className={`text-[13px] font-semibold ${change >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{pct(change)} hoje</div>
                  <Spark points={d.points} cls={t.cls} />
                </>
              )}
              <button className="absolute bottom-2 right-2 text-xs text-slate-400 hover:text-red-400" onClick={(e) => { e.stopPropagation(); void remove(s) }}>remover</button>
            </div>
          )
        })}
      </div>

      {selected && (
        <div className="panel">
          <div className="mb-2 flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">{shortSymbol(selected)}{detail && !('error' in detail) ? ` · ${detail.name}` : ''}</h2>
              {detail && !('error' in detail) && (
                <div className="text-sm text-slate-400">{money(detail.price, detail.currency)} · última cotação {new Date(detail.marketTime * 1000).toLocaleString('pt-BR')}</div>
              )}
            </div>
            <div className="flex gap-1">
              {RANGES.map(([r, label]) => (
                <button key={r} onClick={() => setRange(r)} className={`rounded-md border px-2.5 py-1.5 text-sm ${range === r ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-700/60 text-slate-400'}`}>{label}</button>
              ))}
            </div>
          </div>
          {!detail ? <p className="text-slate-400">Carregando…</p> : 'error' in detail ? <p className="text-red-400">{detail.error}</p> : (
            <LineChart
              series={[{ pts: detail.points, color: detail.points.length > 1 && detail.points[detail.points.length - 1][1] >= detail.points[0][1] ? '#2ecc8f' : '#ff5d6c' }]}
              yfmt={(v) => v.toFixed(2).replace('.', ',')} xfmt={fmtX(range)} />
          )}
          {sel && !('error' in sel) && selTrend && (
            <>
              <div className="my-3 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
                {([
                  ['Tendência', selTrend.label],
                  ['Variação 12 meses', selTrend.ret != null ? pct(selTrend.ret) : '–'],
                  ['Média 50 dias', selTrend.s50 ? money(selTrend.s50, sel.currency) : '–'],
                  ['Média 200 dias', selTrend.s200 ? money(selTrend.s200, sel.currency) : '–'],
                  ['Máx. 52 sem.', sel.high52 ? money(sel.high52, sel.currency) : '–'],
                  ['Mín. 52 sem.', sel.low52 ? money(sel.low52, sel.currency) : '–'],
                  ['Distância da máxima', selTrend.fromHigh != null ? pct(selTrend.fromHigh) : '–'],
                ] as [string, string][]).map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-[#0d1627] p-2.5"><span className="text-xs text-slate-400">{k}</span><b className="block text-base">{v}</b></div>
                ))}
              </div>
              <button className="btn" onClick={() => onSimulate({ annualReturn: selTrend.ret != null ? Math.max(0, Math.min(20, Math.round(selTrend.ret * 1000) / 10)) : 8 })}>
                Simular investimento neste ativo
              </button>
            </>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-400">Cotações via Yahoo Finance, atualizadas a cada 30 s. Ativos da B3 têm atraso de cerca de 15 min. Os indicadores de tendência (médias móveis de 50 e 200 dias) são informativos e não constituem recomendação de investimento.</p>
    </section>
  )
}
