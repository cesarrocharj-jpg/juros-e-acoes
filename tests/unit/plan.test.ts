import { describe, expect, it } from 'vitest'
import { PLAN_DEFAULT, runScenarios, simulatePlan } from '../../src/lib/plan'

describe('plano de aportes', () => {
  it('100% renda fixa bate com a fórmula de anuidade', () => {
    const i = Math.pow(1.11, 1 / 12) - 1
    const fv = (300 * (Math.pow(1 + i, 120) - 1)) / i
    const r = simulatePlan({ ...PLAN_DEFAULT, stockShare: 0, years: 10 }).final
    expect(r.total).toBeCloseTo(fv, 0)
    expect(r.invested).toBe(36000)
  })
  it('divide o aporte entre renda fixa e ações', () => {
    const r = simulatePlan({ ...PLAN_DEFAULT, years: 1, fixedReturn: 0, stockReturn: 0, stockShare: 33 }).final
    expect(r.stocks).toBeCloseTo(3600 * 0.33, 6)
    expect(r.fixed).toBeCloseTo(3600 * 0.67, 6)
  })
  it('fase da reserva: tudo vai para renda fixa até o alvo', () => {
    const r = simulatePlan({ ...PLAN_DEFAULT, expenses: 1000, reserveMonths: 3, fixedReturn: 0, stockReturn: 0, years: 2 })
    expect(r.reserveTarget).toBe(3000)
    expect(r.reserveDone).toBe(10)
    expect(r.series[9].stocks).toBe(0)
    expect(r.final.stocks).toBeGreaterThan(0)
    expect(r.final.total).toBeCloseTo(7200, 6)
  })
  it('cenários: otimista > base > conservador', () => {
    const [c, b, o] = runScenarios(PLAN_DEFAULT).map((s) => s.final.total)
    expect(o).toBeGreaterThan(b)
    expect(b).toBeGreaterThan(c)
  })
  it('reajuste anual do aporte aumenta o total investido', () => {
    const a = simulatePlan({ ...PLAN_DEFAULT, years: 3 }).final.invested
    const b = simulatePlan({ ...PLAN_DEFAULT, years: 3, monthlyIncrease: 10 }).final.invested
    expect(a).toBe(10800)
    expect(b).toBeCloseTo(300 * 12 + 330 * 12 + 363 * 12, 6)
  })
})
