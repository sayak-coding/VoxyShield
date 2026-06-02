interface ShapFeature { name: string; value: number }

export default function ShapPanel({ data }: { data: ShapFeature[] }) {
  if (!data?.length) return null

  const maxAbs = Math.max(...data.map(d => Math.abs(d.value))) || 1

  return (
    <div>
      {data.slice(0, 20).map((feat, i) => {
        const pct = Math.abs(feat.value) / maxAbs * 100
        const positive = feat.value > 0
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <div style={{
              fontSize: 12, color: 'var(--color-text-secondary)',
              width: 180, flexShrink: 0, overflow: 'hidden',
              textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              textAlign: 'right',
            }}>
              {feat.name}
            </div>
            <div style={{ flex: 1, height: 18, position: 'relative', display: 'flex', alignItems: 'center' }}>
              {/* Center line */}
              <div style={{
                position: 'absolute', left: '50%', top: 0, bottom: 0,
                width: 1, background: 'var(--color-border-tertiary)',
              }} />
              {/* Bar */}
              <div style={{
                position: 'absolute',
                left: positive ? '50%' : `calc(50% - ${pct / 2}%)`,
                width: `${pct / 2}%`,
                height: '100%',
                background: positive ? 'var(--color-text-danger)' : 'var(--color-text-success)',
                opacity: 0.7,
                borderRadius: positive ? '0 3px 3px 0' : '3px 0 0 3px',
              }} />
            </div>
            <div style={{
              fontSize: 12, fontWeight: 500, width: 60, flexShrink: 0,
              color: positive ? 'var(--color-text-danger)' : 'var(--color-text-success)',
            }}>
              {feat.value > 0 ? '+' : ''}{feat.value.toFixed(4)}
            </div>
          </div>
        )
      })}
      <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 12 }}>
        Red bars push toward AI-generated. Green bars push toward human.
      </div>
    </div>
  )
}
