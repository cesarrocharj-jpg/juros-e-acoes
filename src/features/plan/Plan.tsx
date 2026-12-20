import { useEffect, useMemo, useState } from 'react'
import { PLAN_DEFAULT, runScenarios, type PlanParams } from '../../lib/plan'
import { brl0, money } from '../../lib/format'
import { LineChart } from '../../components/LineChart'

const fields: [keyof PlanParams, string, string?][] = [
  ['monthly', 'Quanto posso investir por mês (R$)'],
  ['monthlyIncrease', 'Reajuste anual do aporte (%)', 'Ex.: 10 para aumentar o aporte 10% a cada ano'],
  ['expenses', 'Meu gasto mensal (R$)', 'Opcional. Se preencher, o plano começa montando a reserva de emergência'],
  ['reserveMonths', 'Meses de gasto na reserva', 'Costuma-se usar de 6 a 12 meses'],
  ['stockShare', 'Parte do aporte para ações/ETFs (%)', 'O resto vai para renda fixa. Comece por um ETF de índice'],
  ['fixedReturn', 'Rendimento líquido da renda fixa (% ao ano)', 'Já descontado o imposto. Hoje, em torno de 11%'],
  ['stockReturn', 'Retorno esperado das ações (% ao ano)', 'Cenário base. Os outros dois variam 2 pontos para baixo e para cima'],
  ['inflation', 'Inflação anual (%)'],
  ['years', 'Prazo (anos)'],
]
const kfmt = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} mi` : `${(v / 1e3).toFixed(0)} mil`)

export function Plan() {
  const [p, setP] = useState<PlanParams>(() => {
    try { return { ...PLAN_DEFAULT, ...JSON.parse(localStorage.getItem('plan') ?? '{}') } } catch { return PLAN_DEFAULT }
  })
  useEffect(() => { try { localStorage.setItem('plan', JSON.stringify(p)) } catch { /* ignore */ } }, [p])

  const safe = useMemo<PlanParams>(() => ({
    ...p,
    years: Math.min(60, Math.max(1, Math.round(p.years) || 1)),
    stockShare: Math.min(100, Math.max(0, p.stockShare || 0)),
    monthly: Math.max(0, p.monthly || 0), expenses: Math.max(0, p.expenses || 0), reserveMonths: Math.max(0, p.reserveMonths || 0),
    monthlyIncrease: Math.max(0, p.monthlyIncrease || 0),
    fixedReturn: p.fixedReturn || 0, stockReturn: p.stockReturn || 0, inflation: p.inflation || 0,
  }), [p])
  const sc = useMemo(() => runScenarios(safe), [safe])
  const base = sc[1]
  const f = base.final
  const gain = f.total - f.invested
  const toStocks = (safe.monthly * safe.stockShare) / 100
  const marks = [1, 5, 10, 20, 30].filter((y) => y <= safe.years)
  if (!marks.includes(safe.years)) marks.push(safe.years)
  const atYear = (s: (typeof sc)[number], y: number) => s.series[Math.min(s.series.length - 1, y * 12)]
  const pctInvested = f.total > 0 ? Math.round((f.invested / f.total) * 100) : 0

  const kpis: [string, string, string?][] = [
    ['Patrimônio final (cenário base)', brl0(f.total)],
    ['Em valores de hoje', brl0(f.real), 'descontada a inflação'],
    ['Você depositou', brl0(f.invested), `${pctInvested}% do total`],
    ['Juros sobre juros', brl0(gain), `${100 - pctInvested}% do total`],
  ]

  return (
    <section className="grid items-start gap-4 md:grid-cols-[320px_1fr]">
      <form className="panel" onSubmit={(e) => e.preventDefault()}>
        <h2 className="mb-2.5 text-base font-semibold">Meu plano de aportes</h2>
        {fields.map(([k, label, hint]) => (
          <label key={k} className="mb-2.5 block text-[13px] text-slate-400">{label}
            <input className="input mt-1" type="number" step="any" min={k === 'stockReturn' || k === 'fixedReturn' ? undefined : 0}
              value={Number.isFinite(p[k]) ? p[k] : ''} onChange={(e) => setP((o) => ({ ...o, [k]: parseFloat(e.target.value) }))} />
            {hint && <span className="mt-0.5 block text-[11px] text-slate-500">{hint}</span>}
          </label>
        ))}
        <button type="button" className="btn-ghost w-full" onClick={() => setP(PLAN_DEFAULT)}>Voltar ao padrão (R$ 300 por mês)</button>
      </form>

      <div>
        <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
          {kpis.map(([t, v, sub]) => (
            <div key={t} className="panel"><span className="text-xs text-slate-400">{t}</span><b className="block text-xl">{v}</b>{sub && <span className="text-xs text-slate-400">{sub}</span>}</div>
          ))}
        </div>

        <div className="panel mb-4">
          <h2 className="mb-2 text-base font-semibold">Como dividir {money(safe.monthly)} por mês</h2>
          {base.reserveTarget > 0 && (
            <p className="mb-2 text-sm">
              <b>Fase 1, reserva de emergência:</b> todo o aporte vai para o Tesouro Selic até juntar <b>{brl0(base.reserveTarget)}</b>
              {base.reserveDone ? <>, o que leva cerca de <b>{base.reserveDone} {base.reserveDone === 1 ? 'mês' : 'meses'}</b></> : ' (não é atingida no prazo)'}.
            </p>
          )}
          <p className="text-sm">
            {base.reserveTarget > 0 ? <b>Fase 2: </b> : null}
            <b>{money(safe.monthly - toStocks)}</b> em renda fixa (Tesouro Selic, IPCA+ ou CDB que pague 100% do CDI) e <b>{money(toStocks)}</b> em ações ou ETFs de índice (como VOO ou IVVB11), reinvestindo os dividendos.
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-300">
            <li>Abra conta numa corretora regulada (CPF, selfie e comprovante de endereço).</li>
            <li>Todo mês, no mesmo dia, mande o aporte por Pix para a corretora.</li>
            <li>Compre os ativos da divisão acima. Não resgate: o composto só funciona se o dinheiro ficar.</li>
            <li>Quando a reserva estiver pronta, mantenha a divisão e reinvista os dividendos.</li>
          </ol>
        </div>

        <div className="panel mb-4">
          <h2 className="mb-2.5 text-base font-semibold">Crescimento do patrimônio em 3 cenários</h2>
          <LineChart zero yfmt={kfmt} xfmt={(v) => `${(v / 12).toFixed(0)} a`}
            series={[
              ...sc.map((s) => ({ pts: s.series.map((x) => [x.m, x.total] as [number, number]), color: s.color })),
              { pts: base.series.map((x) => [x.m, x.invested] as [number, number]), color: '#7b8aa8', dash: true },
            ]} />
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-400">
            {sc.map((s) => <span key={s.key}><i className="mr-1.5 inline-block size-2.5 rounded-sm" style={{ background: s.color }} />{s.label} (ações {(safe.stockReturn + s.delta).toFixed(0)}% ao ano)</span>)}
            <span><i className="mr-1.5 inline-block size-2.5 rounded-sm bg-slate-500" />Total depositado</span>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-700/60" title="Parte do patrimônio final que é depósito e parte que é juros">
            <div className="h-full bg-slate-500" style={{ width: `${pctInvested}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-400">Barra: {pctInvested}% do patrimônio final são seus depósitos, {100 - pctInvested}% são juros (cenário base).</p>
        </div>

        <div className="panel">
          <h2 className="mb-2 text-base font-semibold">Quanto você teria</h2>
          <div className="overflow-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead><tr className="text-slate-400">
                <th className="px-2.5 py-1.5 text-left">Prazo</th><th className="px-2.5 py-1.5 text-right">Depositado</th>
                {sc.map((s) => <th key={s.key} className="px-2.5 py-1.5 text-right">{s.label}</th>)}
                <th className="px-2.5 py-1.5 text-right">Base, valores de hoje</th>
              </tr></thead>
              <tbody>
                {marks.map((y) => (
                  <tr key={y} className="border-t border-slate-700/60">
                    <td className="px-2.5 py-1.5">{y} {y === 1 ? 'ano' : 'anos'}</td>
                    <td className="px-2.5 py-1.5 text-right">{brl0(atYear(base, y).invested)}</td>
                    {sc.map((s) => <td key={s.key} className="px-2.5 py-1.5 text-right">{brl0(atYear(s, y).total)}</td>)}
                    <td className="px-2.5 py-1.5 text-right">{brl0(atYear(base, y).real)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">Simulação educativa com taxas constantes e aportes no fim de cada mês, sem previsão de resultado. Os retornos são líquidos e informados por você; a renda fixa de hoje depende da Selic, que pode cair, e a bolsa pode ficar anos em queda. Não é recomendação de investimento: avalie seu perfil e, se precisar, consulte um profissional habilitado.</p>
      </div>
    </section>
  )
}
