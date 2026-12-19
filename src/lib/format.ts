export const money = (v: number, cur = 'BRL') => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cur }).format(v)
export const brl0 = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)
export const pct = (v: number, d = 2) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(d).replace('.', ',')}%`
