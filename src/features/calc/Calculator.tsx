import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { simulate, solveMonthly, yearsToGoal, type CalcParams } from '../../lib/calc'
import { brl0, money } from '../../lib/format'
import { LineChart } from '../../components/LineChart'

const DEFAULT: CalcParams = {
  initial: 10000, monthly: 1000, annualContribIncrease: 0, annualReturn: 8, dividendYield: 5, reinvest: true,
  years: 20, inflation: 4.5, taxRate: 15, goal: 1000000, goalReal: true,
}
type Saved = { id: string; name: string; params: CalcParams }
const num: [keyof CalcParams, string, number?][] = [
  ['initial', 'Valor inicial (R$)'], ['monthly', 'Aporte mensal (R$)'], ['annualContribIncrease', 'Reajuste anual do aporte (%)'],
  ['annualReturn', 'Valorização anual esperada, sem dividendos (%)'], ['dividendYield', 'Dividend yield anual (%)'],
]
const num2: [keyof CalcParams, string][] = [['years', 'Prazo (anos)'], ['inflation', 'Inflação anual (%)'], ['taxRate', 'Imposto sobre o ganho de capital (%)']]

export function Calculator({ userId, seed }: { userId: string; seed: Partial<CalcParams> | null }) {
  const [p, setP] = useState<CalcParams>(() => {
    try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem('calc') ?? '{}'), ...seed } } catch { return { ...DEFAULT, ...seed } }
  })
  const [saved, setSaved] = useState<Saved[]>([])
  const [name, setName] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => { try { localStorage.setItem('calc', JSON.stringify(p)) } catch { /* ignore */ } }, [p])
  const load = async () => {
    const { data } = await supabase.from('simulations').select('id,name,params').order('created_at', { ascending: false })
    setSaved((data as Saved[]) ?? [])
  }
  useEffect(() => { void load() }, [])

  const safe = useMemo(() => ({
    ...p, years: Math.min(60, Math.max(1, Math.round(p.years) || 1)), taxRate: Math.min(100, Math.max(0, p.taxRate)),
  }), [p])
  const { series, final: f } = useMemo(() => simulate(safe), [safe])
  const need = useMemo(() => (safe.goal > 0 ? solveMonthly(safe, safe.goal, safe.goalReal) : 0), [safe])
  const yrsTo = useMemo(() => (safe.goal > 0 ? yearsToGoal(safe, safe.goal, safe.goalReal) : null), [safe])
  const set = (k: keyof CalcParams, v: number | boolean) => setP((o) => ({ ...o, [k]: v }))
  const gain = f.net - f.invested

  async function save() {
    setErr('')
    if (!name.trim()) return setErr('Dê um nome para a simulação.')
    const { error } = await supabase.from('simulations').insert({ user_id: userId, name: name.trim().slice(0, 80), params: p })
    if (error) return setErr('Não foi possível salvar.')
    setName(''); void load()
  }
  async function del(id: string) { await supabase.from('simulations').delete().eq('id', id); void load() }

  const kpis: [string, string, string?][] = [
    ['Patrimônio líquido final', brl0(f.net), 'após imposto'],
    ['Em valores de hoje', brl0(f.real), 'descontada a inflação'],
    ['Total investido', brl0(f.invested)],
    ['Ganho líquido', brl0(gain), `${f.invested ? ((gain / f.invested) * 100).toFixed(0) : 0}% sobre o investido`],
    ...(p.reinvest ? [] : ([['Dividendos recebidos', brl0(f.dividends), 'não reinvestidos']] as [string, string, string][])),
    ['Imposto estimado', brl0(f.tax)],
  ]
  const field = (k: keyof CalcParams, label: string) => (
    <label key={k} className="mb-2.5 block text-[13px] text-slate-400">{label}
      <input className="input mt-1" type="number" step="any" min={k === 'annualReturn' ? undefined : 0} value={Number.isFinite(p[k] as number) ? (p[k] as number) : ''}
        onChange={(e) => set(k, parseFloat(e.target.value))} />
    </label>
  )

  return (
    <section className="grid items-start gap-4 md:grid-cols-[320px_1fr]">
      <div>
        <form className="panel mb-4" onSubmit={(e) => e.preventDefault()}>
          <h2 className="mb-2.5 text-base font-semibold">Parâmetros</h2>
          {num.map(([k, l]) => field(k, l))}
          <label className="mb-2.5 flex items-center gap-2 text-sm"><input type="checkbox" checked={p.reinvest} onChange={(e) => set('reinvest', e.target.checked)} /> Reinvestir dividendos</label>
          {num2.map(([k, l]) => field(k, l))}
          <hr className="my-3.5 border-slate-700/60" />
          <h2 className="mb-2.5 text-base font-semibold">Meta de patrimônio</h2>
          {field('goal', 'Quero chegar a (R$)')}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.goalReal} onChange={(e) => set('goalReal', e.target.checked)} /> Meta em valores de hoje (descontando inflação)</label>
        </form>
        <div className="panel">
          <h2 className="mb-2.5 text-base font-semibold">Simulações salvas</h2>
          <div className="flex gap-2">
            <input className="input" placeholder="Nome (ex.: Aposentadoria)" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" onClick={() => void save()}>Salvar</button>
          </div>
          {err && <p className="mt-2 text-sm text-red-400">{err}</p>}
          <ul className="mt-3 space-y-1.5">
            {saved.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                <button className="truncate text-left text-blue-400 hover:underline" onClick={() => setP({ ...DEFAULT, ...s.params })}>{s.name}</button>
                <button className="text-xs text-slate-400 hover:text-red-400" onClick={() => void del(s.id)}>excluir</button>
              </li>
            ))}
            {!saved.length && <li className="text-sm text-slate-400">Nenhuma ainda.</li>}
          </ul>
        </div>
      </div>

      <div>
        <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          {kpis.map(([t, v, sub]) => (
            <div key={t} className="panel"><span className="text-xs text-slate-400">{t}</span><b className="block text-xl">{v}</b>{sub && <span className="text-xs text-slate-400">{sub}</span>}</div>
          ))}
        </div>
        <div className="panel mb-4">
          <h2 className="mb-2.5 text-base font-semibold">Evolução do patrimônio</h2>
          <LineChart zero
            series={[
              { pts: series.map((s) => [s.m, s.net]), color: '#4c8dff' },
              { pts: series.map((s) => [s.m, s.real]), color: '#2ecc8f' },
              { pts: series.map((s) => [s.m, s.invested]), color: '#7b8aa8', dash: true },
            ]}
            yfmt={(v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} mi` : `${(v / 1e3).toFixed(0)} mil`)}
            xfmt={(v) => `${(v / 12).toFixed(0)} a`} />
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
            <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-blue-500" />Patrimônio líquido</span>
            <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-emerald-400" />Em valores de hoje</span>
            <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-slate-500" />Total investido</span>
          </div>
        </div>
        <div className="panel mb-4">
          <h2 className="mb-2 text-base font-semibold">Meta de patrimônio</h2>
          {safe.goal > 0 ? (
            <>
              <p>Para chegar a <b>{brl0(safe.goal)}</b> ({safe.goalReal ? 'em valores de hoje' : 'valores nominais'}) em <b>{safe.years} anos</b>, aporte cerca de <b>{money(need)}</b> por mês{safe.monthly ? ` (hoje: ${money(safe.monthly)})` : ''}.</p>
              <p className="mt-1.5">{yrsTo == null ? 'Com os aportes atuais, a meta não é atingida em 100 anos.' : <>Com os aportes atuais, você atinge a meta em <b>{yrsTo.toFixed(1).replace('.', ',')} anos</b>.</>}</p>
            </>
          ) : <p className="text-sm text-slate-400">Informe um valor de meta.</p>}
        </div>
        <div className="panel">
          <h2 className="mb-2 text-base font-semibold">Ano a ano</h2>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead><tr className="text-slate-400">{['Ano', 'Investido', 'Patrimônio bruto', 'Líquido', 'Valores de hoje'].map((h, i) => <th key={h} className={`sticky top-0 bg-[#121b2e] px-2.5 py-1.5 ${i ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
              <tbody>
                {series.filter((s) => s.m > 0 && s.m % 12 === 0).map((s) => (
                  <tr key={s.m} className="border-t border-slate-700/60">
                    <td className="px-2.5 py-1.5">{s.m / 12}</td>
                    {[s.invested, s.balance, s.net, s.real].map((v, i) => <td key={i} className="px-2.5 py-1.5 text-right">{brl0(v)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">Simulação com taxas constantes e aportes no fim de cada mês. Retornos passados não garantem retornos futuros. O imposto é aplicado sobre todo o ganho no resgate; a regra real depende do ativo (por exemplo, vendas de ações até R$ 20 mil por mês são isentas no Brasil). Ajuste a alíquota ao seu caso.</p>
      </div>
    </section>
  )
}
