interface Props {
  cnn: number | null
  svm: number | null
  ensemble: number
}

function ScoreBar({ label, value, weight, color }: { label: string; value: number | null; weight: string; color: string }) {
  const pct = value != null ? Math.round(value * 100) : 50
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
        <div>
          <span style={{ fontWeight: 500 }}>{label}</span>
          <span style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginLeft: 8 }}>{weight}</span>
        </div>
        <span style={{ color, fontWeight: 500 }}>
          {value != null ? `${pct}%` : 'N/A'}
        </span>
      </div>
      <div style={{ height: 8, borderRadius: 99, background: 'var(--color-background-secondary)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 99, transition: 'width 0.6s' }} />
      </div>
    </div>
  )
}

export default function ModelScoreBreakdown({ cnn, svm, ensemble }: Props) {
  return (
    <div>
      <ScoreBar label="CNN" value={cnn} weight="60% weight — spectrogram analysis" color="#534AB7" />
      <ScoreBar label="SVM" value={svm} weight="40% weight — MFCC vectors" color="#D85A30" />
      <div style={{ height: 0.5, background: 'var(--color-border-tertiary)', margin: '8px 0 16px' }} />
      <ScoreBar label="Ensemble" value={ensemble} weight="weighted combination" color="#1D9E75" />
      <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 8 }}>
        Scores above 50% indicate AI-generated. Ensemble threshold: 50%.
      </div>
    </div>
  )
}
