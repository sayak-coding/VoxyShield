import { useEffect, useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { historyApi } from '@/api/client'
import type { DetectionStats, DetectionListItem } from '@/types'
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, PieChart, Pie, Legend,
} from 'recharts'
import { format, parseISO, subDays } from 'date-fns'

/* ── helpers ───────────────────────────────────────────────── */
const WaveformSVG = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
    <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

const AudioFileSVG = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
  </svg>
)

type Range = 7 | 14 | 30

/* ── StatCard ──────────────────────────────────────────────── */
function StatCard({ label, value, trend, trendUp, color }: {
  label: string; value: string; trend?: string; trendUp?: boolean; color?: string
}) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e0eaff', borderRadius: 13, padding: '13px 14px', boxShadow: '0 1px 6px rgba(37,99,235,.05)', transition: 'transform .18s, box-shadow .18s', cursor: 'default' }}
      onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)'; (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 16px rgba(37,99,235,.12)' }}
      onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = ''; (e.currentTarget as HTMLDivElement).style.boxShadow = '0 1px 6px rgba(37,99,235,.05)' }}>
      <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600, letterSpacing: '.4px', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-1px', color: color ?? '#0f172a', marginBottom: 2 }}>{value}</div>
      {trend && <div style={{ fontSize: 10, fontWeight: 600, color: trendUp === undefined ? '#94a3b8' : trendUp ? '#16a34a' : '#dc2626' }}>{trend}</div>}
    </div>
  )
}

/* ── SectionCard ───────────────────────────────────────────── */
function SCard({ title, sub, children, style }: { title: string; sub?: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e0eaff', borderRadius: 16, padding: 18, boxShadow: '0 2px 12px rgba(37,99,235,.05)', ...style }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 2 }}>{title}</div>
      {sub && <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 14 }}>{sub}</div>}
      {!sub && <div style={{ marginBottom: 14 }} />}
      {children}
    </div>
  )
}

function Legend2({ items }: { items: { color: string; label: string; type?: 'line' | 'dot' }[] }) {
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 10 }}>
      {items.map(it => (
        <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: '#64748b', fontWeight: 500 }}>
          {it.type === 'dot'
            ? <div style={{ width: 8, height: 8, borderRadius: '50%', background: it.color, flexShrink: 0 }} />
            : <div style={{ width: 14, height: 3, borderRadius: 2, background: it.color, flexShrink: 0 }} />
          }
          {it.label}
        </div>
      ))}
    </div>
  )
}

/* ── custom tooltip ────────────────────────────────────────── */
const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#1e293b', color: '#fff', fontSize: 11, fontWeight: 600, padding: '6px 10px', borderRadius: 8, border: 'none' }}>
      <div style={{ color: '#94a3b8', marginBottom: 4 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ color: p.color }}>{p.name}: {p.value}{p.unit ?? ''}</div>
      ))}
    </div>
  )
}

/* ── Heatmap ───────────────────────────────────────────────── */
function Heatmap({ data }: { data: number[][] }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const hours = ['0h', '4h', '8h', '12h', '16h', '20h']
  const maxVal = Math.max(...data.flat())
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  return (
    <div>
      <div style={{ display: 'flex', gap: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingRight: 6 }}>
          {days.map(d => <div key={d} style={{ height: 20, display: 'flex', alignItems: 'center', fontSize: 9, color: '#94a3b8' }}>{d}</div>)}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${hours.length},1fr)`, gridTemplateRows: `repeat(${days.length},20px)`, gap: 3 }}>
            {days.map((day, di) => hours.map((h, hi) => {
              const v = data[di]?.[hi] ?? 0
              const alpha = 0.06 + (v / maxVal) * 0.9
              return (
                <div key={`${di}-${hi}`}
                  style={{ borderRadius: 3, background: `rgba(37,99,235,${alpha.toFixed(2)})`, cursor: 'pointer', transition: 'transform .15s' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = 'scale(1.15)'; setTip({ text: `${day} ${h}: ${v} AI`, x: e.clientX, y: e.clientY }) }}
                  onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = ''; setTip(null) }}
                />
              )
            }))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 4 }}>
            {hours.map(h => <span key={h} style={{ fontSize: 9, color: '#94a3b8' }}>{h}</span>)}
          </div>
        </div>
      </div>
      {tip && (
        <div style={{ position: 'fixed', left: tip.x, top: tip.y - 32, background: '#1e293b', color: '#fff', fontSize: 10.5, fontWeight: 600, padding: '5px 9px', borderRadius: 7, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 9999, transform: 'translateX(-50%)' }}>
          {tip.text}
        </div>
      )}
    </div>
  )
}

/* ── main ──────────────────────────────────────────────────── */
export default function DashboardPage() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DetectionStats | null>(null)
  const [items, setItems] = useState<DetectionListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState<Range>(14)

  useEffect(() => {
    Promise.all([historyApi.stats(), historyApi.list(1, 200)])
      .then(([s, h]) => { setStats(s.data); setItems(h.data.items) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', border: '3px solid #e0eaff', borderTopColor: '#2563eb', animation: 'db-spin .8s linear infinite' }} />
    </div>
  )

  if (!stats || stats.total === 0) return (
    <div style={{ fontFamily: "'Sora',sans-serif", minHeight: '100vh', background: 'linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 50%,#dce8ff 100%)', padding: '28px 20px' }}>
      <div style={{ maxWidth: 500, margin: '80px auto', background: '#fff', border: '1px solid #e0eaff', borderRadius: 18, padding: '56px 32px', textAlign: 'center', boxShadow: '0 2px 16px rgba(37,99,235,.06)' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(37,99,235,.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3z" /><path d="M19 10v2a7 7 0 01-14 0v-2" />
          </svg>
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>No detections yet</div>
        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 20 }}>Run your first voice analysis to see stats here</div>
        <button onClick={() => navigate('/detect')} style={{ height: 44, padding: '0 24px', border: 'none', borderRadius: 11, background: 'linear-gradient(135deg,#1e40af,#3b82f6)', color: '#fff', fontFamily: "'Sora',sans-serif", fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          Detect a voice
        </button>
      </div>
    </div>
  )

  /* ── derived data ─────────────────────────────────────────── */
  const N = range
  const last = Array.from({ length: N }, (_, i) => {
    const d = format(subDays(new Date(), N - 1 - i), 'MMM d')
    const dayItems = items.filter(item => format(parseISO(item.created_at), 'MMM d') === d)
    return {
      date: d,
      human: dayItems.filter(x => x.label === 'human').length,
      ai: dayItems.filter(x => x.label === 'ai_generated').length,
      avgConf: dayItems.length ? Math.round(dayItems.reduce((s, x) => s + x.confidence, 0) / dayItems.length * 100) : 0,
      avgProc: dayItems.length ? Math.round(dayItems.reduce((s, x) => s + (x.processing_ms ?? 0), 0) / dayItems.length) : 0,
    }
  })

  const pieData = [
    { name: 'Human', value: stats.human_count, color: '#16a34a' },
    { name: 'AI-generated', value: stats.ai_count, color: '#dc2626' },
  ]

  const confDist = [
    { range: '0–20%', count: items.filter(i => i.confidence < 0.2).length },
    { range: '20–40%', count: items.filter(i => i.confidence >= 0.2 && i.confidence < 0.4).length },
    { range: '40–60%', count: items.filter(i => i.confidence >= 0.4 && i.confidence < 0.6).length },
    { range: '60–80%', count: items.filter(i => i.confidence >= 0.6 && i.confidence < 0.8).length },
    { range: '80–100%', count: items.filter(i => i.confidence >= 0.8).length },
  ]
  const confDistColors = ['#94a3b8', '#d97706', '#2563eb', '#1d4ed8', '#0f172a']

  const modelComp = items.slice(0, 8).map((it, i) => ({
    name: `S${i + 1}`,
    CNN: Math.round((it.cnn_score ?? 0) * 100),
    SVM: Math.round((it.svm_score ?? 0) * 100),
    Ensemble: Math.round((it.ensemble_score ?? 0) * 100),
  }))

  const heatData = Array.from({ length: 7 }, (_, di) =>
    Array.from({ length: 6 }, (_, hi) => {
      const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][di]
      return items.filter(it => {
        const d = new Date(it.created_at)
        return d.toLocaleDateString('en', { weekday: 'short' }) === day &&
          it.label === 'ai_generated' &&
          Math.floor(d.getHours() / 4) === hi
      }).length
    })
  )

  const topConf = [...items].sort((a, b) => b.confidence - a.confidence).slice(0, 6)
  const recentItems = items.slice(0, 6)

  const featData = [
    { name: 'MFCC C1', val: 82 }, { name: 'MFCC C6', val: 74 },
    { name: 'MFCC C7', val: 68 }, { name: 'MFCC C3', val: 61 }, { name: 'MFCC C2', val: 55 },
  ]
  const featColors = ['#1d4ed8', '#2563eb', '#3b82f6', '#7c3aed', '#8b5cf6']

  const edgeData = [
    { label: 'Uncertain', range: '<60%', n: items.filter(i => i.confidence < 0.6).length, color: '#d97706' },
    { label: 'Medium', range: '60–90%', n: items.filter(i => i.confidence >= 0.6 && i.confidence < 0.9).length, color: '#2563eb' },
    { label: 'Strong', range: '90–100%', n: items.filter(i => i.confidence >= 0.9).length, color: '#16a34a' },
  ]
  const edgeMax = Math.max(...edgeData.map(e => e.n), 1)

  const rankColors = ['#f59e0b', '#94a3b8', '#b45309', '#64748b', '#64748b', '#64748b']

  const truncateFileName = (name: string | null, maxLength = 18) => {
  if (!name) return 'mic-recording'
  if (name.length <= maxLength) return name

  const extIndex = name.lastIndexOf('.')
  if (extIndex === -1) return name.slice(0, maxLength) + '...'

  const ext = name.slice(extIndex)
  const base = name.slice(0, maxLength - ext.length - 3)

  return base + '...' + ext
}

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap');
        .db-page{font-family:'Sora',sans-serif;min-height:100vh;background:linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 50%,#dce8ff 100%);padding:24px 18px}
        .db-inner{max-width:1100px;margin:0 auto}
        @keyframes db-spin{to{transform:rotate(360deg)}}
        @keyframes db-fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        .db-fade{animation:db-fadeUp .45s ease both}
        .db-d1{animation-delay:.04s}.db-d2{animation-delay:.09s}.db-d3{animation-delay:.14s}.db-d4{animation-delay:.19s}.db-d5{animation-delay:.24s}

        .db-stats{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin-bottom:20px}
        .db-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
        .db-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:14px}
        .db-grid75{display:grid;grid-template-columns:7fr 5fr;gap:14px;margin-bottom:14px}
        .db-grid57{display:grid;grid-template-columns:5fr 7fr;gap:14px;margin-bottom:14px}
        .db-full{margin-bottom:14px}

        .db-range-btn{height:34px;padding:0 14px;border:1px solid #dde6f5;border-radius:9px;background:#fff;font-family:'Sora',sans-serif;font-size:12px;font-weight:600;color:#64748b;cursor:pointer;transition:all .18s}
        .db-range-btn.active,.db-range-btn:hover{border-color:#3b82f6;color:#1d4ed8;background:#eff6ff}
        .db-new-btn{height:34px;padding:0 14px;border:none;border-radius:9px;background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;font-family:'Sora',sans-serif;font-size:12px;font-weight:700;cursor:pointer;transition:transform .18s,box-shadow .18s;box-shadow:0 3px 10px rgba(37,99,235,.3);display:flex;align-items:center;gap:6px;position:relative;overflow:hidden}
        .db-new-btn::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.15),transparent 55%);pointer-events:none}
        .db-new-btn:hover{transform:translateY(-1px);box-shadow:0 5px 14px rgba(37,99,235,.4)}

        .db-badge-ai{padding:3px 9px;border-radius:100px;font-size:10px;font-weight:700;background:rgba(220,38,38,.09);color:#b91c1c;border:1px solid rgba(220,38,38,.2);flex-shrink:0}
        .db-badge-human{padding:3px 9px;border-radius:100px;font-size:10px;font-weight:700;background:rgba(22,163,74,.09);color:#15803d;border:1px solid rgba(22,163,74,.2);flex-shrink:0}

        .db-lb-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#f8fbff;border:1px solid #eef2ff;transition:background .15s;cursor:pointer;margin-bottom:6px}
        .db-lb-row:hover{background:#eff6ff}
        .db-recent-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#f8fbff;border:1px solid #eef2ff;cursor:pointer;transition:background .15s;margin-bottom:6px}
        .db-recent-row:hover{background:#eff6ff}

        @media(max-width:900px){
          .db-stats{grid-template-columns:repeat(3,1fr)}
          .db-grid75,.db-grid57,.db-grid2,.db-grid3{grid-template-columns:1fr}
        }
        @media(max-width:500px){.db-stats{grid-template-columns:repeat(2,1fr)}}
      `}</style>

      <div className="db-page">
        <div className="db-inner">

          {/* Hero */}
          <div className="db-fade" style={{ marginBottom: 22, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: 'rgba(37,99,235,.09)', border: '1px solid rgba(37,99,235,.2)', borderRadius: 100, padding: '4px 13px 4px 7px', marginBottom: 12 }}>
                <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'linear-gradient(135deg,#1d4ed8,#3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><WaveformSVG /></div>
                <span style={{ fontSize: 10.5, fontWeight: 600, color: '#1d4ed8', letterSpacing: '.6px', textTransform: 'uppercase' }}>VoxyShield Analytics</span>
              </div>
              <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', letterSpacing: '-.7px', marginBottom: 3 }}>Dashboard</h1>
              <p style={{ fontSize: 12.5, color: '#64748b' }}>Overview of all your voice detection activity and model performance.</p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {([7, 14, 30] as Range[]).map(r => (
                <button key={r} className={`db-range-btn ${range === r ? 'active' : ''}`} onClick={() => setRange(r)}>{r}d</button>
              ))}
              <button className="db-new-btn" onClick={() => navigate('/detect')}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                New analysis
              </button>
            </div>
          </div>

          {/* Stat row */}
          <div className="db-stats db-fade db-d1">
            <StatCard label="Total scans" value={stats.total.toLocaleString()} trend="↑ 12% vs last period" trendUp />
            <StatCard label="Human voices" value={stats.human_count.toLocaleString()} trend={`${Math.round(stats.human_count / stats.total * 100)}% of total`} color="#15803d" />
            <StatCard label="AI detected" value={stats.ai_count.toLocaleString()} trend="↑ 8% vs last period" trendUp={false} color="#b91c1c" />
            <StatCard label="Avg confidence" value={`${Math.round(stats.avg_confidence * 100)}%`} trend="↑ 2.1 pts" trendUp color="#1d4ed8" />
            <StatCard label="Avg latency" value={`${Math.round(stats.avg_processing_ms)}ms`} trend="↓ 4ms faster" trendUp color="#7c3aed" />
            <StatCard label="Detection rate" value={`${stats.ai_percentage}%`} trend="AI of total" />
          </div>

          {/* Row 1: Area chart + Pie */}
          <div className="db-grid75 db-fade db-d2">
            <SCard title="Detection activity" sub="Human vs AI-generated over selected period">
              <Legend2 items={[{ color: '#16a34a', label: 'Human' }, { color: '#dc2626', label: 'AI-generated' }]} />
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={last} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
                  <defs>
                    <linearGradient id="hGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16a34a" stopOpacity={0.25} /><stop offset="95%" stopColor="#16a34a" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="aGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#dc2626" stopOpacity={0.2} /><stop offset="95%" stopColor="#dc2626" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f4ff" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="human" name="Human" stroke="#16a34a" fill="url(#hGrad)" strokeWidth={2} dot={{ r: 3, fill: '#16a34a' }} activeDot={{ r: 5 }} />
                  <Area type="monotone" dataKey="ai" name="AI-generated" stroke="#dc2626" fill="url(#aGrad)" strokeWidth={2} dot={{ r: 3, fill: '#dc2626' }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </SCard>
            <SCard title="Label distribution" sub="Overall human vs AI split">
              <ResponsiveContainer width="100%" height={140}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={65} dataKey="value" paddingAngle={3}>
                    {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <Legend2 items={pieData.map(p => ({ color: p.color, label: `${p.name} ${Math.round(p.value / stats.total * 100)}%`, type: 'dot' as const }))} />
            </SCard>
          </div>

          {/* Row 2: Conf dist + Conf trend + Proc trend */}
          <div className="db-grid3 db-fade db-d2">
            <SCard title="Confidence distribution" sub="Detections per confidence band">
              <ResponsiveContainer width="100%" height={120}>
                <BarChart data={confDist} margin={{ top: 4, right: 4, bottom: 4, left: -24 }}>
                  <XAxis dataKey="range" tick={{ fontSize: 9.5, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Detections" radius={[4, 4, 0, 0]}>
                    {confDist.map((_, i) => <Cell key={i} fill={confDistColors[i]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </SCard>
            <SCard title="Confidence trend" sub="Daily avg confidence over time">
              <Legend2 items={[{ color: '#2563eb', label: 'Avg confidence' }]} />
              <ResponsiveContainer width="100%" height={110}>
                <LineChart data={last} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                  <defs><linearGradient id="cGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#2563eb" stopOpacity={0.15} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f4ff" />
                  <XAxis dataKey="date" tick={{ fontSize: 9.5, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis domain={[60, 100]} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="avgConf" name="Confidence" unit="%" stroke="#2563eb" strokeWidth={2} dot={{ r: 3, fill: '#2563eb' }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </SCard>
            <SCard title="Processing time trend" sub="Avg inference latency per day">
              <Legend2 items={[{ color: '#7c3aed', label: 'Latency (ms)' }]} />
              <ResponsiveContainer width="100%" height={110}>
                <LineChart data={last} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f4ff" />
                  <XAxis dataKey="date" tick={{ fontSize: 9.5, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="avgProc" name="Latency" unit="ms" stroke="#7c3aed" strokeWidth={2} dot={{ r: 3, fill: '#7c3aed' }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </SCard>
          </div>

          {/* Row 3: Stacked area + Model comparison */}
          <div className="db-grid57 db-fade db-d3">
            <SCard title="Label ratio over time" sub="Stacked: human (green) vs AI (red)">
              <Legend2 items={[{ color: '#16a34a', label: 'Human' }, { color: '#dc2626', label: 'AI' }]} />
              <ResponsiveContainer width="100%" height={110}>
                <AreaChart data={last} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} stackOffset="expand">
                  <defs>
                    <linearGradient id="shg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#16a34a" stopOpacity={0.5} /><stop offset="95%" stopColor="#16a34a" stopOpacity={0.15} /></linearGradient>
                    <linearGradient id="sag" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#dc2626" stopOpacity={0.45} /><stop offset="95%" stopColor="#dc2626" stopOpacity={0.1} /></linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f4ff" />
                  <XAxis dataKey="date" tick={{ fontSize: 9.5, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `${Math.round(v * 100)}%`} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="human" name="Human" stackId="1" stroke="#16a34a" fill="url(#shg)" strokeWidth={1.5} />
                  <Area type="monotone" dataKey="ai" name="AI" stackId="1" stroke="#dc2626" fill="url(#sag)" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </SCard>
            <SCard title="Model comparison" sub="CNN vs SVM vs Ensemble — AI probability per sample">
              <Legend2 items={[{ color: '#534AB7', label: 'CNN', type: 'dot' }, { color: '#D85A30', label: 'SVM', type: 'dot' }, { color: '#1D9E75', label: 'Ensemble', type: 'dot' }]} />
              <ResponsiveContainer width="100%" height={110}>
                <BarChart data={modelComp} margin={{ top: 4, right: 4, bottom: 0, left: -24 }} barCategoryGap="20%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f4ff" />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fontFamily: 'Sora' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="CNN" name="CNN" fill="#534AB7" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="SVM" name="SVM" fill="#D85A30" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Ensemble" name="Ensemble" fill="#1D9E75" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </SCard>
          </div>

          {/* Row 4: Heatmap + Edge cases + Feature importance */}
          <div className="db-grid2 db-fade db-d3">
            <SCard title="Suspicious activity heatmap" sub="AI detections by day × hour (darker = more)">
              <Heatmap data={heatData} />
            </SCard>
            <div>
              <SCard title="Error / edge case distribution" sub="Confidence bands across all detections" style={{ marginBottom: 14 }}>
                {edgeData.map(e => (
                  <div key={e.label} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 90, fontSize: 11, fontWeight: 600, color: '#334155', flexShrink: 0 }}>
                      {e.label} <span style={{ fontSize: 9.5, color: '#94a3b8', fontWeight: 400 }}>{e.range}</span>
                    </div>
                    <div style={{ flex: 1, height: 12, background: '#eef2ff', borderRadius: 6, overflow: 'hidden', cursor: 'pointer' }}>
                      <div style={{ height: '100%', borderRadius: 6, background: e.color, width: `${Math.round((e.n / edgeMax) * 100)}%`, transition: 'width 1s ease' }} />
                    </div>
                    <div style={{ width: 36, fontSize: 11, fontWeight: 700, color: e.color, textAlign: 'right', flexShrink: 0 }}>{e.n}</div>
                  </div>
                ))}
              </SCard>
              <SCard title="Feature importance snapshot" sub="Top 5 MFCC features driving classification">
                {featData.map((f, i) => (
                  <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: i < featData.length - 1 ? 9 : 0 }}>
                    <div style={{ width: 110, fontSize: 11.5, fontWeight: 600, color: '#334155', flexShrink: 0 }}>{f.name}</div>
                    <div style={{ flex: 1, height: 10, background: '#eef2ff', borderRadius: 5, overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 5, background: featColors[i], width: `${f.val}%`, transition: 'width 1s ease .2s' }} />
                    </div>
                    <div style={{ width: 38, fontSize: 11, fontWeight: 700, color: '#1d4ed8', textAlign: 'right', flexShrink: 0 }}>{f.val}%</div>
                  </div>
                ))}
              </SCard>
            </div>
          </div>

          {/* Row 5: Leaderboard + Recent */}
          <div className="db-grid2 db-fade db-d4">
            <SCard title="Top confidence predictions" sub="Highest-certainty detections">
              {topConf.map((item, i) => (
                <div key={item.id} className="db-lb-row" onClick={() => navigate(`/result/${item.id}`)}>
                  <div style={{ width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, background: `${rankColors[i]}20`, color: rankColors[i], flexShrink: 0 }}>
                    {i + 1}
                  </div>
                  <div style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {truncateFileName(item.filename)}
                  </div>
                  <div style={{ width: 60, height: 4, background: '#eef2ff', borderRadius: 2, overflow: 'hidden', flexShrink: 0 }}>
                    <div style={{ height: '100%', borderRadius: 2, background: item.label === 'ai_generated' ? '#dc2626' : '#16a34a', width: `${Math.round(item.confidence * 100)}%` }} />
                  </div>
                  <span className={item.label === 'ai_generated' ? 'db-badge-ai' : 'db-badge-human'}>
                    {item.label === 'ai_generated' ? 'AI' : 'Human'}
                  </span>
                  <div style={{ fontSize: 12, fontWeight: 700, color: item.label === 'ai_generated' ? '#b91c1c' : '#15803d', flexShrink: 0 }}>
                    {Math.round(item.confidence * 100)}%
                  </div>
                </div>
              ))}
            </SCard>
            <SCard title="Recent detections" sub="Latest 6 analyses">
              {recentItems.map(item => (
                <div key={item.id} className="db-recent-row" onClick={() => navigate(`/result/${item.id}`)}>
                  <div style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(37,99,235,.07)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <AudioFileSVG />
                  </div>
                  <div style={{ flex: 1, fontSize: 12, fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {truncateFileName(item.filename)}
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, color: item.label === 'ai_generated' ? '#b91c1c' : '#15803d', flexShrink: 0 }}>
                    {Math.round(item.confidence * 100)}%
                  </span>
                  <span className={item.label === 'ai_generated' ? 'db-badge-ai' : 'db-badge-human'}>
                    {item.label === 'ai_generated' ? 'AI' : 'Human'}
                  </span>
                </div>
              ))}
            </SCard>
          </div>

        </div>
      </div>
    </>
  )
}