import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { authApi } from '@/api/client'
import { useAuthStore } from '@/store/authStore'

interface FormData {
  email: string
  password: string
  confirmPassword: string
  full_name?: string
}

/* ── tiny inline SVGs ──────────────────────────────────────── */
const WaveformSVG = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
    <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2"
      stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const EyeSVG = ({ open }: { open: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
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

/* ── onboarding steps for left panel ──────────────────────── */
const STEPS = [
  {
    n: '1',
    title: 'Create your free account',
    desc: 'No credit card required · up and running in 60 seconds',
  },
  {
    n: '2',
    title: 'Upload or stream audio',
    desc: 'Drag-and-drop files or connect your live call pipeline via API',
  },
  {
    n: '3',
    title: 'Get instant verdicts',
    desc: 'Real or synthetic — results in under 120 ms with confidence scores',
  },
]

const STATS = [
  { value: '99.4%', label: 'Detection accuracy' },
  { value: '50 M+', label: 'Calls analysed' },
  { value: 'Free', label: 'To get started' },
]

const CHIPS = [
  {
    label: 'SOC 2 certified',
    icon: <svg width="10" height="10" viewBox="0 0 24 24" fill="none"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  },
  {
    label: 'E2E encrypted',
    icon: <svg width="10" height="10" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="#1d4ed8" strokeWidth="2" /><path d="M7 11V7a5 5 0 0110 0v4" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" /></svg>,
  },
  {
    label: 'No credit card needed',
    icon: <svg width="10" height="10" viewBox="0 0 24 24" fill="none"><path d="M22 11.08V12a10 10 0 11-5.93-9.14" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><polyline points="22 4 12 14.01 9 11.01" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  },
  {
    label: '99.9% uptime',
    icon: <svg width="10" height="10" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="#1d4ed8" strokeWidth="2" /><polyline points="12 6 12 12 16 14" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" /></svg>,
  },
]

/* ── component ─────────────────────────────────────────────── */
export default function RegisterPage() {
  const navigate = useNavigate()
  const { setTokens, setUser } = useAuthStore()
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [mounted, setMounted] = useState(false)

  const { register, handleSubmit, watch, formState: { errors } } = useForm<FormData>()
  const password = watch('password')

  useEffect(() => { setMounted(true) }, [])

  async function onSubmit(data: FormData) {
    setLoading(true)
    setServerError('')
    try {
      await authApi.register({ email: data.email, password: data.password, full_name: data.full_name })
      const loginRes = await authApi.login(data.email, data.password)
      setTokens(loginRes.data.access_token, loginRes.data.refresh_token)
      const me = await authApi.me()
      setUser(me.data)
      navigate('/detect')
    } catch (err: any) {
      setServerError(err.response?.data?.detail || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700;800&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

        .vx-page{display:flex;min-height:100vh;font-family:'Sora',sans-serif;overflow:hidden}

        /* ── LEFT ── */
        .vx-left{
          flex:1.1;
          background:linear-gradient(145deg,#020c24 0%,#051535 20%,#0a2060 45%,#1040a8 75%,#1a55cc 100%);
          display:flex;flex-direction:column;justify-content:center;
          padding:60px 56px;position:relative;overflow:hidden;
        }
        .vx-grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
        .vx-orb{position:absolute;border-radius:50%;filter:blur(70px);pointer-events:none}
        .vx-orb-1{width:500px;height:500px;background:radial-gradient(circle,rgba(59,130,246,.24) 0%,transparent 70%);top:-160px;right:-100px;animation:orbA 14s ease-in-out infinite}
        .vx-orb-2{width:360px;height:360px;background:radial-gradient(circle,rgba(99,102,241,.2) 0%,transparent 70%);bottom:-100px;left:-70px;animation:orbB 11s ease-in-out infinite}
        .vx-orb-3{width:220px;height:220px;background:radial-gradient(circle,rgba(14,165,233,.18) 0%,transparent 70%);top:55%;left:55%;animation:orbC 9s ease-in-out infinite}
        .vx-left-inner{position:relative;z-index:2}

        .vx-badge{display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.13);border-radius:100px;padding:6px 14px 6px 8px;margin-bottom:30px}
        .vx-badge-dot{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#1d4ed8,#60a5fa);display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(96,165,250,.55)}
        .vx-badge-label{font-size:11px;font-weight:500;color:rgba(255,255,255,.7);letter-spacing:.6px;text-transform:uppercase}

        .vx-brand-title{font-size:clamp(40px,4.5vw,56px);font-weight:800;color:#fff;letter-spacing:-2.5px;line-height:1;margin-bottom:8px}
        .vx-brand-title span{background:linear-gradient(90deg,#60a5fa,#a78bfa,#38bdf8);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
        .vx-tagline{font-size:11px;font-weight:500;letter-spacing:1.2px;text-transform:uppercase;color:rgba(148,163,184,.5);margin-bottom:14px}
        .vx-desc{font-size:13.5px;color:rgba(148,163,184,.75);line-height:1.65;max-width:360px;margin-bottom:36px}

        .vx-steps{display:flex;flex-direction:column;margin-bottom:40px}
        .vx-step{display:flex;align-items:flex-start;gap:14px;padding:14px 0;border-bottom:1px solid rgba(255,255,255,.06)}
        .vx-step:last-child{border-bottom:none}
        .vx-step-num{width:28px;height:28px;border-radius:50%;background:rgba(59,130,246,.18);border:1px solid rgba(59,130,246,.35);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;color:#60a5fa;flex-shrink:0;margin-top:1px}
        .vx-step-title{font-size:13.5px;font-weight:600;color:#fff;margin-bottom:3px}
        .vx-step-desc{font-size:12px;color:rgba(148,163,184,.6);line-height:1.4}

        .vx-stats{display:flex;gap:24px;align-items:center}
        .vx-stat-num{font-size:22px;font-weight:700;color:#fff;letter-spacing:-1px}
        .vx-stat-label{font-size:11px;color:rgba(148,163,184,.5);margin-top:2px}
        .vx-stat-div{width:1px;background:rgba(255,255,255,.1);align-self:stretch}

        /* ── RIGHT ── */
        .vx-right{
          flex:1;
          background:linear-gradient(155deg,#ffffff 0%,#f0f6ff 40%,#e0ecff 80%,#d0e2ff 100%);
          display:flex;align-items:center;justify-content:center;
          padding:44px 48px;position:relative;overflow:hidden;
        }
        .vx-right::before{content:'';position:absolute;top:0;left:0;width:1px;height:100%;background:linear-gradient(to bottom,transparent,rgba(59,130,246,.18),rgba(96,165,250,.32),rgba(59,130,246,.18),transparent)}
        .vx-right-orb-a{position:absolute;border-radius:50%;filter:blur(55px);pointer-events:none;width:320px;height:320px;background:radial-gradient(circle,rgba(59,130,246,.09) 0%,transparent 70%);top:-90px;right:-70px}
        .vx-right-orb-b{position:absolute;border-radius:50%;filter:blur(55px);pointer-events:none;width:220px;height:220px;background:radial-gradient(circle,rgba(99,102,241,.07) 0%,transparent 70%);bottom:-50px;left:30px}

        .vx-form-wrap{position:relative;z-index:2;width:100%;max-width:360px;opacity:0;transform:translateY(20px);transition:opacity .65s cubic-bezier(.22,1,.36,1),transform .65s cubic-bezier(.22,1,.36,1)}
        .vx-form-wrap.ready{opacity:1;transform:translateY(0)}

        .vx-mini-logo{display:flex;align-items:center;gap:9px;margin-bottom:22px}
        .vx-mini-logo-icon{width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,#1d4ed8,#3b82f6);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(59,130,246,.36)}
        .vx-mini-logo-name{font-size:15px;font-weight:700;color:#0f172a;letter-spacing:-.3px}

        .vx-form-heading{font-size:23px;font-weight:700;color:#0f172a;letter-spacing:-.6px;margin-bottom:4px}
        .vx-form-sub{font-size:12.5px;color:#64748b;margin-bottom:22px}

        .vx-field{margin-bottom:14px}
        .vx-label{display:block;font-size:11px;font-weight:600;color:#64748b;margin-bottom:6px;letter-spacing:.5px;text-transform:uppercase}
        .vx-label-opt{font-size:10px;font-weight:400;color:#94a3b8;text-transform:none;letter-spacing:0;margin-left:4px}

        .vx-input{width:100%;height:46px;background:#fff;border:1.5px solid #dde6f5;border-radius:10px;padding:0 14px;font-family:'Sora',sans-serif;font-size:13px;color:#0f172a;outline:none;transition:border-color .2s,box-shadow .2s}
        .vx-input::placeholder{color:#94a3b8}
        .vx-input:focus{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.12)}
        .vx-input.error{border-color:#f87171;box-shadow:0 0 0 3px rgba(239,68,68,.1)}

        .vx-pw-wrap{position:relative}
        .vx-pw-wrap .vx-input{padding-right:42px}
        .vx-eye{position:absolute;right:12px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;color:#94a3b8;display:flex;align-items:center;padding:4px;border-radius:5px;transition:color .2s}
        .vx-eye:hover{color:#475569}

        .vx-row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}

        .vx-error-text{font-size:11.5px;color:#ef4444;margin-top:4px}

        .vx-server-error{display:flex;align-items:flex-start;gap:9px;padding:12px 14px;background:rgba(239,68,68,.07);border:1px solid rgba(239,68,68,.22);border-radius:10px;margin-bottom:14px;font-size:12.5px;color:#dc2626;line-height:1.5}
        .vx-err-dot{width:6px;height:6px;border-radius:50%;background:#f87171;flex-shrink:0;margin-top:4px}

        .vx-submit{width:100%;height:50px;border:none;border-radius:12px;background:linear-gradient(135deg,#1e40af 0%,#2563eb 50%,#3b82f6 100%);color:#fff;font-family:'Sora',sans-serif;font-size:14px;font-weight:600;cursor:pointer;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:8px;margin-top:14px;transition:transform .18s,box-shadow .18s,opacity .18s;box-shadow:0 4px 18px rgba(37,99,235,.38),0 1px 4px rgba(37,99,235,.2)}
        .vx-submit::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.16) 0%,transparent 55%);pointer-events:none}
        .vx-submit:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 8px 26px rgba(37,99,235,.45)}
        .vx-submit:active:not(:disabled){transform:scale(.99)}
        .vx-submit:disabled{opacity:.6;cursor:not-allowed}

        .vx-spin{width:17px;height:17px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite}

        .vx-chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:16px}
        .vx-chip{display:flex;align-items:center;gap:5px;padding:4px 10px;background:rgba(59,130,246,.07);border:1px solid rgba(59,130,246,.16);border-radius:100px;font-size:10.5px;color:#1d4ed8;font-weight:500}

        .vx-foot{text-align:center;font-size:12.5px;color:#64748b;margin-top:16px}
        .vx-foot a{color:#2563eb;font-weight:600;text-decoration:none}
        .vx-foot a:hover{color:#1d4ed8}

        @keyframes orbA{0%,100%{transform:translate(0,0)}50%{transform:translate(-30px,22px)}}
        @keyframes orbB{0%,100%{transform:translate(0,0)}50%{transform:translate(22px,-28px)}}
        @keyframes orbC{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-48%,-52%)}}
        @keyframes spin{to{transform:rotate(360deg)}}

        @media(max-width:900px){
          .vx-page{flex-direction:column}
          .vx-left{padding:48px 32px;min-height:auto}
          .vx-brand-title{font-size:38px}
          .vx-right{padding:44px 32px}
          .vx-form-wrap{max-width:100%}
          .vx-row2{grid-template-columns:1fr}
        }
        @media(max-width:480px){
          .vx-left{padding:32px 20px}
          .vx-right{padding:32px 20px}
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
              Join thousands of teams using VoxyShield to detect synthetic voices, deepfakes, and
              AI-generated audio — in real time, at enterprise scale.
            </p>

            <div className="vx-steps">
              {STEPS.map((s) => (
                <div className="vx-step" key={s.n}>
                  <div className="vx-step-num">{s.n}</div>
                  <div>
                    <p className="vx-step-title">{s.title}</p>
                    <p className="vx-step-desc">{s.desc}</p>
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

        {/* ── RIGHT: Registration form ── */}
        <div className="vx-right">
          <div className="vx-right-orb-a" />
          <div className="vx-right-orb-b" />

          <div className={`vx-form-wrap ${mounted ? 'ready' : ''}`}>
            <div className="vx-mini-logo">
              <div className="vx-mini-logo-icon"><WaveformSVG /></div>
              <span className="vx-mini-logo-name">VoxyShield</span>
            </div>

            <h2 className="vx-form-heading">Create your account</h2>
            <p className="vx-form-sub">Start detecting AI-generated voices — free forever</p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate>

              {/* Full name */}
              <div className="vx-field">
                <label className="vx-label">
                  Full name <span className="vx-label-opt">(Required)</span>
                </label>
                <input
                  type="text"
                  className="vx-input"
                  placeholder="Jane Smith"
                  autoComplete="name"
                  {...register('full_name', { required: 'Name is required' })}
                />
              </div>

              {/* Email */}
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

              {/* Password + Confirm — side by side */}
              <div className="vx-row2">
                <div className="vx-field">
                  <label className="vx-label">Password</label>
                  <div className="vx-pw-wrap">
                    <input
                      type={showPw ? 'text' : 'password'}
                      className={`vx-input ${errors.password ? 'error' : ''}`}
                      placeholder="Min. 8 chars"
                      autoComplete="new-password"
                      {...register('password', {
                        required: 'Password is required',
                        minLength: { value: 8, message: 'At least 8 characters' },
                      })}
                    />
                    <button type="button" className="vx-eye"
                      onClick={() => setShowPw(p => !p)} tabIndex={-1}
                      aria-label={showPw ? 'Hide password' : 'Show password'}>
                      <EyeSVG open={showPw} />
                    </button>
                  </div>
                  {errors.password && <p className="vx-error-text">{errors.password.message}</p>}
                </div>

                <div className="vx-field">
                  <label className="vx-label">Confirm</label>
                  <div className="vx-pw-wrap">
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      className={`vx-input ${errors.confirmPassword ? 'error' : ''}`}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      {...register('confirmPassword', {
                        required: 'Please confirm',
                        validate: v => v === password || 'Passwords do not match',
                      })}
                    />
                    <button type="button" className="vx-eye"
                      onClick={() => setShowConfirm(p => !p)} tabIndex={-1}
                      aria-label={showConfirm ? 'Hide' : 'Show'}>
                      <EyeSVG open={showConfirm} />
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="vx-error-text">{errors.confirmPassword.message}</p>
                  )}
                </div>
              </div>

              {serverError && (
                <div className="vx-server-error">
                  <div className="vx-err-dot" />
                  <span>{serverError}</span>
                </div>
              )}

              <button type="submit" className="vx-submit" disabled={loading}>
                {loading ? (
                  <><span className="vx-spin" /> Creating account…</>
                ) : (
                  <>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none"
                      stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <line x1="19" y1="8" x2="19" y2="14" />
                      <line x1="22" y1="11" x2="16" y2="11" />
                    </svg>
                    Create free account
                  </>
                )}
              </button>
            </form>

            <div className="vx-chips">
              {CHIPS.map(c => (
                <div className="vx-chip" key={c.label}>{c.icon}{c.label}</div>
              ))}
            </div>

            <p className="vx-foot">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </>
  )
}