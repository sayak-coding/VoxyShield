import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

interface Props {
  data: Array<{ coeff: number; weight: number }>
}

export default function MFCCImportanceChart({ data }: Props) {
  const chartData = data.map(d => ({
    name: `C${d.coeff}`,
    weight: Math.round(d.weight * 100 * 100) / 100,
  }))

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 4, left: -20 }}>
        <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={1} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip
          formatter={(v: number) => [`${v}%`, 'Importance']}
          contentStyle={{
            background: 'var(--color-background-primary)',
            border: '0.5px solid var(--color-border-secondary)',
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Bar dataKey="weight" radius={[3, 3, 0, 0]}>
          {chartData.map((_, i) => (
            <Cell key={i} fill={`hsl(${220 + i * 4}, 60%, 55%)`} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
