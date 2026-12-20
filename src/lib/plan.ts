// Plano de aportes mensais: reserva de emergência em renda fixa e, depois, divisão entre renda fixa e ações.
// Os retornos informados são líquidos, ao ano, e constantes (simulação, não previsão).
export type PlanParams = {
  monthly: number          // aporte mensal (R$)
  monthlyIncrease: number  // reajuste anual do aporte (%)
  expenses: number         // gasto mensal (R$); 0 = sem fase de reserva
  reserveMonths: number    // meses de gasto a juntar na reserva
  stockShare: number       // % do aporte que vai para ações depois da reserva
  fixedReturn: number      // rendimento líquido anual da renda fixa (%)
  stockReturn: number      // retorno anual das ações, com dividendos reinvestidos (%)
  inflation: number        // inflação anual (%)
  years: number
}
export type PlanPoint = { m: number; invested: number; fixed: number; stocks: number; total: number; real: number }

export const PLAN_DEFAULT: PlanParams = {
  monthly: 300, monthlyIncrease: 0, expenses: 0, reserveMonths: 6, stockShare: 33,
  fixedReturn: 11, stockReturn: 8, inflation: 5, years: 20,
}
export const STOCK_SCENARIOS = [
  { key: 'cons', label: 'Conservador', delta: -2, color: '#f2b64b' },
  { key: 'base', label: 'Base', delta: 0, color: '#4c8dff' },
  { key: 'opt', label: 'Otimista', delta: 2, color: '#2ecc8f' },
] as const

const monthly = (annualPct: number) => Math.pow(1 + annualPct / 100, 1 / 12) - 1

export function simulatePlan(p: PlanParams) {
  const n = Math.round(Math.min(60, Math.max(1, p.years)) * 12)
  const gF = monthly(p.fixedReturn), gS = monthly(p.stockReturn), inf = monthly(p.inflation)
  const share = Math.min(100, Math.max(0, p.stockShare)) / 100
  const target = Math.max(0, p.expenses) * Math.max(0, p.reserveMonths)
  let fixed = 0, stocks = 0, invested = 0, contrib = Math.max(0, p.monthly), reserveDone: number | null = target > 0 ? null : 0
  const pt = (m: number): PlanPoint => {
    const total = fixed + stocks
    return { m, invested, fixed, stocks, total, real: total / Math.pow(1 + inf, m) }
  }
  const series = [pt(0)]
  for (let m = 1; m <= n; m++) {
    fixed *= 1 + gF
    stocks *= 1 + gS
    if (m > 1 && (m - 1) % 12 === 0) contrib *= 1 + p.monthlyIncrease / 100
    let rest = contrib
    if (reserveDone === null) {
      const toReserve = Math.min(rest, Math.max(0, target - fixed))
      fixed += toReserve
      rest -= toReserve
      if (fixed >= target - 1e-9) reserveDone = m
    }
    fixed += rest * (1 - share)
    stocks += rest * share
    invested += contrib
    series.push(pt(m))
  }
  return { series, final: series[series.length - 1], reserveDone, reserveTarget: target }
}

export function runScenarios(p: PlanParams) {
  return STOCK_SCENARIOS.map((s) => ({ ...s, ...simulatePlan({ ...p, stockReturn: Math.max(-50, p.stockReturn + s.delta) }) }))
}
