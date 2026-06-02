import { useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDropzone } from 'react-dropzone'
import { detectApi } from '@/api/client'
import type { DetectionResult } from '@/types'

type Tab = 'upload' | 'record'
type Mode = 'idle' | 'uploading' | 'processing' | 'error'

const ACCEPTED = { 'audio/*': ['.wav', '.mp3', '.ogg', '.flac', '.m4a', '.aac'] }
const MAX_SIZE_MB = 50

const STEPS = ['Uploading audio', 'Extracting features', 'Running neural models', 'Computing ensemble result']

/* ── tiny SVGs ─────────────────────────────────────────────── */
const UploadSVG = ({ color = '#2563eb' }: { color?: string }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
    <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
  </svg>
)

const CheckSVG = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white"
    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const MicSVG = ({ color = 'white' }: { color?: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
    <path d="M19 10v2a7 7 0 01-14 0v-2" />
    <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
  </svg>
)

const StopSVG = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" />
  </svg>
)

const SearchSVG = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
)

/* ── component ─────────────────────────────────────────────── */
export default function DetectPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('upload')
  const [mode, setMode] = useState<Mode>('idle')
  const [error, setError] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [audioLevels, setAudioLevels] = useState<number[]>(Array(28).fill(4))
  const [processingStep, setProcessingStep] = useState(0)

  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const audioChunks = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animRef = useRef<number>(0)

  const onDrop = useCallback((accepted: File[]) => {
    if (accepted.length > 0) { setSelectedFile(accepted[0]); setError('') }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED,
    maxSize: MAX_SIZE_MB * 1024 * 1024,
    maxFiles: 1,
    onDropRejected: (files) => {
      const err = files[0]?.errors[0]
      setError(err?.code === 'file-too-large'
        ? `File must be under ${MAX_SIZE_MB}MB`
        : 'Unsupported file type')
    },
  })

  async function handleSubmit(file: File) {
    setMode('uploading')
    setError('')
    setProcessingStep(0)
    const stepInterval = setInterval(
      () => setProcessingStep(s => Math.min(s + 1, STEPS.length - 1)),
      900,
    )
    try {
      const res = await detectApi.uploadFile(file, true)
      clearInterval(stepInterval)
      navigate(`/result/${res.data.id}`, { state: { result: res.data } })
    } catch (err: any) {
      clearInterval(stepInterval)
      setMode('error')
      setError(err.response?.data?.detail || 'Detection failed. Please try again.')
    }
  }

  function animateLevels(analyser: AnalyserNode) {
    const data = new Uint8Array(analyser.frequencyBinCount)
    const tick = () => {
      analyser.getByteFrequencyData(data)
      const levels = Array.from({ length: 28 }, (_, i) => {
        const idx = Math.floor(i * data.length / 28)
        return Math.max(4, (data[idx] / 255) * 52)
      })
      setAudioLevels(levels)
      animRef.current = requestAnimationFrame(tick)
    }
    tick()
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new AudioContext()
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      analyserRef.current = analyser
      animateLevels(analyser)

      const recorder = new MediaRecorder(stream)
      mediaRecorder.current = recorder
      audioChunks.current = []
      recorder.ondataavailable = (e) => { if (e.data.size > 0) audioChunks.current.push(e.data) }
      recorder.onstop = async () => {
        cancelAnimationFrame(animRef.current)
        setAudioLevels(Array(28).fill(4))
        stream.getTracks().forEach(t => t.stop())
        const webmBlob = new Blob(audioChunks.current, { type: 'audio/webm' })
        try {
          const wavFile = await convertToWav(webmBlob)
          await handleSubmit(wavFile)
        } catch {
          setError('Audio processing failed. Please try again.')
        }
      }
      recorder.start(100)
      setIsRecording(true)
      setRecordingSeconds(0)
      timerRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000)
    } catch {
      setError('Microphone access denied. Please allow microphone permission in your browser.')
    }
  }

  function stopRecording() {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop()
      setIsRecording(false)
      setMode('processing')
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }

  async function convertToWav(blob: Blob): Promise<File> {
    const arrayBuffer = await blob.arrayBuffer()
    const audioCtx = new AudioContext()
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)
    const samples = audioBuffer.getChannelData(0)
    const buffer = new ArrayBuffer(44 + samples.length * 2)
    const view = new DataView(buffer)
    function writeString(offset: number, str: string) {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
    }
    writeString(0, 'RIFF')
    view.setUint32(4, 36 + samples.length * 2, true)
    writeString(8, 'WAVE'); writeString(12, 'fmt ')
    view.setUint32(16, 16, true); view.setUint16(20, 1, true)
    view.setUint16(22, 1, true); view.setUint32(24, audioBuffer.sampleRate, true)
    view.setUint32(28, audioBuffer.sampleRate * 2, true)
    view.setUint16(32, 2, true); view.setUint16(34, 16, true)
    writeString(36, 'data'); view.setUint32(40, samples.length * 2, true)
    let offset = 44
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
    }
    return new File([buffer], 'mic-recording.wav', { type: 'audio/wav' })
  }

  const fmt = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`

  const isLoading = mode === 'uploading' || mode === 'processing'

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap');

        .vd-page{
          font-family:'Sora',sans-serif;
          min-height:100vh;
          background:linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 40%,#dce8ff 100%);
          padding:36px 24px;
        }

        .vd-inner{ max-width:740px; margin:0 auto; }

        /* HERO */
        .vd-hero{ text-align:center; margin-bottom:32px; }
        .vd-hero-badge{display:inline-flex;align-items:center;gap:7px;background:rgba(37,99,235,.09);border:1px solid rgba(37,99,235,.2);border-radius:100px;padding:5px 14px 5px 8px;margin-bottom:18px}
        .vd-hero-badge-dot{width:26px;height:26px;border-radius:50%;background:linear-gradient(135deg,#1d4ed8,#3b82f6);display:flex;align-items:center;justify-content:center;box-shadow:0 0 10px rgba(59,130,246,.4)}
        .vd-hero-badge-label{font-size:11px;font-weight:600;color:#1d4ed8;letter-spacing:.6px;text-transform:uppercase}
        .vd-hero h1{font-size:30px;font-weight:800;color:#0f172a;letter-spacing:-1px;margin-bottom:8px}
        .vd-hero h1 span{background:linear-gradient(90deg,#1d4ed8,#7c3aed);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
        .vd-hero p{font-size:13.5px;color:#64748b;max-width:480px;margin:0 auto;line-height:1.6}

        /* STAT PILLS */
        .vd-stats{display:flex;gap:10px;margin-bottom:26px;justify-content:center;flex-wrap:wrap}
        .vd-stat-pill{display:flex;align-items:center;gap:7px;background:#fff;border:1px solid #e0eaff;border-radius:100px;padding:7px 14px;font-size:12px;color:#334155;font-weight:500;box-shadow:0 1px 4px rgba(37,99,235,.07)}
        .vd-dot{width:7px;height:7px;border-radius:50%}

        /* TABS */
        .vd-tabs{display:flex;background:#fff;border:1px solid #e0eaff;border-radius:14px;padding:4px;margin-bottom:20px;box-shadow:0 2px 12px rgba(37,99,235,.07)}
        .vd-tab{flex:1;height:42px;border:none;border-radius:10px;font-family:'Sora',sans-serif;font-size:13px;font-weight:600;cursor:pointer;transition:all .22s;color:#64748b;background:transparent;display:flex;align-items:center;justify-content:center;gap:7px}
        .vd-tab.active{background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;box-shadow:0 3px 12px rgba(37,99,235,.35)}

        /* CARD */
        .vd-card{background:#fff;border:1px solid #e0eaff;border-radius:18px;padding:26px;margin-bottom:16px;box-shadow:0 2px 16px rgba(37,99,235,.06)}

        /* DROPZONE */
        .vd-drop{border:2px dashed #c7d9f8;border-radius:14px;padding:44px 24px;text-align:center;cursor:pointer;transition:all .22s;background:linear-gradient(155deg,#f8fbff,#eef5ff)}
        .vd-drop:hover,.vd-drop.drag{border-color:#2563eb;background:linear-gradient(155deg,#eff6ff,#dbeafe)}
        .vd-drop.has-file{border-color:#16a34a;background:linear-gradient(155deg,#f0fdf4,#dcfce7);border-style:solid}
        .vd-drop-icon{width:60px;height:60px;border-radius:50%;background:linear-gradient(135deg,rgba(37,99,235,.1),rgba(124,58,237,.08));display:flex;align-items:center;justify-content:center;margin:0 auto 16px;transition:transform .22s}
        .vd-drop:hover .vd-drop-icon{transform:translateY(-3px) scale(1.05)}
        .vd-drop-icon.success{background:linear-gradient(135deg,#16a34a,#22c55e)}
        .vd-drop-title{font-size:15px;font-weight:700;color:#0f172a;margin-bottom:5px}
        .vd-drop-sub{font-size:12.5px;color:#64748b;margin-bottom:14px}
        .vd-formats{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
        .vd-fmt{padding:3px 10px;background:rgba(37,99,235,.07);border:1px solid rgba(37,99,235,.15);border-radius:100px;font-size:11px;color:#1d4ed8;font-weight:600}
        .vd-file-name{font-size:15px;font-weight:700;color:#0f172a;margin-bottom:3px}
        .vd-file-size{font-size:12px;color:#16a34a;font-weight:500}
        .vd-file-change{font-size:11px;color:#94a3b8;margin-top:6px}

        /* BUTTONS */
        .vd-analyse-btn{width:100%;height:52px;border:none;border-radius:13px;background:linear-gradient(135deg,#1e40af,#2563eb,#3b82f6);color:#fff;font-family:'Sora',sans-serif;font-size:15px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:9px;margin-top:16px;transition:transform .18s,box-shadow .18s;box-shadow:0 4px 16px rgba(37,99,235,.38);position:relative;overflow:hidden}
        .vd-analyse-btn::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.15),transparent 55%);pointer-events:none}
        .vd-analyse-btn:hover{transform:translateY(-1px);box-shadow:0 8px 24px rgba(37,99,235,.45)}
        .vd-analyse-btn:active{transform:scale(.99)}
        .vd-analyse-btn:disabled{opacity:.55;cursor:not-allowed;transform:none}

        .vd-rec-btn{height:52px;padding:0 36px;border:none;border-radius:13px;font-family:'Sora',sans-serif;font-size:14.5px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:9px;transition:transform .18s,box-shadow .18s;position:relative;overflow:hidden}
        .vd-rec-btn::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.15),transparent 55%);pointer-events:none}
        .vd-rec-btn:hover{transform:translateY(-1px)}
        .vd-rec-btn:active{transform:scale(.99)}
        .vd-rec-btn:disabled{opacity:.55;cursor:not-allowed;transform:none}
        .vd-rec-btn.start{background:linear-gradient(135deg,#1e40af,#2563eb,#3b82f6);color:#fff;box-shadow:0 4px 16px rgba(37,99,235,.38)}
        .vd-rec-btn.stop{background:linear-gradient(135deg,#991b1b,#dc2626,#ef4444);color:#fff;box-shadow:0 4px 16px rgba(220,38,38,.38)}

        /* RECORD */
        .vd-waveform{display:flex;align-items:center;justify-content:center;gap:3px;height:64px;margin-bottom:28px}
        .vd-wbar{width:4px;border-radius:2px;transition:height .08s ease;background:#c7d9f8}
        .vd-wbar.rec{background:linear-gradient(to top,#ef4444,#f87171)}
        .vd-timer{font-size:34px;font-weight:800;color:#0f172a;letter-spacing:-1px;margin-bottom:6px;font-variant-numeric:tabular-nums}
        .vd-rec-label{display:flex;align-items:center;justify-content:center;gap:7px;font-size:13px;color:#ef4444;font-weight:600;margin-bottom:22px}
        .vd-rec-dot{width:8px;height:8px;border-radius:50%;background:#ef4444;animation:vd-blink 1s ease-in-out infinite}
        .vd-rec-hint{font-size:12.5px;color:#64748b;margin-bottom:20px;line-height:1.55;text-align:center}

        /* PROCESSING */
        .vd-proc-card{background:#fff;border:1px solid #e0eaff;border-radius:18px;padding:30px 26px;margin-bottom:16px;box-shadow:0 2px 16px rgba(37,99,235,.06)}
        .vd-proc-header{display:flex;align-items:center;gap:14px;margin-bottom:26px}
        .vd-proc-spinner{width:44px;height:44px;border-radius:50%;border:3px solid #e0eaff;border-top-color:#2563eb;animation:vd-spin .8s linear infinite;flex-shrink:0}
        .vd-proc-title{font-size:16px;font-weight:700;color:#0f172a}
        .vd-proc-sub{font-size:12.5px;color:#64748b;margin-top:2px}
        .vd-proc-steps{display:flex;flex-direction:column;gap:10px}
        .vd-proc-step{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:10px;transition:all .3s}
        .vd-proc-step.done{background:rgba(22,163,74,.07);border:1px solid rgba(22,163,74,.15)}
        .vd-proc-step.active{background:linear-gradient(135deg,rgba(37,99,235,.07),rgba(124,58,237,.05));border:1px solid rgba(37,99,235,.2)}
        .vd-proc-step.pending{background:#f8faff;border:1px solid #e8f0ff}
        .vd-proc-step-icon{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:12px;font-weight:700;transition:all .3s}
        .vd-proc-step-icon.done{background:#16a34a;color:#fff}
        .vd-proc-step-icon.active{background:linear-gradient(135deg,#1d4ed8,#3b82f6);color:#fff;animation:vd-pulse 1.4s ease-in-out infinite}
        .vd-proc-step-icon.pending{background:#e8f0ff;color:#94a3b8}
        .vd-proc-step-label{font-size:13.5px;font-weight:600;transition:color .3s}
        .vd-proc-step-label.done{color:#15803d}
        .vd-proc-step-label.active{color:#1d4ed8}
        .vd-proc-step-label.pending{color:#94a3b8}
        .vd-progress-bg{height:5px;background:#e8f0ff;border-radius:3px;overflow:hidden}
        .vd-progress-bar{height:100%;background:linear-gradient(90deg,#1d4ed8,#7c3aed);border-radius:3px;transition:width .5s ease}

        /* ERROR */
        .vd-error{display:flex;align-items:flex-start;gap:12px;padding:16px 18px;background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2);border-radius:14px;margin-bottom:16px}
        .vd-error-icon{width:32px;height:32px;border-radius:50%;background:rgba(220,38,38,.1);display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .vd-error-title{font-size:13.5px;font-weight:700;color:#b91c1c;margin-bottom:2px}
        .vd-error-msg{font-size:12.5px;color:#dc2626;line-height:1.5}

        /* TIPS */
        .vd-tips{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:4px}
        .vd-tip{background:#fff;border:1px solid #e8f0ff;border-radius:14px;padding:16px;text-align:center}
        .vd-tip-icon{width:36px;height:36px;border-radius:50%;margin:0 auto 10px;display:flex;align-items:center;justify-content:center}
        .vd-tip-title{font-size:12px;font-weight:700;color:#0f172a;margin-bottom:3px}
        .vd-tip-desc{font-size:11px;color:#64748b;line-height:1.5}

        @keyframes vd-spin{to{transform:rotate(360deg)}}
        @keyframes vd-blink{0%,100%{opacity:1}50%{opacity:.3}}
        @keyframes vd-pulse{0%,100%{box-shadow:0 0 0 0 rgba(37,99,235,.4)}50%{box-shadow:0 0 0 6px rgba(37,99,235,0)}}
        @keyframes vd-fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .vd-fade{animation:vd-fade .3s ease both}

        @media(max-width:600px){
          .vd-tips{grid-template-columns:1fr}
          .vd-stats{gap:8px}
          .vd-hero h1{font-size:24px}
        }
      `}</style>

      <div className="vd-page">
        <div className="vd-inner">

          {/* Hero */}
          <div className="vd-hero">
            <div className="vd-hero-badge">
              <div className="vd-hero-badge-dot">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                  <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2"
                    stroke="white" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </div>
              <span className="vd-hero-badge-label">AI Voice Detection</span>
            </div>
            <h1>Voice <span>Authenticity</span> Detector</h1>
            <p>Upload an audio file or record live to detect if a voice is human or AI-generated — results in under 120 ms.</p>
          </div>

          {/* Stat pills */}
          <div className="vd-stats">
            {[
              { dot: '#2563eb', text: '99.4% accuracy' },
              { dot: '#16a34a', text: '120 ms avg latency' },
              { dot: '#7c3aed', text: '50M+ calls analysed' },
            ].map(s => (
              <div className="vd-stat-pill" key={s.text}>
                <div className="vd-dot" style={{ background: s.dot }} />
                {s.text}
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="vd-tabs">
            <button className={`vd-tab ${tab === 'upload' ? 'active' : ''}`}
              onClick={() => setTab('upload')}>
              <UploadSVG color={tab === 'upload' ? 'white' : '#64748b'} />
              Upload file
            </button>
            <button className={`vd-tab ${tab === 'record' ? 'active' : ''}`}
              onClick={() => setTab('record')}>
              <MicSVG color={tab === 'record' ? 'white' : '#64748b'} />
              Record mic
            </button>
          </div>

          {/* Upload panel */}
          {tab === 'upload' && (
            <div className="vd-fade">
              <div className="vd-card">
                <div
                  {...getRootProps()}
                  className={`vd-drop ${isDragActive ? 'drag' : ''} ${selectedFile ? 'has-file' : ''}`}
                >
                  <input {...getInputProps()} />
                  <div className={`vd-drop-icon ${selectedFile ? 'success' : ''}`}>
                    {selectedFile ? <CheckSVG /> : <UploadSVG />}
                  </div>
                  {selectedFile ? (
                    <div>
                      <div className="vd-file-name">{selectedFile.name}</div>
                      <div className="vd-file-size">
                        ✓ {(selectedFile.size / 1024 / 1024).toFixed(2)} MB — ready to analyse
                      </div>
                      <div className="vd-file-change">Click to change file</div>
                    </div>
                  ) : (
                    <div>
                      <div className="vd-drop-title">
                        {isDragActive ? 'Drop your audio file here' : 'Drag & drop audio file'}
                      </div>
                      <div className="vd-drop-sub">or click to browse from your computer</div>
                      <div className="vd-formats">
                        {['WAV', 'MP3', 'OGG', 'FLAC', 'M4A'].map(f => (
                          <span className="vd-fmt" key={f}>{f}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {selectedFile && !isLoading && (
                  <button
                    className="vd-analyse-btn"
                    onClick={() => handleSubmit(selectedFile)}
                  >
                    <SearchSVG /> Analyse voice
                  </button>
                )}
              </div>

              {/* Tips */}
              <div className="vd-tips">
                {[
                  {
                    bg: 'rgba(37,99,235,.08)', stroke: '#2563eb',
                    d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
                    title: 'Clear audio',
                    desc: 'Use recordings with minimal background noise for best accuracy',
                  },
                  {
                    bg: 'rgba(124,58,237,.08)', stroke: '#7c3aed',
                    d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
                    title: '3 sec minimum',
                    desc: 'Longer clips improve detection confidence significantly',
                  },
                  {
                    bg: 'rgba(22,163,74,.08)', stroke: '#16a34a',
                    d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
                    title: 'Any format',
                    desc: 'We auto-convert WAV, MP3, FLAC, M4A and more',
                  },
                ].map((t, i) => (
                  <div className="vd-tip" key={i}>
                    <div className="vd-tip-icon" style={{ background: t.bg }}>
                      {i === 0 && (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={t.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                      )}
                      {i === 1 && (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={t.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
                        </svg>
                      )}
                      {i === 2 && (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={t.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                        </svg>
                      )}
                    </div>
                    <div className="vd-tip-title">{t.title}</div>
                    <div className="vd-tip-desc">{t.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Record panel */}
          {tab === 'record' && (
            <div className="vd-card vd-fade" style={{ textAlign: 'center' }}>
              <div className="vd-waveform">
                {audioLevels.map((h, i) => (
                  <div
                    key={i}
                    className={`vd-wbar ${isRecording ? 'rec' : ''}`}
                    style={{ height: Math.round(h) }}
                  />
                ))}
              </div>

              {isRecording ? (
                <div>
                  <div className="vd-timer">{fmt(recordingSeconds)}</div>
                  <div className="vd-rec-label">
                    <div className="vd-rec-dot" />
                    Recording in progress
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <button className="vd-rec-btn stop" onClick={stopRecording}>
                      <StopSVG /> Stop & analyse
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="vd-rec-hint">
                    Record at least 3 seconds for accurate detection.<br />
                    Your mic will be used only during recording.
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <button
                      className="vd-rec-btn start"
                      onClick={startRecording}
                      disabled={isLoading}
                    >
                      <MicSVG /> Start recording
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Processing */}
          {isLoading && (
            <div className="vd-proc-card vd-fade">
              <div className="vd-proc-header">
                <div className="vd-proc-spinner" />
                <div>
                  <div className="vd-proc-title">Analysing your audio…</div>
                  <div className="vd-proc-sub">Running neural ensemble — please wait</div>
                </div>
              </div>
              <div className="vd-proc-steps">
                {STEPS.map((step, i) => {
                  const state = i < processingStep ? 'done' : i === processingStep ? 'active' : 'pending'
                  return (
                    <div key={i} className={`vd-proc-step ${state}`}>
                      <div className={`vd-proc-step-icon ${state}`}>
                        {i < processingStep ? (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"
                            stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        ) : (
                          <span style={{ color: state === 'active' ? 'white' : '#94a3b8' }}>
                            {i + 1}
                          </span>
                        )}
                      </div>
                      <span className={`vd-proc-step-label ${state}`}>{step}</span>
                    </div>
                  )
                })}
              </div>
              <div style={{ marginTop: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 500 }}>Progress</span>
                  <span style={{ fontSize: 11.5, color: '#1d4ed8', fontWeight: 700 }}>
                    {Math.round((processingStep / STEPS.length) * 100)}%
                  </span>
                </div>
                <div className="vd-progress-bg">
                  <div
                    className="vd-progress-bar"
                    style={{ width: `${Math.round((processingStep / STEPS.length) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="vd-error vd-fade">
              <div className="vd-error-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                  stroke="#dc2626" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <div>
                <div className="vd-error-title">Detection failed</div>
                <div className="vd-error-msg">{error}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}