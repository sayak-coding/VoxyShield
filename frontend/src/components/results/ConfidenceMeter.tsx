// ── ConfidenceMeter ───────────────────────────────────────────
export function ConfidenceMeter({ value, label }: { value: number; label: string }) {
  const pct = Math.round(value * 100)
  const isAI = label === 'ai_generated'
  const color = isAI ? 'var(--color-text-danger)' : 'var(--color-text-success)'
  const bg = isAI ? 'var(--color-background-danger)' : 'var(--color-background-success)'

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 8 }}>
        <span style={{ color: 'var(--color-text-secondary)' }}>Confidence</span>
        <span style={{ fontWeight: 500, color }}>{pct}%</span>
      </div>
      <div style={{ height: 10, borderRadius: 99, background: 'var(--color-background-secondary)', overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${pct}%`,
          background: color, borderRadius: 99,
          transition: 'width 0.6s ease',
        }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 6 }}>
        <span>0% (uncertain)</span>
        <span>100% (certain)</span>
      </div>
    </div>
  )
}

export default ConfidenceMeter
