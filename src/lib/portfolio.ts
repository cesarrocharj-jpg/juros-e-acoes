// Carteira: leitura de arquivos (CSV/Excel da B3 e de corretoras) e cálculo de patrimônio.
export type Cell = string | number | boolean | Date | null | undefined
export type Row = Cell[]

export type ImportItem =
  | { kind: 'market'; symbol: string; qty: number; avgPrice: number | null }
  | { kind: 'fixed'; name: string; currentValue: number }
export type ImportResult = { items: ImportItem[]; ignored: number; problems: string[] }

const norm = (v: Cell) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function parseNum(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  let s = v.replace(/R\$|US\$|\$|\s/g, '')
  if (!s || s === '-') return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

// PETR4, HGLG11, AAPL34, IVVB11; a variante fracionária (PETR4F) vira o ativo normal
export function tickerOf(v: Cell): string | null {
  const t = String(v ?? '').trim().toUpperCase()
  const m = /^([A-Z]{4}\d{1,2})F?$/.exec(t)
  return m ? m[1] : null
}
function tickerFromProduct(v: Cell): string | null {
  const head = String(v ?? '').split(/\s+-\s+/)[0]
  return tickerOf(head)
}

const COLS = {
  code: ['codigo de negociacao', 'codigo', 'ticker', 'simbolo', 'ativo'],
  product: ['produto', 'descricao', 'nome'],
  qty: ['quantidade', 'qtd', 'qtde', 'quantidade total', 'quantidade disponivel'],
  avg: ['preco medio', 'preco unitario', 'preco de compra', 'custo medio'],
  value: ['valor atualizado', 'valor bruto', 'valor liquido', 'valor de mercado', 'saldo'],
}

export function parseRows(rows: Row[]): ImportResult {
  const problems: string[] = []
  let hi = rows.findIndex((r) => {
    const h = r.map(norm)
    return h.some((x) => COLS.code.includes(x) || COLS.product.includes(x)) && h.some((x) => COLS.qty.includes(x) || COLS.value.includes(x))
  })
  if (hi < 0) return { items: [], ignored: 0, problems: ['Não encontrei as colunas do arquivo (precisa ter ao menos Código ou Produto, e Quantidade ou Valor).'] }
  const head = rows[hi].map(norm)
  const find = (names: string[]) => head.findIndex((h) => names.includes(h))
  const ic = find(COLS.code), ip = find(COLS.product), iq = find(COLS.qty), ia = find(COLS.avg), iv = find(COLS.value)

  const market = new Map<string, { qty: number; cost: number; costQty: number }>()
  const fixed = new Map<string, number>()
  let ignored = 0
  for (const r of rows.slice(hi + 1)) {
    if (!r.some((c) => String(c ?? '').trim())) continue
    const sym = (ic >= 0 ? tickerOf(r[ic]) : null) ?? (ip >= 0 ? tickerFromProduct(r[ip]) : null)
    const qty = iq >= 0 ? parseNum(r[iq]) : null
    if (sym && qty != null && qty > 0) {
      const price = ia >= 0 ? parseNum(r[ia]) : null
      const cur = market.get(sym) ?? { qty: 0, cost: 0, costQty: 0 }
      cur.qty += qty
      if (price != null && price > 0) { cur.cost += price * qty; cur.costQty += qty }
      market.set(sym, cur)
      continue
    }
    const name = String(r[ip >= 0 ? ip : ic] ?? '').trim()
    const val = iv >= 0 ? parseNum(r[iv]) : null
    if (!sym && name && val != null && val > 0) {
      fixed.set(name.slice(0, 80), (fixed.get(name.slice(0, 80)) ?? 0) + val)
      continue
    }
    ignored++
  }
  const items: ImportItem[] = []
  for (const [symbol, v] of market) items.push({ kind: 'market', symbol, qty: v.qty, avgPrice: v.costQty > 0 ? v.cost / v.costQty : null })
  for (const [name, currentValue] of fixed) items.push({ kind: 'fixed', name, currentValue })
  if (!items.length) problems.push('Nenhum ativo reconhecido no arquivo.')
  return { items, ignored, problems }
}

// CSV simples, com ; ou , e aspas
export function parseCsv(text: string): Row[] {
  const t = text.replace(/^\uFEFF/, '')
  const first = t.split(/\r?\n/, 1)[0] ?? ''
  const sep = (first.match(/;/g) ?? []).length >= (first.match(/,/g) ?? []).length ? ';' : ','
  const rows: Row[] = []
  let row: string[] = [], cur = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === sep) { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cur); rows.push(row); row = []; cur = ''
    } else cur += c
  }
  if (cur || row.length) { row.push(cur); rows.push(row) }
  return rows
}

export type Position =
  | { id: string; kind: 'market'; symbol: string; qty: number; avg_price: number | null; currency: 'BRL' | 'USD' }
  | { id: string; kind: 'fixed'; name: string; invested: number | null; current_value: number; currency: 'BRL' }

export const currencyOf = (symbol: string): 'BRL' | 'USD' => (symbol.endsWith('.SA') ? 'BRL' : 'USD')

export type Line = {
  id: string; label: string; group: 'Brasil' | 'Exterior' | 'Renda fixa'; qty: number | null
  avg: number | null; price: number | null; value: number | null; cost: number | null; currency: 'BRL' | 'USD'
}
// Converte tudo para reais (fx = dólar em reais; sem fx, ativos em dólar ficam fora do total)
export function summarize(lines: Line[], fx: number | null) {
  const toBrl = (v: number, c: 'BRL' | 'USD') => (c === 'BRL' ? v : fx != null ? v * fx : null)
  let total = 0, cost = 0, gain = 0, missing = 0
  const groups: Record<string, number> = {}
  for (const l of lines) {
    if (l.value == null) { missing++; continue }
    const v = toBrl(l.value, l.currency)
    if (v == null) { missing++; continue }
    total += v
    groups[l.group] = (groups[l.group] ?? 0) + v
    if (l.cost != null) {
      const c = toBrl(l.cost, l.currency)
      if (c != null) { cost += c; gain += v - c }
    }
  }
  return { total, cost, gain, gainPct: cost > 0 ? gain / cost : null, groups, missing }
}
