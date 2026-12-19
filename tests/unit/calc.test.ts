import { describe, expect, it } from 'vitest'
import { simulate, solveMonthly, trend, yearsToGoal } from '../../src/lib/calc'

describe('calculadora', () => {
  it('juros compostos simples', () => {
    expect(simulate({ initial: 1000, annualReturn: 12, years: 1 }).final.balance).toBeCloseTo(1120, 2)
  })
  it('aportes mensais batem com a fórmula de anuidade', () => {
    const i = 0.01
    const fv = (500 * (Math.pow(1 + i, 120) - 1)) / i
    const rate = (Math.pow(1.01, 12) - 1) * 100
    expect(simulate({ monthly: 500, annualReturn: rate, years: 10 }).final.balance).toBeCloseTo(fv, 0)
  })
  it('imposto só sobre o ganho', () => {
    const r = simulate({ initial: 1000, annualReturn: 12, years: 1, taxRate: 15 }).final
    expect(r.tax).toBeCloseTo(18, 2)
    expect(r.net).toBeCloseTo(1102, 2)
  })
  it('desconta a inflação', () => {
    expect(simulate({ initial: 1000, annualReturn: 12, years: 1, inflation: 5 }).final.real).toBeCloseTo(1120 / 1.05, 2)
  })
  it('dividendos reinvestidos rendem mais', () => {
    const base = { initial: 1000, annualReturn: 8, dividendYield: 6, years: 10 }
    const a = simulate({ ...base, reinvest: true }).final
    const b = simulate({ ...base, reinvest: false }).final
    expect(a.net).toBeGreaterThan(b.net)
    expect(b.dividends).toBeGreaterThan(0)
  })
  it('meta: aporte encontrado atinge o alvo (nominal e real)', () => {
    const o = { initial: 5000, annualReturn: 10, years: 15, inflation: 4, taxRate: 15, dividendYield: 4, reinvest: true }
    const m = solveMonthly(o, 1_000_000, false)
    expect(simulate({ ...o, monthly: m }).final.net).toBeCloseTo(1_000_000, -1)
    const mr = solveMonthly(o, 1_000_000, true)
    expect(mr).toBeGreaterThan(m)
    expect(simulate({ ...o, monthly: mr }).final.real).toBeCloseTo(1_000_000, -1)
    expect(yearsToGoal({ ...o, monthly: m }, 1_000_000, false)).toBeCloseTo(15, 0)
  })
  it('meta inalcançável devolve null', () => {
    expect(yearsToGoal({ initial: 0, monthly: 1, annualReturn: 0 }, 1e9, false)).toBeNull()
  })
  it('tendência', () => {
    expect(trend(Array.from({ length: 250 }, (_, k) => 100 + k)).label).toBe('Alta')
    expect(trend(Array.from({ length: 250 }, (_, k) => 400 - k)).label).toBe('Baixa')
    expect(trend([1, 2, 3]).label).toBe('Sem dados')
  })
})
