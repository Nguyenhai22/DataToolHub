import type { Pareto } from '../../types'

export default function ParetoChart({ data }: { data: Pareto }) {
  const W = 640, H = 270, L = 48, R = 44, T = 16, B = 62
  const iw = W - L - R, ih = H - T - B
  const max = Math.max(...data.bars, 1)
  const bw = iw / data.bars.length
  const y = (v: number) => T + ih - (v / max) * ih
  const y2 = (p: number) => T + ih - (p / 100) * ih
  const pts = data.line.map((p, i) => `${L + bw * i + bw / 2},${y2(p)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Biểu đồ Pareto">
      {[0, 25, 50, 75, 100].map((p) => (
        <g key={p}><line x1={L} x2={W - R} y1={y2(p)} y2={y2(p)} stroke="#2b2a5c" strokeDasharray={p === 80 ? '' : '2 4'} /><text x={W - R + 6} y={y2(p) + 4} fontSize="10" fill="#9d9acb">{p}%</text></g>
      ))}
      <line x1={L} x2={W - R} y1={y2(80)} y2={y2(80)} stroke="#ffb547" strokeDasharray="5 4" />
      {[0, 0.5, 1].map((t) => <text key={t} x={L - 6} y={y(max * t) + 4} fontSize="10" textAnchor="end" fill="#9d9acb">{Math.round(max * t)}</text>)}
      {data.bars.map((b, i) => (
        <g key={i}>
          <rect x={L + bw * i + bw * 0.14} y={y(b)} width={bw * 0.72} height={T + ih - y(b)} rx="3" fill={data.line[i] <= 80 || (i > 0 && data.line[i - 1] < 80) ? '#8b5cff' : '#4a3d99'} />
          <text transform={`translate(${L + bw * i + bw / 2} ${H - B + 12}) rotate(-28)`} fontSize="10" textAnchor="end" fill="#c9c6f2">{data.labels[i].length > 16 ? data.labels[i].slice(0, 15) + '…' : data.labels[i]}</text>
        </g>
      ))}
      <polyline points={pts} fill="none" stroke="#ffb547" strokeWidth="2" />
      {data.line.map((p, i) => <circle key={i} cx={L + bw * i + bw / 2} cy={y2(p)} r="3" fill="#ffb547" />)}
    </svg>
  )
}
