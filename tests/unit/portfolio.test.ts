import { describe, expect, it } from 'vitest'
import { parseCsv, parseNum, parseRows, summarize, tickerOf, type Line } from '../../src/lib/portfolio'

describe('carteira: leitura de arquivos', () => {
  it('números no formato brasileiro', () => {
    expect(parseNum('1.234,56')).toBe(1234.56)
    expect(parseNum('R$ 12,5')).toBe(12.5)
    expect(parseNum(7)).toBe(7)
    expect(parseNum('-')).toBeNull()
  })
  it('tickers, inclusive fracionário', () => {
    expect(tickerOf('petr4')).toBe('PETR4')
    expect(tickerOf('PETR4F')).toBe('PETR4')
    expect(tickerOf('HGLG11')).toBe('HGLG11')
    expect(tickerOf('Tesouro Selic 2029')).toBeNull()
  })
  it('posição da B3: produto + quantidade, soma corretoras e traz renda fixa', () => {
    const rows = [
      ['Posição em 19/12/2026'], [],
      ['Produto', 'Instituição', 'Código de Negociação', 'Quantidade', 'Valor Atualizado'],
      ['PETR4 - PETROBRAS PN', 'XP', 'PETR4', 100, 3800],
      ['PETR4 - PETROBRAS PN', 'Rico', 'PETR4F', 20, 760],
      ['Tesouro Selic 2029', 'XP', '', 1, '1.234,56'],
      ['Linha estranha', '', '', '', ''],
    ]
    const r = parseRows(rows)
    expect(r.items).toContainEqual({ kind: 'market', symbol: 'PETR4', qty: 120, avgPrice: null })
    expect(r.items).toContainEqual({ kind: 'fixed', name: 'Tesouro Selic 2029', currentValue: 1234.56 })
    expect(r.ignored).toBe(1)
  })
  it('preço médio ponderado quando o arquivo traz preço', () => {
    const r = parseRows([['Ticker', 'Quantidade', 'Preço Médio'], ['AAPL34', 10, 10], ['AAPL34', 30, 20]])
    expect(r.items[0]).toEqual({ kind: 'market', symbol: 'AAPL34', qty: 40, avgPrice: 17.5 })
  })
  it('CSV com ponto e vírgula e aspas', () => {
    const rows = parseCsv('Código;Quantidade;Preço Médio\r\n"VALE3";"50";"60,10"\r\n')
    expect(rows[1]).toEqual(['VALE3', '50', '60,10'])
    expect(parseRows(rows).items[0]).toEqual({ kind: 'market', symbol: 'VALE3', qty: 50, avgPrice: 60.1 })
  })
  it('arquivo sem colunas reconhecíveis dá aviso', () => {
    expect(parseRows([['a', 'b'], [1, 2]]).problems.length).toBe(1)
  })
})

describe('carteira: patrimônio', () => {
  const lines: Line[] = [
    { id: '1', label: 'PETR4', group: 'Brasil', qty: 100, avg: 30, price: 40, value: 4000, cost: 3000, currency: 'BRL' },
    { id: '2', label: 'VOO', group: 'Exterior', qty: 2, avg: 500, price: 600, value: 1200, cost: 1000, currency: 'USD' },
    { id: '3', label: 'Tesouro', group: 'Renda fixa', qty: null, avg: null, price: null, value: 1000, cost: null, currency: 'BRL' },
  ]
  it('converte dólar e calcula lucro', () => {
    const s = summarize(lines, 5)
    expect(s.total).toBe(4000 + 6000 + 1000)
    expect(s.cost).toBe(3000 + 5000)
    expect(s.gain).toBe(1000 + 1000)
    expect(s.gainPct).toBeCloseTo(0.25, 6)
  })
  it('sem câmbio, ativos em dólar ficam fora e são contados', () => {
    const s = summarize(lines, null)
    expect(s.total).toBe(5000)
    expect(s.missing).toBe(1)
  })
})
