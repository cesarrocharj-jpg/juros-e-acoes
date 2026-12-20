import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { getQuote, normalizeSymbol, shortSymbol } from '../../lib/api'
import { brl0, money, pct } from '../../lib/format'
import { currencyOf, parseCsv, parseNum, parseRows, summarize, type ImportResult, type Line, type Position, type Row } from '../../lib/portfolio'

type Mode = 'ativo' | 'fixa' | 'importar'
type Db = {
  id: string; kind: 'market' | 'fixed'; symbol: string | null; name: string | null; qty: number | null
  avg_price: number | null; invested: number | null; current_value: number | null; currency: 'BRL' | 'USD'
}
const toPos = (r: Db): Position => r.kind === 'market'
  ? { id: r.id, kind: 'market', symbol: r.symbol ?? '', qty: Number(r.qty), avg_price: r.avg_price == null ? null : Number(r.avg_price), currency: r.currency }
  : { id: r.id, kind: 'fixed', name: r.name ?? '', invested: r.invested == null ? null : Number(r.invested), current_value: Number(r.current_value ?? 0), currency: 'BRL' }

export function Portfolio({ userId }: { userId: string }) {
  const [pos, setPos] = useState<Position[] | null>(null)
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [fx, setFx] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const [mode, setMode] = useState<Mode>('ativo')
  const [msg, setMsg] = useState('')
  const [f, setF] = useState({ symbol: '', qty: '', avg: '', name: '', invested: '', value: '' })
  const [imp, setImp] = useState<ImportResult | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('positions').select('*').order('created_at')
    setPos(((data as Db[]) ?? []).map(toPos))
  }, [])
  useEffect(() => { void load() }, [load])

  const symbols = useMemo(() => (pos ?? []).flatMap((p) => (p.kind === 'market' ? [p.symbol] : [])), [pos])
  const key = symbols.join(',')
  useEffect(() => {
    if (!symbols.length) return
    let live = true
    const run = async () => {
      setStatus('Atualizando cotações…')
      const list = [...symbols, ...(symbols.some((s) => currencyOf(s) === 'USD') ? ['USDBRL=X'] : [])]
      const out: Record<string, number> = {}
      await Promise.all(list.map(async (s) => { try { out[s] = (await getQuote(s, '5d')).price } catch { /* sem cotação */ } }))
      if (!live) return
      setPrices((o) => ({ ...o, ...out }))
      if (out['USDBRL=X']) setFx(out['USDBRL=X'])
      setStatus(Object.keys(out).length ? `Atualizado às ${new Date().toLocaleTimeString('pt-BR')}` : 'Sem conexão com a fonte de cotações')
    }
    void run()
    const t = setInterval(() => void run(), 60000)
    return () => { live = false; clearInterval(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const lines = useMemo<Line[]>(() => (pos ?? []).map((p) => {
    if (p.kind === 'fixed') return { id: p.id, label: p.name, group: 'Renda fixa', qty: null, avg: null, price: null, value: p.current_value, cost: p.invested, currency: 'BRL' }
    const price = prices[p.symbol] ?? null
    return {
      id: p.id, label: shortSymbol(p.symbol), group: p.currency === 'BRL' ? 'Brasil' : 'Exterior', qty: p.qty, avg: p.avg_price, price,
      value: price != null ? price * p.qty : null, cost: p.avg_price != null ? p.avg_price * p.qty : null, currency: p.currency,
    }
  }), [pos, prices])
  const s = useMemo(() => summarize(lines, fx), [lines, fx])
  const cur = (v: number, c: 'BRL' | 'USD') => (c === 'BRL' ? money(v) : money(v, 'USD'))

  async function addMarket() {
    setMsg('')
    const symbol = normalizeSymbol(f.symbol), qty = parseNum(f.qty), avg = f.avg.trim() ? parseNum(f.avg) : null
    if (!/^[A-Z0-9.^=-]{1,15}$/.test(symbol) || qty == null || qty <= 0) return setMsg('Informe o código do ativo e a quantidade.')
    if (f.avg.trim() && (avg == null || avg < 0)) return setMsg('Preço médio inválido.')
    const { error } = await supabase.from('positions').upsert({ user_id: userId, kind: 'market', symbol, qty, avg_price: avg, currency: currencyOf(symbol) }, { onConflict: 'user_id,symbol' })
    if (error) return setMsg('Não foi possível salvar.')
    setF((o) => ({ ...o, symbol: '', qty: '', avg: '' })); void load()
  }
  async function addFixed() {
    setMsg('')
    const name = f.name.trim().slice(0, 80), value = parseNum(f.value), inv = f.invested.trim() ? parseNum(f.invested) : null
    if (!name || value == null || value < 0) return setMsg('Informe o nome e o valor atual.')
    const { error } = await supabase.from('positions').upsert({ user_id: userId, kind: 'fixed', name, current_value: value, invested: inv, currency: 'BRL' }, { onConflict: 'user_id,name' })
    if (error) return setMsg('Não foi possível salvar.')
    setF((o) => ({ ...o, name: '', invested: '', value: '' })); void load()
  }
  async function del(id: string) { await supabase.from('positions').delete().eq('id', id); void load() }
  async function editAvg(p: Position) {
    if (p.kind !== 'market') return
    const v = window.prompt(`Preço médio pago em ${shortSymbol(p.symbol)} (${p.currency}):`, p.avg_price != null ? String(p.avg_price).replace('.', ',') : '')
    if (v == null) return
    const n = parseNum(v)
    if (n == null || n < 0) return
    await supabase.from('positions').update({ avg_price: n }).eq('id', p.id); void load()
  }

  async function onFile(file: File | undefined) {
    setMsg(''); setImp(null)
    if (!file) return
    try {
      let rows: Row[]
      if (/\.xlsx$/i.test(file.name)) {
        const { default: readXlsx } = await import('read-excel-file/browser')
        const sheets = await readXlsx(file)
        rows = (sheets[0]?.data ?? []) as Row[]
      } else if (/\.(csv|txt)$/i.test(file.name)) rows = parseCsv(await file.text())
      else return setMsg('Use um arquivo .xlsx ou .csv.')
      setImp(parseRows(rows))
    } catch { setMsg('Não consegui ler o arquivo.') }
    if (fileRef.current) fileRef.current.value = ''
  }
  async function confirmImport() {
    if (!imp) return
    const mk = imp.items.flatMap((i) => (i.kind === 'market' ? [i] : []))
    const fx2 = imp.items.flatMap((i) => (i.kind === 'fixed' ? [i] : []))
    const old = new Map((pos ?? []).flatMap((p) => (p.kind === 'market' ? [[p.symbol, p.avg_price] as const] : [])))
    const rows = [
      ...mk.map((i) => {
        const symbol = normalizeSymbol(i.symbol)
        return { user_id: userId, kind: 'market', symbol, qty: i.qty, avg_price: i.avgPrice ?? old.get(symbol) ?? null, currency: currencyOf(symbol) }
      }),
      ...fx2.map((i) => ({ user_id: userId, kind: 'fixed', name: i.name, current_value: i.currentValue, currency: 'BRL' })),
    ]
    let err = false
    for (const kind of ['market', 'fixed'] as const) {
      const part = rows.filter((r) => r.kind === kind)
      if (!part.length) continue
      const { error } = await supabase.from('positions').upsert(part, { onConflict: kind === 'market' ? 'user_id,symbol' : 'user_id,name' })
      if (error) err = true
    }
    if (err) return setMsg('Alguns itens não puderam ser salvos.')
    setImp(null); setMode('ativo'); void load()
    setMsg(`${rows.length} itens importados.`)
  }

  if (pos === null) return <p className="text-slate-400">Carregando…</p>
  const kpis: [string, string, string?][] = [
    ['Patrimônio total', brl0(s.total), fx == null && s.missing ? `${s.missing} ativo(s) sem cotação, fora do total` : status || undefined],
    ['Custo dos ativos com preço médio', s.cost ? brl0(s.cost) : '—'],
    ['Lucro ou prejuízo', s.cost ? brl0(s.gain) : '—', s.gainPct != null ? pct(s.gainPct) : 'informe o preço médio'],
  ]
  const groups = Object.entries(s.groups).sort((a, b) => b[1] - a[1])
  const groupColors: Record<string, string> = { Brasil: 'bg-blue-500', Exterior: 'bg-emerald-400', 'Renda fixa': 'bg-amber-400' }
  const tabBtn = (m: Mode, label: string) => (
    <button type="button" onClick={() => { setMode(m); setMsg('') }} className={`rounded-lg border px-3 py-1.5 text-sm ${mode === m ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-700/60 text-slate-400'}`}>{label}</button>
  )

  return (
    <section className="grid items-start gap-4 md:grid-cols-[320px_1fr]">
      <div className="panel">
        <h2 className="mb-2.5 text-base font-semibold">Adicionar à carteira</h2>
        <div className="mb-3 flex flex-wrap gap-1.5">{tabBtn('ativo', 'Ativo')}{tabBtn('fixa', 'Renda fixa')}{tabBtn('importar', 'Importar arquivo')}</div>
        {mode === 'ativo' && (
          <form onSubmit={(e) => { e.preventDefault(); void addMarket() }}>
            <label className="mb-2.5 block text-[13px] text-slate-400">Código (ex.: PETR4, HGLG11, AAPL, VOO)
              <input className="input mt-1" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value })} /></label>
            <label className="mb-2.5 block text-[13px] text-slate-400">Quantidade
              <input className="input mt-1" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
            <label className="mb-3 block text-[13px] text-slate-400">Preço médio pago (opcional)
              <input className="input mt-1" inputMode="decimal" value={f.avg} onChange={(e) => setF({ ...f, avg: e.target.value })} /></label>
            <button className="btn w-full" type="submit">Salvar ativo</button>
            <p className="mt-2 text-xs text-slate-400">Se o ativo já existe, a quantidade e o preço são substituídos.</p>
          </form>
        )}
        {mode === 'fixa' && (
          <form onSubmit={(e) => { e.preventDefault(); void addFixed() }}>
            <label className="mb-2.5 block text-[13px] text-slate-400">Nome (ex.: Tesouro Selic 2029, CDB Banco X)
              <input className="input mt-1" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="mb-2.5 block text-[13px] text-slate-400">Valor atual (R$)
              <input className="input mt-1" inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>
            <label className="mb-3 block text-[13px] text-slate-400">Quanto você aplicou (R$, opcional)
              <input className="input mt-1" inputMode="decimal" value={f.invested} onChange={(e) => setF({ ...f, invested: e.target.value })} /></label>
            <button className="btn w-full" type="submit">Salvar renda fixa</button>
            <p className="mt-2 text-xs text-slate-400">O valor da renda fixa não atualiza sozinho: edite quando quiser reavaliar.</p>
          </form>
        )}
        {mode === 'importar' && (
          <div>
            <p className="mb-2 text-sm text-slate-300">Envie o arquivo <b>.xlsx</b> ou <b>.csv</b> de posição da Área do Investidor da B3 (ou de uma corretora). O arquivo é lido no seu navegador; só os ativos reconhecidos são salvos.</p>
            <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" className="input" onChange={(e) => void onFile(e.target.files?.[0])} />
            {imp && (
              <div className="mt-3 text-sm">
                {imp.problems.map((p) => <p key={p} className="text-red-400">{p}</p>)}
                {imp.items.length > 0 && (
                  <>
                    <p>Reconhecidos: <b>{imp.items.filter((i) => i.kind === 'market').length}</b> ativos e <b>{imp.items.filter((i) => i.kind === 'fixed').length}</b> itens de renda fixa. Ignorados: {imp.ignored}.</p>
                    <ul className="mt-2 max-h-40 overflow-auto text-xs text-slate-400">
                      {imp.items.slice(0, 50).map((i, k) => <li key={k}>{i.kind === 'market' ? `${i.symbol}: ${i.qty}${i.avgPrice != null ? ` a ${i.avgPrice.toFixed(2)}` : ''}` : `${i.name}: ${money(i.currentValue)}`}</li>)}
                    </ul>
                    <button className="btn mt-3 w-full" onClick={() => void confirmImport()}>Importar</button>
                    <p className="mt-2 text-xs text-slate-400">Ativos que já existem são atualizados. O arquivo de posição não traz o preço médio: depois informe-o em cada ativo para ver o lucro.</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {msg && <p className="mt-2 text-sm text-amber-300">{msg}</p>}
      </div>

      <div>
        <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
          {kpis.map(([t, v, sub]) => <div key={t} className="panel"><span className="text-xs text-slate-400">{t}</span><b className="block text-xl">{v}</b>{sub && <span className="text-xs text-slate-400">{sub}</span>}</div>)}
        </div>
        {groups.length > 0 && (
          <div className="panel mb-4">
            <h2 className="mb-2 text-base font-semibold">Divisão da carteira</h2>
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-700/60">
              {groups.map(([g, v]) => <div key={g} className={groupColors[g]} style={{ width: `${(v / s.total) * 100}%` }} />)}
            </div>
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
              {groups.map(([g, v]) => <span key={g}><i className={`mr-1.5 inline-block size-2.5 rounded-sm ${groupColors[g]}`} />{g}: {((v / s.total) * 100).toFixed(0)}% ({brl0(v)})</span>)}
            </div>
          </div>
        )}
        <div className="panel">
          <h2 className="mb-2 text-base font-semibold">Meus ativos</h2>
          {!lines.length ? <p className="text-sm text-slate-400">Sua carteira está vazia. Adicione um ativo ou importe o arquivo da B3.</p> : (
            <div className="overflow-auto">
              <table className="w-full border-collapse text-[13px]">
                <thead><tr className="text-slate-400">{['Ativo', 'Qtd', 'Preço médio', 'Preço atual', 'Valor', 'Resultado', ''].map((h, i) => <th key={h + i} className={`px-2.5 py-1.5 ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
                <tbody>
                  {lines.map((l, i) => {
                    const p = (pos ?? [])[i]
                    const res = l.value != null && l.cost != null ? l.value / l.cost - 1 : null
                    return (
                      <tr key={l.id} className="border-t border-slate-700/60">
                        <td className="px-2.5 py-1.5"><b>{l.label}</b><span className="ml-1.5 text-xs text-slate-500">{l.group}</span></td>
                        <td className="px-2.5 py-1.5 text-right">{l.qty ?? '—'}</td>
                        <td className="px-2.5 py-1.5 text-right">{l.avg != null ? cur(l.avg, l.currency) : p?.kind === 'market' ? <button className="text-blue-400 hover:underline" onClick={() => void editAvg(p)}>informar</button> : '—'}</td>
                        <td className="px-2.5 py-1.5 text-right">{l.price != null ? cur(l.price, l.currency) : '—'}</td>
                        <td className="px-2.5 py-1.5 text-right">{l.value != null ? cur(l.value, l.currency) : '—'}</td>
                        <td className={`px-2.5 py-1.5 text-right ${res == null ? '' : res >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{res != null ? pct(res) : '—'}</td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right">
                          {p?.kind === 'market' && l.avg != null && <button className="mr-2 text-xs text-slate-400 hover:text-blue-400" onClick={() => void editAvg(p)}>editar</button>}
                          <button className="text-xs text-slate-400 hover:text-red-400" onClick={() => void del(l.id)}>excluir</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-slate-400">Esta carteira é uma cópia dos dados que você cadastra ou importa; ela não está ligada à sua conta na corretora e não faz compras ou vendas. Ativos em dólar são convertidos pela cotação do dólar (USDBRL). Cotações da B3 têm atraso de cerca de 15 minutos. Só você enxerga a sua carteira.</p>
      </div>
    </section>
  )
}
