export type Serie = { pts: [number, number][]; color: string; dash?: boolean }

export function LineChart({ series, zero, yfmt, xfmt }: { series: Serie[]; zero?: boolean; yfmt: (v: number) => string; xfmt: (v: number) => string }) {
  const W = 800, H = 300, L = 62, R = 12, T = 12, B = 26
  const xs = series.flatMap((s) => s.pts.map((p) => p[0]))
  const ys = series.flatMap((s) => s.pts.map((p) => p[1]))
  if (!xs.length) return <p className="text-sm text-slate-400">Sem dados.</p>
  const x0 = Math.min(...xs), x1 = Math.max(...xs)
  let y0 = zero ? 0 : Math.min(...ys), y1 = Math.max(...ys)
  if (y0 === y1) { y0 -= 1; y1 += 1 }
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R)
  const Y = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B)
  const ticks = [0, 1, 2, 3, 4]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[240px] w-full md:h-[300px]" role="img">
      {ticks.map((i) => {
        const v = y0 + ((y1 - y0) * i) / 4
        return (
          <g key={`y${i}`}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="#23304a" />
            <text x={L - 6} y={Y(v) + 4} textAnchor="end" fill="#8a98b4" fontSize="11">{yfmt(v)}</text>
          </g>
        )
      })}
      {ticks.map((i) => {
        const v = x0 + ((x1 - x0) * i) / 4
        return <text key={`x${i}`} x={X(v)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} fill="#8a98b4" fontSize="11">{xfmt(v)}</text>
      })}
      {series.map((s, k) => (
        <path key={k} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? '5 4' : undefined}
          d={s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('')} />
      ))}
    </svg>
  )
}

export function Spark({ points, cls }: { points: [number, number][]; cls: 'up' | 'down' | 'flat' }) {
  if (points.length < 2) return null
  const v = points.map((p) => p[1]), mn = Math.min(...v), mx = Math.max(...v)
  const d = v.map((y, i) => `${i ? 'L' : 'M'}${((i / (v.length - 1)) * 100).toFixed(1)} ${(44 - ((y - mn) / (mx - mn || 1)) * 40).toFixed(1)}`).join('')
  const col = cls === 'up' ? '#2ecc8f' : cls === 'down' ? '#ff5d6c' : '#f2b64b'
  return (
    <svg viewBox="0 0 100 46" preserveAspectRatio="none" className="mt-1.5 h-[46px] w-full">
      <path d={d} fill="none" stroke={col} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
