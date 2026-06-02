import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { authApi } from '@/api/client'
import { useAuthStore } from '@/store/authStore'

interface FormData { email: string; password: string }

const WaveformSVG = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2"
      stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const EyeSVG = ({ open }: { open: boolean }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {open ? (
      <>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ) : (
      <>
        <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </>
    )}
  </svg>
)

const FEATURES = [
  {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" stroke="rgba(96,165,250,.85)" strokeWidth="1.5" />
        <path d="M8 12l3 3 5-5" stroke="rgba(96,165,250,.9)" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'Real-time Detection',
    desc: 'Analyse live audio streams in under 120 ms with 99.4% accuracy',
  },
  {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
          stroke="rgba(167,139,250,.85)" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'Deepfake Voice Guard',
    desc: 'Detect voice cloning from any generative AI model or TTS engine',
  },
  {
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"
          stroke="rgba(56,189,248,.85)" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    title: 'API-First Platform',
    desc: 'Drop-in SDK for web, mobile, and enterprise call-centre systems',
  },
]

const STATS = [
  { value: '99.4%', label: 'Detection accuracy' },
  { value: '120 ms', label: 'Avg. latency' },
  { value: '50 M+', label: 'Calls analysed' },
]

const CHIPS = [
  {
    label: 'SOC 2 certified',
    icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  },
  {
    label: 'E2E encrypted',
    icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="#1d4ed8" strokeWidth="2" /><path d="M7 11V7a5 5 0 0110 0v4" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" /></svg>,
  },
  {
    label: '99.9% uptime',
    icon: <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="#1d4ed8" strokeWidth="2" /><polyline points="12 6 12 12 16 14" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" /></svg>,
  },
]

export default function LoginPage() {
  const navigate = useNavigate()
  const { setTokens, setUser } = useAuthStore()
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [mounted, setMounted] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>()

  useEffect(() => { setMounted(true) }, [])

  async function onSubmit(data: FormData) {
    setLoading(true); setServerError('')
    try {
      const res = await authApi.login(data.email, data.password)
      setTokens(res.data.access_token, res.data.refresh_token)
      const me = await authApi.me()
      setUser(me.data)
      navigate('/detect')
    } catch (err: any) {
      setServerError(err.response?.data?.detail || 'Invalid email or password')
    } finally { setLoading(false) }
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700;800&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

        .vx-page{display:flex;min-height:100vh;font-family:'Sora',sans-serif;overflow:hidden}

        /* LEFT */
        .vx-left{
          flex:1.15;
          background:linear-gradient(145deg,#020c24 0%,#051535 20%,#0a2060 45%,#1040a8 75%,#1a55cc 100%);
          display:flex;flex-direction:column;justify-content:center;
          padding:60px 56px;position:relative;overflow:hidden;
        }
        .vx-grid{position:absolute;inset:0;
          background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),
            linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);
          background-size:44px 44px;pointer-events:none}
        .vx-orb{position:absolute;border-radius:50%;filter:blur(70px);pointer-events:none}
        .vx-orb-1{width:500px;height:500px;background:radial-gradient(circle,rgba(59,130,246,.24) 0%,transparent 70%);top:-160px;right:-100px;animation:orbA 14s ease-in-out infinite}
        .vx-orb-2{width:360px;height:360px;background:radial-gradient(circle,rgba(99,102,241,.2) 0%,transparent 70%);bottom:-100px;left:-70px;animation:orbB 11s ease-in-out infinite}
        .vx-orb-3{width:220px;height:220px;background:radial-gradient(circle,rgba(14,165,233,.18) 0%,transparent 70%);top:55%;left:55%;animation:orbC 9s ease-in-out infinite}
        .vx-left-inner{position:relative;z-index:2}
        .vx-badge{display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.13);border-radius:100px;padding:6px 14px 6px 8px;margin-bottom:34px}
        .vx-badge-dot{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#1d4ed8,#60a5fa);display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(96,165,250,.55)}
        .vx-badge-label{font-size:11px;font-weight:500;color:rgba(255,255,255,.7);letter-spacing:.6px;text-transform:uppercase}
        .vx-brand-title{font-size:clamp(42px,4.5vw,58px);font-weight:800;color:#fff;letter-spacing:-2.5px;line-height:1;margin-bottom:8px}
        .vx-brand-title span{background:linear-gradient(90deg,#60a5fa,#a78bfa,#38bdf8);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
        .vx-tagline{font-size:11px;font-weight:500;letter-spacing:1.2px;text-transform:uppercase;color:rgba(148,163,184,.5);margin-bottom:14px}
        .vx-desc{font-size:13.5px;color:rgba(148,163,184,.75);line-height:1.65;max-width:360px;margin-bottom:40px}
        .vx-features{display:flex;flex-direction:column;gap:18px;margin-bottom:44px}
        .vx-feat{display:flex;align-items:flex-start;gap:14px}
        .vx-feat-icon{width:40px;height:40px;border-radius:11px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .vx-feat-title{font-size:13.5px;font-weight:600;color:#fff;margin-bottom:3px}
        .vx-feat-desc{font-size:12px;color:rgba(148,163,184,.65);line-height:1.5}
        .vx-stats{display:flex;gap:28px;align-items:center}
        .vx-stat-num{font-size:24px;font-weight:700;color:#fff;letter-spacing:-1px}
        .vx-stat-label{font-size:11px;color:rgba(148,163,184,.5);margin-top:2px}
        .vx-stat-div{width:1px;background:rgba(255,255,255,.1);align-self:stretch}

        /* RIGHT */
        .vx-right{
          flex:1;
          background:linear-gradient(155deg,#ffffff 0%,#f0f6ff 40%,#e0ecff 80%,#d0e2ff 100%);
          display:flex;align-items:center;justify-content:center;
          padding:52px 48px;position:relative;overflow:hidden;
        }
        .vx-right::before{content:'';position:absolute;top:0;left:0;width:1px;height:100%;background:linear-gradient(to bottom,transparent,rgba(59,130,246,.18),rgba(96,165,250,.32),rgba(59,130,246,.18),transparent)}
        .vx-right-orb-a{position:absolute;border-radius:50%;filter:blur(55px);pointer-events:none;width:320px;height:320px;background:radial-gradient(circle,rgba(59,130,246,.09) 0%,transparent 70%);top:-90px;right:-70px}
        .vx-right-orb-b{position:absolute;border-radius:50%;filter:blur(55px);pointer-events:none;width:220px;height:220px;background:radial-gradient(circle,rgba(99,102,241,.07) 0%,transparent 70%);bottom:-50px;left:30px}
        .vx-form-wrap{position:relative;z-index:2;width:100%;max-width:360px;opacity:0;transform:translateY(20px);transition:opacity .65s cubic-bezier(.22,1,.36,1),transform .65s cubic-bezier(.22,1,.36,1)}
        .vx-form-wrap.ready{opacity:1;transform:translateY(0)}
        .vx-mini-logo{display:flex;align-items:center;gap:9px;margin-bottom:30px}
        .vx-mini-logo-icon{width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#1d4ed8,#3b82f6);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(59,130,246,.38)}
        .vx-mini-logo-name{font-size:16px;font-weight:700;color:#0f172a;letter-spacing:-.4px}
        .vx-form-heading{font-size:25px;font-weight:700;color:#0f172a;letter-spacing:-.6px;margin-bottom:5px}
        .vx-form-sub{font-size:13px;color:#64748b;margin-bottom:28px}
        .vx-field{margin-bottom:18px}
        .vx-label{display:block;font-size:11px;font-weight:600;color:#64748b;margin-bottom:7px;letter-spacing:.5px;text-transform:uppercase}
        .vx-input{width:100%;height:50px;background:#fff;border:1.5px solid #dde6f5;border-radius:11px;padding:0 16px;font-family:'Sora',sans-serif;font-size:13.5px;color:#0f172a;outline:none;transition:border-color .2s,box-shadow .2s}
        .vx-input::placeholder{color:#94a3b8}
        .vx-input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.13)}
        .vx-input.error{border-color:#f87171;box-shadow:0 0 0 3px rgba(239,68,68,.1)}
        .vx-pw-wrap{position:relative}
        .vx-pw-wrap .vx-input{padding-right:46px}
        .vx-eye{position:absolute;right:13px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;padding:4px;border-radius:6px;transition:color .2s}
        .vx-eye:hover{color:#475569}
        .vx-error-text{font-size:12px;color:#ef4444;margin-top:5px}
        .vx-forgot{display:block;text-align:right;font-size:12px;color:#3b82f6;font-weight:500;text-decoration:none;margin-top:6px}
        .vx-forgot:hover{color:#1d4ed8}
        .vx-server-error{display:flex;align-items:flex-start;gap:10px;padding:13px 15px;background:rgba(239,68,68,.07);border:1px solid rgba(239,68,68,.22);border-radius:10px;margin-top:16px;font-size:13px;color:#dc2626;line-height:1.5}
        .vx-err-dot{width:6px;height:6px;border-radius:50%;background:#f87171;flex-shrink:0;margin-top:5px}
        .vx-submit{width:100%;height:52px;border:none;border-radius:13px;background:linear-gradient(135deg,#1e40af 0%,#2563eb 50%,#3b82f6 100%);color:#fff;font-family:'Sora',sans-serif;font-size:14.5px;font-weight:600;cursor:pointer;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:20px;transition:transform .18s,box-shadow .18s,opacity .18s;box-shadow:0 4px 18px rgba(37,99,235,.38),0 1px 4px rgba(37,99,235,.2)}
        .vx-submit::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.17) 0%,transparent 55%);pointer-events:none}
        .vx-submit:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 8px 28px rgba(37,99,235,.45)}
        .vx-submit:active:not(:disabled){transform:scale(.99)}
        .vx-submit:disabled{opacity:.6;cursor:not-allowed}
        .vx-spin{width:18px;height:18px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite}
        .vx-or{display:flex;align-items:center;gap:10px;margin:20px 0}
        .vx-or-line{flex:1;height:1px;background:#e2eaf5}
        .vx-or-txt{font-size:11px;color:#94a3b8;letter-spacing:.4px}
        .vx-social{display:flex;gap:10px}
        .vx-soc{flex:1;height:44px;border:1.5px solid #dde6f5;border-radius:10px;background:#fff;display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;font-family:'Sora',sans-serif;font-size:12.5px;font-weight:500;color:#334155;transition:border-color .2s,background .2s}
        .vx-soc:hover{border-color:#3b82f6;background:#f0f6ff}
        .vx-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:20px}
        .vx-chip{display:flex;align-items:center;gap:5px;padding:5px 11px;background:rgba(59,130,246,.07);border:1px solid rgba(59,130,246,.18);border-radius:100px;font-size:11px;color:#1d4ed8;font-weight:500}
        .vx-foot{text-align:center;font-size:13px;color:#64748b;margin-top:20px}
        .vx-foot a{color:#2563eb;font-weight:600;text-decoration:none}
        .vx-foot a:hover{color:#1d4ed8}

        @keyframes orbA{0%,100%{transform:translate(0,0)}50%{transform:translate(-30px,22px)}}
        @keyframes orbB{0%,100%{transform:translate(0,0)}50%{transform:translate(22px,-28px)}}
        @keyframes orbC{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-48%,-52%)}}
        @keyframes spin{to{transform:rotate(360deg)}}

        @media(max-width:900px){
          .vx-page{flex-direction:column}
          .vx-left{padding:48px 32px;min-height:auto}
          .vx-brand-title{font-size:40px}
          .vx-right{padding:48px 32px}
          .vx-form-wrap{max-width:100%}
        }
        @media(max-width:480px){
          .vx-left{padding:36px 24px}
          .vx-right{padding:36px 20px}
          .vx-stats{gap:16px}
        }
      `}</style>

      <div className="vx-page">

        {/* ── LEFT: Brand panel ── */}
        <div className="vx-left">
          <div className="vx-grid" />
          <div className="vx-orb vx-orb-1" />
          <div className="vx-orb vx-orb-2" />
          <div className="vx-orb vx-orb-3" />

          <div className="vx-left-inner">
            <div className="vx-badge">
              <div className="vx-badge-dot"><WaveformSVG /></div>
              <span className="vx-badge-label">AI Voice Detection</span>
            </div>

            <h1 className="vx-brand-title">Voxy<span>Shield</span></h1>
            <p className="vx-tagline">Protect · Detect · Trust</p>
            <p className="vx-desc">
              The most advanced AI voice detection platform. Instantly identify synthetic audio,
              deepfakes, and voice cloning — before they cause harm to your business or customers.
            </p>

            <div className="vx-features">
              {FEATURES.map((f) => (
                <div className="vx-feat" key={f.title}>
                  <div className="vx-feat-icon">{f.icon}</div>
                  <div>
                    <p className="vx-feat-title">{f.title}</p>
                    <p className="vx-feat-desc">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="vx-stats">
              {STATS.map((s, i) => (
                <>
                  {i > 0 && <div className="vx-stat-div" key={`d${i}`} />}
                  <div key={s.label}>
                    <div className="vx-stat-num">{s.value}</div>
                    <div className="vx-stat-label">{s.label}</div>
                  </div>
                </>
              ))}
            </div>
          </div>
        </div>

        {/* ── RIGHT: Sign-in panel ── */}
        <div className="vx-right">
          <div className="vx-right-orb-a" />
          <div className="vx-right-orb-b" />

          <div className={`vx-form-wrap ${mounted ? 'ready' : ''}`}>
            <div className="vx-mini-logo">
              <div className="vx-mini-logo-icon"><WaveformSVG /></div>
              <span className="vx-mini-logo-name">VoxyShield</span>
            </div>

            <h2 className="vx-form-heading">Welcome back</h2>
            <p className="vx-form-sub">Sign in to your account to continue</p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="vx-field">
                <label className="vx-label">Email address</label>
                <input
                  type="email"
                  className={`vx-input ${errors.email ? 'error' : ''}`}
                  placeholder="you@company.com"
                  autoComplete="email"
                  {...register('email', { required: 'Email is required' })}
                />
                {errors.email && <p className="vx-error-text">{errors.email.message}</p>}
              </div>

              <div className="vx-field" style={{ marginBottom: 6 }}>
                <label className="vx-label">Password</label>
                <div className="vx-pw-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className={`vx-input ${errors.password ? 'error' : ''}`}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    {...register('password', { required: 'Password is required' })}
                  />
                  <button
                    type="button" className="vx-eye"
                    onClick={() => setShowPassword(p => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    <EyeSVG open={showPassword} />
                  </button>
                </div>
                {errors.password && <p className="vx-error-text">{errors.password.message}</p>}
              </div>

              <a href="#" className="vx-forgot">Forgot password?</a>

              {serverError && (
                <div className="vx-server-error">
                  <div className="vx-err-dot" />
                  <span>{serverError}</span>
                </div>
              )}

              <button type="submit" className="vx-submit" disabled={loading}>
                {loading ? (
                  <><span className="vx-spin" /> Authenticating…</>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                      stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4" />
                      <polyline points="10 17 15 12 10 7" />
                      <line x1="15" y1="12" x2="3" y2="12" />
                    </svg>
                    Sign in to VoxyShield
                  </>
                )}
              </button>
            </form>

            <div className="vx-or">
              <div className="vx-or-line" />
              <span className="vx-or-txt">OR CONTINUE WITH</span>
              <div className="vx-or-line" />
            </div>

            <div className="vx-social">
              <button className="vx-soc">
                <svg width="15" height="15" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Google
              </button>
              <button className="vx-soc">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="#334155">
                  <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03z" />
                </svg>
                Discord
              </button>
            </div>

            <div className="vx-chips">
              {CHIPS.map(c => (
                <div className="vx-chip" key={c.label}>{c.icon}{c.label}</div>
              ))}
            </div>

            <p className="vx-foot">
              No account? <Link to="/register">Create one free</Link>
            </p>
          </div>
        </div>
      </div>
    </>
  )
}