import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { historyApi } from '@/api/client'
import type { DetectionListResponse, DetectionListItem } from '@/types'
import { formatDistanceToNow } from 'date-fns'


/* ── tiny SVGs ─────────────────────────────────────────────── */
const WaveformSVG = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
    <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2"
      stroke="white" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

const SearchSVG = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
)

const AudioFileSVG = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
    stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
  </svg>
)

const PlaySVG = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="5,3 19,12 5,21" />
  </svg>
)

const PauseSVG = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
    <rect x="5" y="4" width="4" height="16" rx="1" />
    <rect x="15" y="4" width="4" height="16" rx="1" />
  </svg>
)

const StopSVG = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <rect x="4" y="4" width="16" height="16" rx="2" />
  </svg>
)

/* ── MiniPlayer ────────────────────────────────────────────── */
// function MiniPlayer({ filename, onStop }: { filename: string; onStop: () => void }) {
//   const [secs, setSecs] = useState(0)
//   const [levels, setLevels] = useState<number[]>(Array(16).fill(4))
//   const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
//   const waveRef = useRef<ReturnType<typeof setInterval> | null>(null)

//   useEffect(() => {
//     timerRef.current = setInterval(() => setSecs(s => s + 1), 1000)
//     waveRef.current = setInterval(() => {
//       setLevels(Array.from({ length: 16 }, () => 3 + Math.random() * 16))
//     }, 90)
//     return () => {
//       if (timerRef.current) clearInterval(timerRef.current)
//       if (waveRef.current) clearInterval(waveRef.current)
//     }
//   }, [])

//   const fmt = (s: number) =>
//     `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`

//   return (
//     <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', background: 'linear-gradient(135deg,#eff6ff,#e0eaff)', borderTop: '1px solid #e0eaff' }}>
//       <button
//         onClick={onStop}
//         style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: 'rgba(37,99,235,.12)', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
//       >
//         <StopSVG />
//       </button>
//       {/* Animated waveform bars */}
//       <div style={{ display: 'flex', alignItems: 'center', gap: 2, height: 22, flexShrink: 0 }}>
//         {levels.map((h, i) => (
//           <div key={i} style={{ width: 3, height: Math.round(h), borderRadius: 2, background: 'linear-gradient(to top,#1d4ed8,#60a5fa)', transition: 'height .08s ease' }} />
//         ))}
//       </div>
//       <div style={{ fontSize: 12.5, fontWeight: 600, color: '#1d4ed8', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
//         {filename}
//       </div>
//       <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
//         {fmt(secs)}
//       </div>
//     </div>
//   )
// }

function MiniPlayer({ filename, audioUrl, onStop }: { filename: string; audioUrl: string; onStop: () => void }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [secs, setSecs] = useState(0)
  const [levels, setLevels] = useState<number[]>(Array(16).fill(4))
  const waveRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Derive MIME type from filename extension
  function getMimeType(name: string): string {
    const ext = name.split('.').pop()?.toLowerCase()
    const map: Record<string, string> = {
      wav:  'audio/wav',
      mp3:  'audio/mpeg',
      ogg:  'audio/ogg',
      flac: 'audio/flac',
      m4a:  'audio/mp4',
      aac:  'audio/aac',
    }
    return map[ext ?? ''] ?? 'audio/wav'
  }

  useEffect(() => {
    if (!audioUrl) return

    const audio = new Audio()
    audioRef.current = audio
    let cancelled = false

    // 1. Set src directly. Let the browser sniff the format from MinIO's headers.
    audio.src = audioUrl

    // 2. Add an error listener so it NEVER fails silently again
    audio.onerror = () => {
      console.error('Audio object error:', audio.error?.message || audio.error?.code)
      alert('Failed to load audio media.')
      onStop() // Auto-close the player if it fails
    }

    audio.ontimeupdate = () => setSecs(Math.floor(audio.currentTime))
    audio.onended = onStop

    audio.oncanplay = () => {
      if (cancelled) return
      audio.play().catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Play failed (Autoplay blocked?):', err)
        }
      })
    }

    waveRef.current = setInterval(() =>
      setLevels(Array.from({ length: 16 }, () => 3 + Math.random() * 16)), 90)

    audio.load()

    return () => {
      cancelled = true
      audio.oncanplay = null
      audio.ontimeupdate = null
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.src = ''
      audioRef.current = null
      if (waveRef.current) clearInterval(waveRef.current)
    }
  }, [audioUrl])

  const fmt = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`

  return (
    <div style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 16px', background:'linear-gradient(135deg,#eff6ff,#e0eaff)', borderTop:'1px solid #e0eaff' }}>
      <button onClick={onStop} style={{ width:26, height:26, borderRadius:'50%', border:'none', background:'rgba(37,99,235,.12)', color:'#1d4ed8', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', flexShrink:0 }}>
        <StopSVG />
      </button>
      <div style={{ display:'flex', alignItems:'center', gap:2, height:22, flexShrink:0 }}>
        {levels.map((h, i) => (
          <div key={i} style={{ width:3, height:Math.round(h), borderRadius:2, background:'linear-gradient(to top,#1d4ed8,#60a5fa)', transition:'height .08s ease' }} />
        ))}
      </div>
      <div style={{ fontSize:12.5, fontWeight:600, color:'#1d4ed8', flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{filename}</div>
      <div style={{ fontSize:11.5, color:'#64748b', fontWeight:500, whiteSpace:'nowrap' }}>{fmt(secs)}</div>
    </div>
  )
}

/* ── StatCard ──────────────────────────────────────────────── */
function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e0eaff', borderRadius: 14, padding: '14px 16px', boxShadow: '0 1px 8px rgba(37,99,235,.05)' }}>
      <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, letterSpacing: '.4px', textTransform: 'uppercase', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: color ?? '#0f172a', letterSpacing: '-1px' }}>{value}</div>
      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{sub}</div>
    </div>
  )
}

/* ── HistoryPage ───────────────────────────────────────────── */
export default function HistoryPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<DetectionListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [labelFilter, setLabelFilter] = useState('')
  const [sortBy, setSortBy] = useState('date')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [playingName, setPlayingName] = useState('')
  const [playingUrl, setPlayingUrl] = useState<string>('')


  async function fetchHistory() {
    setLoading(true)
    try {
      const res = await historyApi.list(page, 20, labelFilter || undefined)
      setData(res.data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchHistory() }, [page, labelFilter])

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm('Delete this detection record?')) return
    setDeletingId(id)
    if (playingId === id) setPlayingId(null)
    try { await historyApi.delete(id); fetchHistory() }
    finally { setDeletingId(null) }
  }

  // function handlePlay(item: DetectionListItem, e: React.MouseEvent) {
  //   e.stopPropagation()
  //   if (playingId === item.id) { setPlayingId(null); return }
  //   setPlayingId(item.id)
  //   setPlayingName(item.filename ?? 'mic-recording')
  // }

// In HistoryPage — replace handlePlay:
async function handlePlay(item: DetectionListItem, e: React.MouseEvent) {
  e.stopPropagation()
  if (playingId === item.id) { setPlayingId(null); setPlayingUrl(''); return }
  try {
    const res = await historyApi.getAudioUrl(item.id)
    const url = res.data.url
    // Pre-signed MinIO/S3 URL — credentials are in the query string,
    // pass directly to Audio, do NOT fetch through axios
    setPlayingUrl(url)
    setPlayingId(item.id)
    setPlayingName(item.filename ?? 'mic-recording')
  } catch (err: any) {
    console.error('handlePlay failed:', err?.response?.status, err?.message)
    alert('Audio playback not available for this recording.')
  }
}

  /* client-side sort + search on top of server-paginated data */
  let filtered = (data?.items ?? []).filter(item =>
    !search || item.filename?.toLowerCase().includes(search.toLowerCase())
  )
  if (sortBy === 'conf') filtered = [...filtered].sort((a, b) => b.confidence - a.confidence)
  else if (sortBy === 'name') filtered = [...filtered].sort((a, b) => (a.filename ?? '').localeCompare(b.filename ?? ''))

  const totalScans = data?.total ?? 0
  const aiCount = data?.items.filter(i => i.label === 'ai_generated').length ?? 0
  const humanCount = data?.items.filter(i => i.label === 'human').length ?? 0
  const avgConf = data?.items.length
    ? Math.round(data.items.reduce((s, i) => s + i.confidence, 0) / data.items.length * 100)
    : 0

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap');
        .vh-page{font-family:'Sora',sans-serif;min-height:100vh;background:linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 50%,#dce8ff 100%);padding:28px 20px}
        .vh-inner{max-width:960px;margin:0 auto}
        @keyframes vh-fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .vh-fade{animation:vh-fadeUp .4s ease both}
        .vh-d1{animation-delay:.05s}.vh-d2{animation-delay:.1s}.vh-d3{animation-delay:.15s}.vh-d4{animation-delay:.2s}
        @keyframes vh-play-pulse{0%,100%{box-shadow:0 0 0 4px rgba(37,99,235,.2)}50%{box-shadow:0 0 0 7px rgba(37,99,235,.06)}}

        .vh-hero-badge{display:inline-flex;align-items:center;gap:7px;background:rgba(37,99,235,.09);border:1px solid rgba(37,99,235,.2);border-radius:100px;padding:4px 13px 4px 7px;margin-bottom:14px}
        .vh-badge-dot{width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#1d4ed8,#3b82f6);display:flex;align-items:center;justify-content:center;box-shadow:0 0 8px rgba(59,130,246,.35)}
        .vh-badge-label{font-size:11px;font-weight:600;color:#1d4ed8;letter-spacing:.6px;text-transform:uppercase}

        .vh-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:22px}
        .vh-filter{display:flex;gap:10px;margin-bottom:16px;align-items:center;flex-wrap:wrap}
        .vh-search-wrap{position:relative;flex:1;min-width:180px;max-width:280px}
        .vh-search-wrap svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);pointer-events:none}
        .vh-input{width:100%;height:40px;background:#fff;border:1px solid #dde6f5;border-radius:10px;padding:0 14px 0 34px;font-family:'Sora',sans-serif;font-size:13px;color:#0f172a;outline:none;transition:border-color .2s,box-shadow .2s}
        .vh-input::placeholder{color:#94a3b8}
        .vh-input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.1)}
        .vh-select{height:40px;background:#fff;border:1px solid #dde6f5;border-radius:10px;padding:0 12px;font-family:'Sora',sans-serif;font-size:13px;color:#334155;outline:none;cursor:pointer;transition:border-color .2s}
        .vh-select:focus{border-color:#3b82f6}
        .vh-total{margin-left:auto;padding:6px 14px;background:#fff;border:1px solid #e0eaff;border-radius:100px;font-size:12px;color:#64748b;font-weight:500;white-space:nowrap}
        .vh-new-btn{display:flex;align-items:center;gap:6px;padding:0 16px;height:40px;border:none;border-radius:10px;background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;font-family:'Sora',sans-serif;font-size:13px;font-weight:700;cursor:pointer;transition:transform .18s,box-shadow .18s;box-shadow:0 3px 10px rgba(37,99,235,.3);white-space:nowrap;position:relative;overflow:hidden}
        .vh-new-btn::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.15),transparent 55%);pointer-events:none}
        .vh-new-btn:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(37,99,235,.4)}

        .vh-table-card{background:#fff;border:1px solid #e0eaff;border-radius:18px;overflow:hidden;box-shadow:0 2px 16px rgba(37,99,235,.06);margin-bottom:20px}
        .vh-table{width:100%;border-collapse:collapse;table-layout:fixed}
        .vh-table thead tr{background:linear-gradient(135deg,#f0f6ff,#e8f0ff);border-bottom:1px solid #e0eaff}
        .vh-table th{padding:12px 14px;text-align:left;font-size:10.5px;font-weight:700;color:#64748b;letter-spacing:.7px;text-transform:uppercase}
        .vh-table tbody tr{border-bottom:1px solid #f0f4ff;cursor:pointer;transition:background .15s}
        .vh-table tbody tr:last-child{border-bottom:none}
        .vh-table tbody tr:hover{background:#f8fbff}
        .vh-table td{padding:12px 14px;font-size:13px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

        .vh-play{width:28px;height:28px;border-radius:50%;border:none;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .18s;flex-shrink:0}
        .vh-play.idle{background:rgba(37,99,235,.08);color:#2563eb}
        .vh-play.idle:hover{background:rgba(37,99,235,.16);transform:scale(1.08)}
        .vh-play.playing{background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;animation:vh-play-pulse 1.5s ease-in-out infinite}

        .vh-file-cell{display:flex;align-items:center;gap:8px}
        .vh-file-icon{width:30px;height:30px;border-radius:8px;background:rgba(37,99,235,.07);display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .vh-fname{font-weight:600;font-size:13px;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .vh-fext{font-size:11px;color:#94a3b8;font-weight:400}

        .vh-badge-ai{padding:4px 10px;border-radius:100px;font-size:11px;font-weight:700;background:rgba(220,38,38,.09);color:#b91c1c;border:1px solid rgba(220,38,38,.2)}
        .vh-badge-human{padding:4px 10px;border-radius:100px;font-size:11px;font-weight:700;background:rgba(22,163,74,.09);color:#15803d;border:1px solid rgba(22,163,74,.2)}

        .vh-conf-wrap{display:flex;align-items:center;gap:7px}
        .vh-conf-bg{flex:1;height:5px;background:#eef2ff;border-radius:3px;overflow:hidden;max-width:72px}
        .vh-conf-fill{height:100%;border-radius:3px;transition:width 1s ease}

        .vh-del{padding:5px 11px;border:1px solid transparent;border-radius:8px;background:transparent;font-family:'Sora',sans-serif;font-size:12px;font-weight:600;color:#dc2626;cursor:pointer;transition:all .18s}
        .vh-del:hover{background:rgba(220,38,38,.07);border-color:rgba(220,38,38,.2)}

        .vh-pg{display:flex;justify-content:center;align-items:center;gap:8px}
        .vh-pg-btn{height:36px;padding:0 14px;border:1px solid #dde6f5;border-radius:9px;background:#fff;font-family:'Sora',sans-serif;font-size:12.5px;font-weight:600;color:#334155;cursor:pointer;transition:all .18s}
        .vh-pg-btn:hover:not(:disabled){border-color:#3b82f6;color:#1d4ed8;background:#f0f6ff}
        .vh-pg-btn:disabled{opacity:.45;cursor:not-allowed}
        .vh-pg-pill{padding:8px 16px;background:#fff;border:1px solid #e0eaff;border-radius:9px;font-size:12.5px;color:#64748b;font-weight:500}

        .vh-empty{padding:56px 24px;text-align:center}
        .vh-empty-icon{width:52px;height:52px;border-radius:50%;background:rgba(37,99,235,.07);display:flex;align-items:center;justify-content:center;margin:0 auto 14px}
        .vh-spinner{width:28px;height:28px;border-radius:50%;border:3px solid #e0eaff;border-top-color:#2563eb;animation:vh-spin .8s linear infinite}
        @keyframes vh-spin{to{transform:rotate(360deg)}}

        @media(max-width:700px){
          .vh-stats{grid-template-columns:repeat(2,1fr)}
          .vh-table th:nth-child(4),.vh-table td:nth-child(4){display:none}
        }
      `}</style>

      <div className="vh-page">
        <div className="vh-inner">

          {/* Hero */}
          <div className="vh-fade">
            <div className="vh-hero-badge">
              <div className="vh-badge-dot"><WaveformSVG /></div>
              <span className="vh-badge-label">Detection History</span>
            </div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', letterSpacing: '-.7px', marginBottom: 5 }}>Detection history</h1>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 24 }}>Browse and manage all your past voice authenticity checks.</p>
          </div>

          {/* Stat cards */}
          <div className="vh-stats vh-fade vh-d1">
            <StatCard label="Total scans" value={String(totalScans)} sub="All time" />
            <StatCard label="AI detected" value={String(aiCount)} sub={`${totalScans ? Math.round(aiCount / totalScans * 100) : 0}% of page`} color="#b91c1c" />
            <StatCard label="Human voice" value={String(humanCount)} sub={`${totalScans ? Math.round(humanCount / totalScans * 100) : 0}% of page`} color="#15803d" />
            <StatCard label="Avg confidence" value={`${avgConf}%`} sub="Across this page" color="#1d4ed8" />
          </div>

          {/* Filter bar */}
          <div className="vh-filter vh-fade vh-d2">
            <div className="vh-search-wrap">
              <SearchSVG />
              <input
                className="vh-input"
                placeholder="Search by filename…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              className="vh-select"
              value={labelFilter}
              onChange={e => { setLabelFilter(e.target.value); setPage(1) }}
            >
              <option value="">All results</option>
              <option value="human">Human only</option>
              <option value="ai_generated">AI-generated only</option>
            </select>
            <select
              className="vh-select"
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
            >
              <option value="date">Sort: Most recent</option>
              <option value="conf">Sort: Confidence</option>
              <option value="name">Sort: Name A–Z</option>
            </select>
            {data && <span className="vh-total">{data.total} total</span>}
            <button className="vh-new-btn" onClick={() => navigate('/detect')}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="16" /><line x1="8" y1="12" x2="16" y2="12" />
              </svg>
              New analysis
            </button>
          </div>

          {/* Table card */}
          <div className="vh-table-card vh-fade vh-d3">
            {loading ? (
              <div style={{ padding: 60, display: 'flex', justifyContent: 'center' }}>
                <div className="vh-spinner" />
              </div>
            ) : !filtered.length ? (
              <div className="vh-empty">
                <div className="vh-empty-icon">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>No detections found</div>
                <div style={{ fontSize: 13, color: '#64748b', marginBottom: 18 }}>Try adjusting your search or filter.</div>
                <button className="vh-new-btn" style={{ margin: '0 auto' }} onClick={() => navigate('/detect')}>
                  Run first analysis
                </button>
              </div>
            ) : (
              <table className="vh-table">
                <colgroup>
                  <col style={{ width: '32%' }} /><col style={{ width: '14%' }} />
                  <col style={{ width: '18%' }} /><col style={{ width: '10%' }} />
                  <col style={{ width: '15%' }} /><col style={{ width: '11%' }} />
                </colgroup>
                <thead>
                  <tr>
                    {['File', 'Result', 'Confidence', 'Duration', 'When', ''].map(h => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => {
                    const isAI = item.label === 'ai_generated'
                    const isPlaying = playingId === item.id
                    const confPct = Math.round(item.confidence * 100)
                    const confColor = isAI ? '#dc2626' : '#16a34a'
                    return (
                      <tr key={item.id} onClick={() => navigate(`/result/${item.id}`)}>
                        <td>
                          <div className="vh-file-cell">
                            {/* Play button */}
                            <button
                              className={`vh-play ${isPlaying ? 'playing' : 'idle'}`}
                              onClick={e => handlePlay(item, e)}
                              title={isPlaying ? 'Stop preview' : 'Play preview'}
                            >
                              {isPlaying ? <PauseSVG /> : <PlaySVG />}
                            </button>
                            <div className="vh-file-icon"><AudioFileSVG /></div>
                            <div>
                              <div className="vh-fname">{item.filename ?? 'mic-recording'}</div>
                              <div className="vh-fext">{item.filename?.split('.').pop()?.toUpperCase() ?? 'MIC'}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={isAI ? 'vh-badge-ai' : 'vh-badge-human'}>
                            {isAI ? 'AI-generated' : 'Human'}
                          </span>
                        </td>
                        <td>
                          <div className="vh-conf-wrap">
                            <div className="vh-conf-bg">
                              <div className="vh-conf-fill" style={{ width: `${confPct}%`, background: confColor }} />
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 700, color: confColor }}>{confPct}%</span>
                          </div>
                        </td>
                        <td style={{ color: '#64748b', fontSize: 12.5 }}>
                          {item.duration_seconds ? `${item.duration_seconds.toFixed(1)}s` : '—'}
                        </td>
                        <td style={{ color: '#94a3b8', fontSize: 12 }}>
                          {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                        </td>
                        <td onClick={e => handleDelete(item.id, e)}>
                          <button className="vh-del" disabled={deletingId === item.id}>
                            {deletingId === item.id ? '…' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}

            {/* Mini player bar */}
{playingId && playingUrl && (
  <MiniPlayer
    filename={playingName}
    audioUrl={playingUrl}
    onStop={() => { setPlayingId(null); setPlayingUrl('') }}
  />
)}
          </div>

          {/* Pagination */}
          {data && data.total > 20 && (
            <div className="vh-pg vh-fade vh-d4">
              <button className="vh-pg-btn" onClick={() => setPage(p => p - 1)} disabled={page === 1}>
                ← Previous
              </button>
              <span className="vh-pg-pill">Page {page}</span>
              <button className="vh-pg-btn" onClick={() => setPage(p => p + 1)} disabled={!data.has_next}>
                Next →
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  )
}