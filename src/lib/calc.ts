export type CalcParams = {
  initial: number; monthly: number; annualContribIncrease: number
  annualReturn: number; dividendYield: number; reinvest: boolean
  years: number; inflation: number; taxRate: number
  goal: number; goalReal: boolean
}
export type Snap = { m: number; invested: number; balance: number; dividends: number; tax: number; net: number; real: number }
type SimInput = Partial<Omit<CalcParams, 'goal' | 'goalReal'>>

export function simulate(o: SimInput) {
  const { initial = 0, monthly = 0, annualReturn = 0, years = 1, inflation = 0, dividendYield = 0, reinvest = true, taxRate = 0, annualContribIncrease = 0 } = o
  const n = Math.round(years * 12)
  const g = Math.pow(1 + annualReturn / 100, 1 / 12) - 1
  const dy = Math.pow(1 + dividendYield / 100, 1 / 12) - 1
  const inf = Math.pow(1 + inflation / 100, 1 / 12) - 1
  let bal = initial, invested = initial, divPaid = 0, contrib = monthly
  const snap = (m: number): Snap => {
    const tax = (taxRate / 100) * Math.max(0, bal - invested)
    const net = bal - tax + divPaid
    return { m, invested, balance: bal, dividends: divPaid, tax, net, real: net / Math.pow(1 + inf, m) }
  }
  const series = [snap(0)]
  for (let m = 1; m <= n; m++) {
    bal *= 1 + g
    const d = bal * dy
    if (reinvest) bal += d
    else divPaid += d
    if (m > 1 && (m - 1) % 12 === 0) contrib *= 1 + annualContribIncrease / 100
    bal += contrib
    invested += contrib
    series.push(snap(m))
  }
  return { series, final: series[series.length - 1] }
}

// Quanto aportar por mês para chegar na meta (líquida, nominal ou em valores de hoje)
export function solveMonthly(o: SimInput, target: number, useReal: boolean) {
  const val = (c: number) => { const f = simulate({ ...o, monthly: c }).final; return useReal ? f.real : f.net }
  if (val(0) >= target) return 0
  let lo = 0, hi = 1000
  while (val(hi) < target && hi < 1e9) hi *= 2
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (val(mid) < target) lo = mid
    else hi = mid
  }
  return hi
}

// Em quantos anos chega na meta com os aportes atuais (null se passar de 100 anos)
export function yearsToGoal(o: SimInput, target: number, useReal: boolean) {
  const hit = simulate({ ...o, years: 100 }).series.find((p) => (useReal ? p.real : p.net) >= target)
  return hit ? hit.m / 12 : null
}

const sma = (a: number[], n: number) => (a.length >= n ? a.slice(-n).reduce((s, x) => s + x, 0) / n : null)

export type Trend = { label: 'Alta' | 'Baixa' | 'Lateral' | 'Sem dados'; cls: 'up' | 'down' | 'flat'; s50: number | null; s200: number | null; fromHigh: number | null; ret: number | null }
export function trend(closes: number[]): Trend {
  if (closes.length < 50) return { label: 'Sem dados', cls: 'flat', s50: null, s200: null, fromHigh: null, ret: null }
  const last = closes[closes.length - 1]
  const s50 = sma(closes, 50), s200 = sma(closes, 200)
  let label: Trend['label'] = 'Lateral', cls: Trend['cls'] = 'flat'
  if (s200 && s50) {
    if (last > s200 && s50 > s200) { label = 'Alta'; cls = 'up' }
    else if (last < s200 && s50 < s200) { label = 'Baixa'; cls = 'down' }
  } else if (s50) {
    if (last > s50) { label = 'Alta'; cls = 'up' }
    else { label = 'Baixa'; cls = 'down' }
  }
  return { label, cls, s50, s200, fromHigh: last / Math.max(...closes) - 1, ret: last / closes[0] - 1 }
}
