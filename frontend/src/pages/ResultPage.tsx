import { useEffect, useState } from 'react'
import { useParams, useLocation, useNavigate } from 'react-router-dom'
import { historyApi } from '@/api/client'
import type { DetectionResult } from '@/types'
import { format } from 'date-fns'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
// import html2pdf from 'html2pdf.js'
// import { useRef } from 'react'

// const reportRef = useRef<HTMLDivElement>(null)

/* ── types ─────────────────────────────────────────────────── */
interface AnalysisMetric { name: string; value: number; label?: string }
interface AnalysisSection {
  title: string; subtitle: string; badge: string; badgeColor: string
  metrics: AnalysisMetric[]
}



/* ── helpers ───────────────────────────────────────────────── */
function scoreColor(v: number) {
  if (v >= 70) return '#dc2626'   // bad (high AI marker / low naturalness)
  if (v >= 40) return '#d97706'   // warn
  return '#16a34a'                 // good
}
function labelColor(label: string) {
  if (label === 'High' || label === 'bad') return '#dc2626'
  if (label === 'Moderate' || label === 'warn') return '#d97706'
  return '#16a34a'
}

/* ── sub-components ────────────────────────────────────────── */
function MeterBar({ value, color }: { value: number; color: string }) {
  const [w, setW] = useState(0)
  useEffect(() => { const t = setTimeout(() => setW(value), 300); return () => clearTimeout(t) }, [value])
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
      <div style={{ flex: 1, height: 5, background: '#eef2ff', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: 3, background: color, width: `${w}%`, transition: 'width 1s ease .3s' }} />
      </div>
    </div>
  )
}

function AnalysisCard({ section }: { section: AnalysisSection }) {
  const badgeStyle: Record<string, React.CSSProperties> = {
    blue: { background: 'rgba(37,99,235,.08)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.15)' },
    purple: { background: 'rgba(124,58,237,.08)', color: '#6d28d9', border: '1px solid rgba(124,58,237,.15)' },
    teal: { background: 'rgba(13,148,136,.08)', color: '#0f766e', border: '1px solid rgba(13,148,136,.15)' },
    red: { background: 'rgba(220,38,38,.08)', color: '#b91c1c', border: '1px solid rgba(220,38,38,.18)' },
  }
  return (
    <div style={{ background: '#fff', border: '1px solid #e0eaff', borderRadius: 18, padding: 22, boxShadow: '0 2px 12px rgba(37,99,235,.05)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{section.title}</div>
          <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>{section.subtitle}</div>
        </div>
        <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, ...badgeStyle[section.badgeColor] }}>
          {section.badge}
        </span>
      </div>
      {section.metrics.map((m) => {
        const isTextLabel = m.label !== undefined
        const col = isTextLabel ? labelColor(m.label!) : scoreColor(m.value)
        return (
          <div key={m.name}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderBottom: '1px solid #f0f4ff' }}>
              <span style={{ fontSize: 12.5, color: '#334155', fontWeight: 500 }}>{m.name}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: col }}>
                {isTextLabel ? m.label : `${m.value}%`}
              </span>
            </div>
            <MeterBar value={m.value} color={col} />
          </div>
        )
      })}
    </div>
  )
}

function AnimatedNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    let v = 0
    const step = target / 35
    const id = setInterval(() => {
      v = Math.min(v + step, target)
      setVal(Math.round(v))
      if (v >= target) clearInterval(id)
    }, 18)
    return () => clearInterval(id)
  }, [target])
  return <>{val}{suffix}</>
}

function Toast({ message, color, bg, border, onDone }: {
  message: string; color: string; bg: string; border: string; onDone: () => void
}) {
  useEffect(() => { const t = setTimeout(onDone, 3000); return () => clearTimeout(t) }, [])
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', background: bg, border: `1px solid ${border}`, borderRadius: 12, marginBottom: 14, fontSize: 13, color, fontWeight: 500, animation: 'vr-fadeUp .3s ease' }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
      {message}
    </div>
  )
}

function labelFromValue(v: number): string {
  return v >= 70 ? 'High' : v >= 40 ? 'Moderate' : 'Low'
}



/* ── main component ────────────────────────────────────────── */
export default function ResultPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const [result, setResult] = useState<DetectionResult | null>((location.state as any)?.result ?? null)
  const [loading, setLoading] = useState(!result)
  const [error, setError] = useState('')
  const [animated, setAnimated] = useState(false)
  const [toast, setToast] = useState<null | { message: string; color: string; bg: string; border: string }>(null)

  async function handleShare() {
  const shareUrl = `${window.location.origin}/result/${result?.id}`
  

  try {
    await navigator.clipboard.writeText(shareUrl)
    showToast('share')
  } catch (err) {
    alert('Failed to copy link')
  }
}

function handlePrintPDF() {
  window.print()
}
// function handleExportPDF() {
//   if (!reportRef.current) return

//   html2pdf()
//     .from(reportRef.current)
//     .set({
//       margin: 10,
//       filename: `VoxyShield_Report_${result?.id}.pdf`,
//       html2canvas: { scale: 2 },
//       jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
//     })
//     .save()

//   showToast('pdf')
// }

  useEffect(() => {
    if (!result && id) {
      historyApi.get(id)
        .then(r => setResult(r.data))
        .catch(() => setError('Detection not found'))
        .finally(() => setLoading(false))
    }
    const t = setTimeout(() => setAnimated(true), 120)
    return () => clearTimeout(t)
  }, [id])

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', border: '3px solid #e0eaff', borderTopColor: '#2563eb', animation: 'vr-spin .8s linear infinite' }} />
    </div>
  )
  if (error || !result) return (
    <div style={{ textAlign: 'center', paddingTop: 80, color: '#64748b' }}>{error || 'Result not found'}</div>
  )

  const isAI = result.label === 'ai_generated'
  const confidencePct = Math.round(result.confidence * 100)

  /* model bar data */
  const modelScores = [
    { name: 'CNN', score: Math.round((result.cnn_score || 0) * 100), color: '#534AB7', grad: 'linear-gradient(90deg,#534AB7,#7F77DD)' },
    { name: 'SVM', score: Math.round((result.svm_score || 0) * 100), color: '#D85A30', grad: 'linear-gradient(90deg,#D85A30,#F0997B)' },
    { name: 'Ensemble', score: Math.round((result.ensemble_score || 0) * 100), color: '#1D9E75', grad: 'linear-gradient(90deg,#1D9E75,#5DCAA5)' },
  ]

  /* recharts data */
  const chartData = modelScores.map(m => ({ name: m.name, score: m.score, color: m.color }))

  /* analysis sections */
const buildSections = (result: DetectionResult): AnalysisSection[] => {
  const fi = result.feature_importance
  const sp = fi?.spectral
  const tm = fi?.temporal
  const pr = fi?.prosodic
  const art = fi?.artifacts
  const shap = result.shap_values?.top_features || []

  const ensemble = Math.round((result.ensemble_score || 0) * 100)
  const isAI = result.label === 'ai_generated'
  const artifactBase = isAI ? ensemble : 100 - ensemble

  const spectral = [
    { name: 'Harmonic consistency',  value: sp?.harmonic_consistency  ?? 0 },
    { name: 'Formant naturalness',   value: sp?.formant_naturalness   ?? 0 },
    { name: 'Spectral flatness',     value: sp?.spectral_flatness     ?? 0 },
    { name: 'Freq. envelope corr.',  value: sp?.freq_envelope_corr    ?? 0 },
    { name: 'Spectral rolloff align.', value: sp?.spectral_rolloff    ?? 0 },
  ]

  const temporal = [
    { name: 'Pitch variation',       value: tm?.pitch_variation       ?? 0 },
    { name: 'Speaking rate',         value: tm?.speaking_rate         ?? 0 },
    { name: 'Pause patterns',        value: tm?.pause_patterns        ?? 0 },
    { name: 'Micro-timing jitter',   value: tm?.micro_timing_jitter   ?? 0 },
    { name: 'Temporal energy var.',  value: tm?.temporal_energy_var   ?? 0 },
  ]

  const prosodic = [
    { name: 'Intonation naturalness', value: pr?.intonation_naturalness ?? 0 },
    { name: 'Rhythm consistency',     value: pr?.rhythm_consistency     ?? 0 },
    { name: 'Stress patterns',        value: pr?.stress_patterns        ?? 0 },
    { name: 'Sentence-level F0',      value: pr?.sentence_f0            ?? 0 },
    { name: 'Breath group timing',    value: pr?.breath_group_timing    ?? 0 },
  ]



const artifacts = [
  { name: 'Glitch patterns',       value: art?.glitch_patterns        ?? 0, label: labelFromValue(art?.glitch_patterns        ?? 0) },
  { name: 'Unnatural transitions', value: art?.unnatural_transitions   ?? 0, label: labelFromValue(art?.unnatural_transitions   ?? 0) },
  { name: 'Noise floor anomaly',   value: art?.noise_floor_anomaly     ?? 0, label: labelFromValue(art?.noise_floor_anomaly     ?? 0) },
  { name: 'Phase discontinuity',   value: art?.phase_discontinuity     ?? 0, label: labelFromValue(art?.phase_discontinuity     ?? 0) },
  { name: 'Vocoder fingerprint',   value: art?.vocoder_fingerprint      ?? 0, label: labelFromValue(art?.vocoder_fingerprint      ?? 0) },
]

  return [
    { title: 'Spectral analysis',  subtitle: 'Frequency domain patterns',    badge: 'Freq',      badgeColor: 'blue',   metrics: spectral  },
    { title: 'Temporal analysis',  subtitle: 'Time domain characteristics',  badge: 'Time',      badgeColor: 'purple', metrics: temporal  },
    { title: 'Prosodic analysis',  subtitle: 'Intonation & rhythm patterns', badge: 'Rhythm',    badgeColor: 'teal',   metrics: prosodic  },
    { title: 'Artifact detection', subtitle: 'Synthetic voice markers',      badge: 'Artifacts', badgeColor: 'red',    metrics: artifacts },
  ]
}

  /* mfcc data */
  const mfccData = result.feature_importance?.mfcc_weights?.slice(0, 20)
    ?? Array.from({ length: 20 }, (_, i) => ({
      coeff: i + 1,
      weight: 0.8 - (i * 0.025) + Math.sin(i * 0.7) * 0.15,
    }))

  const mfccColors = ['#1d4ed8','#2563eb','#3b82f6','#60a5fa','#93c5fd','#7c3aed','#8b5cf6','#a78bfa','#1d4ed8','#2563eb','#3b82f6','#60a5fa','#7c3aed','#8b5cf6','#1d4ed8','#2563eb','#3b82f6','#7c3aed','#60a5fa','#93c5fd']

  function showToast(type: 'pdf' | 'share' | 'new') {
    const msgs = {
      pdf: { message: 'Generating PDF report… download will start shortly.', color: '#15803d', bg: '#f0fdf4', border: 'rgba(22,163,74,.25)' },
      share: { message: 'Share link copied to clipboard!', color: '#1d4ed8', bg: '#eff6ff', border: 'rgba(37,99,235,.25)' },
      new: { message: 'Redirecting to new analysis…', color: '#6d28d9', bg: '#f5f3ff', border: 'rgba(124,58,237,.25)' },
    }
    setToast(msgs[type])
    if (type === 'new') setTimeout(() => navigate('/detect'), 1000)
  }

  const accentColor = isAI ? '#dc2626' : '#16a34a'
  const accentBg = isAI ? 'linear-gradient(135deg,#fff1f0,#fff5f5)' : 'linear-gradient(135deg,#f0fdf4,#f5ffee)'
  const accentBorder = isAI ? 'rgba(220,38,38,.2)' : 'rgba(22,163,74,.2)'

  const createdAt = result.created_at ? format(new Date(result.created_at), 'MMM dd, yyyy · HH:mm') + ' UTC' : '—'

  const SECTIONS: AnalysisSection[] = buildSections(result)

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap');
        .vr-page{font-family:'Sora',sans-serif;min-height:100vh;background:linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 50%,#dce8ff 100%);padding:32px 20px}
        .vr-inner{max-width:820px;margin:0 auto}
        @keyframes vr-fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        @keyframes vr-spin{to{transform:rotate(360deg)}}
        .vr-fade{animation:vr-fadeUp .5s ease both}
        .vr-d1{animation-delay:.05s}.vr-d2{animation-delay:.12s}.vr-d3{animation-delay:.18s}.vr-d4{animation-delay:.24s}.vr-d5{animation-delay:.3s}

        .vr-topbar{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap;gap:10px}
        .vr-back{display:flex;align-items:center;gap:6px;padding:8px 16px;background:#fff;border:1px solid #dde6f5;border-radius:10px;font-size:13px;font-weight:600;color:#334155;cursor:pointer;transition:all .18s}
        .vr-back:hover{border-color:#3b82f6;color:#1d4ed8}
        .vr-actions{display:flex;gap:8px;flex-wrap:wrap}
        .vr-action{display:flex;align-items:center;gap:6px;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;transition:all .18s;border:1px solid #dde6f5;background:#fff;color:#334155;font-family:'Sora',sans-serif}
        .vr-action:hover{border-color:#3b82f6;color:#1d4ed8;background:#f0f6ff}
        .vr-action.primary{background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;border:none;box-shadow:0 3px 10px rgba(37,99,235,.3)}
        .vr-action.primary:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(37,99,235,.4)}

        .vr-meta-row{display:flex;align-items:center;gap:8px;margin-bottom:18px;flex-wrap:wrap}
        .vr-meta-pill{display:flex;align-items:center;gap:6px;padding:5px 12px;background:#fff;border:1px solid #e0eaff;border-radius:100px;font-size:11.5px;color:#64748b;font-weight:500}

        .vr-section-title{font-size:11px;font-weight:700;color:#94a3b8;letter-spacing:.8px;text-transform:uppercase;margin-bottom:12px;padding-left:2px}
        .vr-card{background:#fff;border:1px solid #e0eaff;border-radius:18px;padding:22px;margin-bottom:16px;box-shadow:0 2px 12px rgba(37,99,235,.05)}
        .vr-analysis-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:16px}

        .vr-model-row{display:flex;align-items:center;gap:10px;margin-bottom:12px}
        .vr-model-label{width:72px;font-size:12px;font-weight:600;color:#334155;text-align:right;flex-shrink:0}
        .vr-model-bg{flex:1;height:10px;background:#eef2ff;border-radius:5px;overflow:hidden}
        .vr-model-fill{height:100%;border-radius:5px;transition:width 1.2s cubic-bezier(.22,1,.36,1)}
        .vr-model-pct{width:38px;font-size:12px;font-weight:700;color:#334155;flex-shrink:0}

        .vr-mfcc-wrap{display:flex;align-items:flex-end;gap:3px;height:90px;margin-top:8px}
        .vr-mfcc-bar{flex:1;border-radius:2px 2px 0 0;transition:height .8s ease}
        .vr-mfcc-lrow{display:flex;gap:3px;margin-top:4px}
        .vr-mfcc-lbl{flex:1;font-size:9px;color:#94a3b8;text-align:center}

        .vr-conf-bar-bg{height:8px;background:rgba(0,0,0,.08);border-radius:4px;overflow:hidden;margin-top:8px}
        .vr-conf-bar-fill{height:100%;border-radius:4px;transition:width 1.2s cubic-bezier(.22,1,.36,1)}

        .vr-page {
            position: relative;
            z-index: 1;
          }
        .watermark {
          position: fixed;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%) rotate(-30deg);
          font-size: 80px;
          font-weight: 700;
          color: rgba(0, 0, 0, 0.06);
          pointer-events: none;
          z-index: 0;
          white-space: nowrap;
        }

        /* Show only in print */
        @media screen {
          .watermark {
            display: none;
          }
        }

        @media print {
          .watermark {
            display: block;
          }
        }

        @media(max-width:620px){
          .vr-analysis-grid{grid-template-columns:1fr}
          .vr-actions{gap:6px}
          .vr-action span{display:none}
        }

        /* 🧾 PRINT MODE */
      @media print {

        /* Hide everything */
        body * {
          visibility: hidden;
        }

        /* Show only result page */
        .vr-page, .vr-page * {
          visibility: visible;
        }

        .vr-page {
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
        }

        /* Hide buttons */
        .vr-action {
          display: none;
        }
      }
      `}</style>

      <div className="vr-page">
          <div className="watermark">
            VoxyShield Report {result?.id ? `#${result.id}` : ''}
           </div>
        <div className="vr-inner">

          {/* Top bar */}
          <div className="vr-topbar vr-fade vr-d1">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button className="vr-back" onClick={() => navigate(-1)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                Back
              </button>
              <span style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', letterSpacing: '-.5px' }}>VoxyShield Analysis Report</span>
              {result.filename && (
                <span style={{ padding: '3px 11px', background: 'rgba(37,99,235,.08)', border: '1px solid rgba(37,99,235,.15)', borderRadius: 100, fontSize: 11, fontWeight: 600, color: '#1d4ed8' }}>
                  {result.filename}
                </span>
              )}
            </div>
            <div className="vr-actions">
              <button className="vr-action" onClick={() => showToast('new')}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                <span>New analysis</span>
              </button>
              <button className="vr-action" onClick={handleShare} >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                <span>Share</span>
              </button>
              <button className="vr-action primary" onClick={handlePrintPDF}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Export PDF</span>
              </button>
            </div>
          </div>

          {/* Meta row */}
          <div className="vr-meta-row vr-fade vr-d1">
            <div className="vr-meta-pill">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
              </svg>
              Analysed on {createdAt}
            </div>
            <div className="vr-meta-pill">
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a' }} />
              Processing: {result.processing_ms}ms
            </div>
            {result.duration_seconds && (
              <div className="vr-meta-pill">
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#2563eb' }} />
                Duration: {result.duration_seconds.toFixed(1)}s
              </div>
            )}
          </div>

          {/* Toast */}
          {toast && (
            <Toast {...toast} onDone={() => setToast(null)} />
          )}

          {/* Verdict card */}
          <div className="vr-fade vr-d2" style={{
            borderRadius: 20, padding: '36px 28px', marginBottom: 18,
            textAlign: 'center', background: accentBg, border: `2px solid ${accentBorder}`,
          }}>
            <div style={{ width: 90, height: 90, borderRadius: '50%', margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: isAI ? 'rgba(220,38,38,.1)' : 'rgba(22,163,74,.1)', border: `3px solid ${isAI ? 'rgba(220,38,38,.25)' : 'rgba(22,163,74,.25)'}` }}>
              {isAI
                ? <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                : <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              }
            </div>

            <div style={{ fontSize: 28, fontWeight: 800, color: accentColor, letterSpacing: '-.5px', marginBottom: 8 }}>
              {isAI ? 'AI-Generated Voice' : 'Human Voice'}
            </div>
            <div style={{ fontSize: 14, color: isAI ? '#c0524a' : '#4a7d22', marginBottom: 28 }}>
              {isAI ? 'This audio appears to be synthesized by an AI system' : 'This audio appears to be a genuine human voice'}
            </div>

            {/* Stats row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 26 }}>
              <div style={{ textAlign: 'center', padding: '0 28px' }}>
                <div style={{ fontSize: 42, fontWeight: 800, color: accentColor, letterSpacing: '-1.5px', lineHeight: 1 }}>
                  {animated ? <AnimatedNumber target={confidencePct} suffix="%" /> : '0%'}
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, letterSpacing: '.6px', textTransform: 'uppercase' }}>Confidence</div>
              </div>
              <div style={{ width: 1, background: 'rgba(0,0,0,.1)', height: 50 }} />
              <div style={{ textAlign: 'center', padding: '0 28px' }}>
                <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-1px', lineHeight: 1 }}>{result.processing_ms}ms</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, letterSpacing: '.6px', textTransform: 'uppercase' }}>Processing</div>
              </div>
              {result.duration_seconds && (
                <>
                  <div style={{ width: 1, background: 'rgba(0,0,0,.1)', height: 50 }} />
                  <div style={{ textAlign: 'center', padding: '0 28px' }}>
                    <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-1px', lineHeight: 1 }}>{result.duration_seconds.toFixed(1)}s</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4, letterSpacing: '.6px', textTransform: 'uppercase' }}>Duration</div>
                  </div>
                </>
              )}
            </div>

            {/* Confidence bar */}
            <div style={{ maxWidth: 420, margin: '0 auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
                <span>Low confidence</span><span>High confidence</span>
              </div>
              <div className="vr-conf-bar-bg">
                <div className="vr-conf-bar-fill" style={{
                  width: animated ? `${confidencePct}%` : '0%',
                  background: isAI ? 'linear-gradient(90deg,#dc2626,#f87171)' : 'linear-gradient(90deg,#16a34a,#4ade80)',
                }} />
              </div>
            </div>

            {/* Risk badge */}
            <div style={{ marginTop: 16 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 100, fontSize: 12, fontWeight: 700, background: isAI ? 'rgba(220,38,38,.12)' : 'rgba(22,163,74,.12)', color: isAI ? '#b91c1c' : '#15803d', border: `1px solid ${isAI ? 'rgba(220,38,38,.25)' : 'rgba(22,163,74,.25)'}` }}>
                {isAI
                  ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                }
                {isAI ? 'High risk · Recommend verification' : 'Low risk · Likely authentic'}
              </span>
            </div>
          </div>

          {/* Model scores */}
          <div className="vr-section-title vr-fade vr-d3">Model score breakdown</div>
          <div className="vr-card vr-fade vr-d3">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Ensemble model scores</div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>60% CNN weight · 40% SVM weight</div>
              </div>
              <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: 'rgba(37,99,235,.08)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.15)' }}>3 models</span>
            </div>
            {modelScores.map((m, i) => (
              <div className="vr-model-row" key={m.name}>
                <div className="vr-model-label">{m.name}</div>
                <div className="vr-model-bg">
                  <div className="vr-model-fill" style={{ width: animated ? `${m.score}%` : '0%', background: m.grad, transitionDelay: `${i * 0.2}s` }} />
                </div>
                <div className="vr-model-pct">{m.score}%</div>
              </div>
            ))}
            <ResponsiveContainer width="100%" height={150} style={{ marginTop: 8 }}>
              <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 4, left: -20 }}>
                <XAxis dataKey="name" tick={{ fontSize: 13, fontWeight: 500, fontFamily: 'Sora' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} tickFormatter={v => `${v}%`} />
                <Tooltip formatter={(v: number) => [`${v}%`, 'AI probability']} contentStyle={{ borderRadius: 10, border: '1px solid #e0eaff', fontSize: 13, fontFamily: 'Sora' }} />
                <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                  {chartData.map((e, i) => <Cell key={i} fill={e.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div style={{ fontSize: 11.5, color: '#94a3b8', textAlign: 'center', marginTop: 6 }}>
              Scores above 50% indicate AI-generated
            </div>
          </div>

          {/* 4 analysis cards */}
          <div className="vr-section-title vr-fade vr-d4">Audio analysis</div>
          <div className="vr-analysis-grid vr-fade vr-d4">
            {SECTIONS.map((s: AnalysisSection) => (
            <AnalysisCard key={s.title} section={s} />
            ))}
          </div>

          {/* MFCC */}
          <div className="vr-section-title vr-fade vr-d5">MFCC feature importance</div>
          <div className="vr-card vr-fade vr-d5">
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Mel-frequency cepstral coefficients</div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>Contribution to AI classification decision</div>
              </div>
              <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: 'rgba(37,99,235,.08)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.15)' }}>20 coefficients</span>
            </div>

            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={mfccData} margin={{ top: 4, right: 4, bottom: 4, left: -20 }}>
                <XAxis dataKey="coeff" tickFormatter={v => `C${v}`} tick={{ fontSize: 10 }} interval={1} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v * 100).toFixed(0)}%`} />
                <Tooltip formatter={(v: number) => [`${(v * 100).toFixed(2)}%`, 'Weight']} contentStyle={{ borderRadius: 10, fontSize: 12, fontFamily: 'Sora' }} />
                <Bar dataKey="weight" radius={[3, 3, 0, 0]}>
                  {mfccData.map((_: any, i: number) => <Cell key={i} fill={mfccColors[i % mfccColors.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div style={{ fontSize: 11.5, color: '#94a3b8', textAlign: 'center', marginTop: 8 }}>
              Higher values = stronger contribution to the AI verdict
            </div>
          </div>





{/* SHAP values */}
          {result.shap_values?.top_features && result.shap_values.top_features.length > 0 && (
            <>
              <div className="vr-section-title vr-fade vr-d5">SHAP feature contributions</div>
              <div className="vr-card vr-fade vr-d5">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Top features driving the verdict</div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                      Positive = pushes toward AI · Negative = pushes toward Human
                    </div>
                  </div>
                  <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 11, fontWeight: 600, background: 'rgba(37,99,235,.08)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.15)' }}>
                    {result.shap_values.top_features.length} features
                  </span>
                </div>

                {(() => {
                  const features = [...result.shap_values.top_features]
                    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
                    .slice(0, 10)
                  const maxAbs = Math.max(...features.map(f => Math.abs(f.value)), 0.001)

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {features.map((f, i) => {
                        const isPositive = f.value >= 0
                        const pct = Math.round((Math.abs(f.value) / maxAbs) * 100)
                        const color = isPositive ? '#dc2626' : '#16a34a'
                        const bg = isPositive ? 'rgba(220,38,38,.1)' : 'rgba(22,163,74,.1)'
                        return (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {/* Feature name */}
                            <div style={{ width: 140, fontSize: 11.5, color: '#334155', fontWeight: 500, flexShrink: 0, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={f.name}>
                              {f.name}
                            </div>

                            {/* Bar — centered, grows left (negative) or right (positive) */}
                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', position: 'relative', height: 20 }}>
                              {/* Center line */}
                              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: '#e0eaff' }} />

                              {/* Bar */}
                              {isPositive ? (
                                <div style={{ position: 'absolute', left: '50%', width: `${pct / 2}%`, height: 14, top: 3, background: color, borderRadius: '0 4px 4px 0', opacity: 0.85 }} />
                              ) : (
                                <div style={{ position: 'absolute', right: `${50}%`, width: `${pct / 2}%`, height: 14, top: 3, background: color, borderRadius: '4px 0 0 4px', opacity: 0.85 }} />
                              )}
                            </div>

                            {/* Value + direction */}
                            <div style={{ width: 80, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums' }}>
                                {isPositive ? '+' : ''}{f.value.toFixed(3)}
                              </span>
                              <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 100, background: bg, color, fontWeight: 600 }}>
                                {isPositive ? 'AI' : 'Human'}
                              </span>
                            </div>
                          </div>
                        )
                      })}

                      {/* Legend */}
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 20, marginTop: 8, paddingTop: 8, borderTop: '1px solid #f0f4ff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#64748b' }}>
                          <div style={{ width: 20, height: 8, background: '#16a34a', borderRadius: 2, opacity: 0.85 }} />
                          Pushes toward Human
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#64748b' }}>
                          <div style={{ width: 20, height: 8, background: '#dc2626', borderRadius: 2, opacity: 0.85 }} />
                          Pushes toward AI
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>
            </>
          )}



          {/* Footer */}
          <div style={{ textAlign: 'center', fontSize: 11.5, color: '#94a3b8', marginTop: 8, paddingBottom: 8 }}>
            Analysed on {createdAt} · VoxyShield v2.4.1
            <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#c7d9f8', marginTop: 3 }}>ID: {result.id}</div>
          </div>
        </div>
      </div>
    </>
  )
}