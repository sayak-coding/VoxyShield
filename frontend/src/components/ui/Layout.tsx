import { useState, useRef, useEffect } from 'react'
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { authApi } from '@/api/client'

/* ── Nav config ────────────────────────────────────────────── */
interface NavItem {
  to: string
  label: string
  icon: React.ReactNode
  badge?: string
  badgeColor?: 'red' | 'green' | 'blue'
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Main',
    items: [
      {
        to: '/detect', label: 'Detect voice',
        icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3z" /><path d="M19 10v2a7 7 0 01-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></svg>,
      },
      {
        to: '/dashboard', label: 'Dashboard',
        icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></svg>,
      },
      {
        to: '/history', label: 'History',
        icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>,
        
      },
      // {
      //   to: '/history', label: 'Results',
      //   icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>,
      // },
    ],
  },
  // {
  //   title: 'Analysis',
  //   items: [
  //     {
  //       to: '/dashboard', label: 'Live monitor',
  //       icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>,
  //       badge: 'Live', badgeColor: 'green',
  //     },
  //     {
  //       to: '/detect', label: 'Batch upload',
  //       icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>,
  //     },
  //   ],
  // },
  // {
  //   title: 'Settings',
  //   items: [
  //     {
  //       to: '/api-keys', label: 'API keys',
  //       icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg>,
  //       badge: '2', badgeColor: 'blue',
  //     },
  //     {
  //       to: '/settings', label: 'Settings',
  //       icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" /></svg>,
  //     },
  //   ],
  // },
]

/* ── badge styles ──────────────────────────────────────────── */
const BADGE_STYLES: Record<string, React.CSSProperties> = {
  red:   { background: 'rgba(220,38,38,.1)',   color: '#b91c1c', border: '1px solid rgba(220,38,38,.18)' },
  green: { background: 'rgba(34,197,94,.1)',   color: '#15803d', border: '1px solid rgba(34,197,94,.2)' },
  blue:  { background: 'rgba(37,99,235,.1)',   color: '#1d4ed8', border: '1px solid rgba(37,99,235,.18)' },
}

/* ── SectionLabel ──────────────────────────────────────────── */
function SectionLabel({ label, collapsed }: { label: string; collapsed: boolean }) {
  return (
    <div style={{
      fontSize: 9.5, fontWeight: 700, color: '#c7d9f8',
      letterSpacing: '.8px', textTransform: 'uppercase',
      padding: '0 8px', margin: '10px 0 5px',
      whiteSpace: 'nowrap', overflow: 'hidden',
      opacity: collapsed ? 0 : 1, transition: 'opacity .18s',
    }}>
      {label}
    </div>
  )
}

/* ── NavItemRow ────────────────────────────────────────────── */
function NavItemRow({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const location = useLocation()
  const isActive = location.pathname.startsWith(item.to)
  const [showTip, setShowTip] = useState(false)

  return (
    <NavLink to={item.to} style={{ textDecoration: 'none', display: 'block', marginBottom: 2 }}
      onMouseEnter={() => collapsed && setShowTip(true)}
      onMouseLeave={() => setShowTip(false)}
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '9px 10px', borderRadius: 10,
        background: isActive ? 'linear-gradient(135deg,rgba(37,99,235,.1),rgba(124,58,237,.06))' : 'transparent',
        color: isActive ? '#1d4ed8' : '#64748b',
        fontWeight: isActive ? 700 : 500, fontSize: 13,
        transition: 'all .18s', position: 'relative',
        border: isActive ? '1px solid rgba(37,99,235,.2)' : '1px solid transparent',
        justifyContent: collapsed ? 'center' : 'flex-start',
        overflow: 'hidden',
      }}
        onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLDivElement).style.background = '#f0f6ff'; (e.currentTarget as HTMLDivElement).style.color = '#1d4ed8'; (e.currentTarget as HTMLDivElement).style.borderColor = '#e0eaff' }}
        onMouseLeave={e => { if (!isActive) { (e.currentTarget as HTMLDivElement).style.background = 'transparent'; (e.currentTarget as HTMLDivElement).style.color = '#64748b'; (e.currentTarget as HTMLDivElement).style.borderColor = 'transparent' } }}
      >
        {/* Active left border */}
        {isActive && (
          <div style={{ position: 'absolute', left: 0, top: '20%', bottom: '20%', width: 3, background: 'linear-gradient(to bottom,#1d4ed8,#3b82f6)', borderRadius: '0 2px 2px 0' }} />
        )}
        {/* Icon */}
        <div style={{
          width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          background: isActive ? 'rgba(37,99,235,.12)' : 'transparent',
        }}>
          {item.icon}
        </div>
        {/* Label */}
        {!collapsed && (
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
        )}
        {/* Badge */}
        {!collapsed && item.badge && (
          <span style={{
            padding: '2px 7px', borderRadius: 100, fontSize: 10, fontWeight: 700, flexShrink: 0,
            ...BADGE_STYLES[item.badgeColor ?? 'blue'],
          }}>
            {item.badge}
          </span>
        )}
        {/* Collapsed tooltip */}
        {collapsed && showTip && (
          <div style={{
            position: 'absolute', left: 'calc(100% + 10px)', top: '50%', transform: 'translateY(-50%)',
            background: '#1e293b', color: '#fff', fontSize: 11.5, fontWeight: 600,
            padding: '5px 10px', borderRadius: 7, whiteSpace: 'nowrap', zIndex: 100,
            pointerEvents: 'none',
          }}>
            {item.label}
          </div>
        )}
      </div>
    </NavLink>
  )
}

/* ── UserDropdown ──────────────────────────────────────────── */
function UserDropdown({ onLogout, open }: { onLogout: () => void; open: boolean }) {
  const navigate = useNavigate()
  if (!open) return null
  const items = [
    { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>, label: 'Profile', action: () => {} },
    { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /></svg>, label: 'Settings', action: () => {} },
    { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 11-7.778 7.778 5.5 5.5 0 017.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg>, label: 'API keys', action: () => {} },
    { icon: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>, label: 'Export data', action: () => {} },
  ]
  return (
    <div style={{
      position: 'absolute',top: 'calc(100% + 6px)', right: 0, left: 'auto', minWidth: 180,
//  bottom: 'calc(100% + 6px)', left: 8, right: 8,
      background: '#fff', border: '1px solid #e0eaff', borderRadius: 12,
      boxShadow: '0 8px 24px rgba(37,99,235,.12)', padding: 6, zIndex: 200,
    }}>
      {items.map(it => (
        <div key={it.label} onClick={it.action} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, color: '#334155', fontWeight: 500, transition: 'background .15s' }}
          onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = '#f0f6ff'}
          onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = 'transparent'}>
          {it.icon}{it.label}
        </div>
      ))}
      <div style={{ height: 1, background: '#eef2ff', margin: '4px 0' }} />
      <div onClick={onLogout} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, color: '#dc2626', fontWeight: 500, transition: 'background .15s' }}
        onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = 'rgba(220,38,38,.06)'}
        onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = 'transparent'}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
        Sign out
      </div>
    </div>
  )
}

/* ── Layout ────────────────────────────────────────────────── */
export default function Layout() {
  const { user, logout, refreshToken } = useAuthStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropRef = useRef<HTMLDivElement>(null)

  async function handleLogout() {
    try { if (refreshToken) await authApi.logout(refreshToken) } finally {
      logout(); navigate('/login')
    }
  }

  /* Close dropdown on outside click */
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const initials = user?.full_name
    ? user.full_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
    : (user?.email?.[0] || 'U').toUpperCase()

  /* Breadcrumb label */
  const currentPage = NAV_SECTIONS.flatMap(s => s.items).find(it => location.pathname.startsWith(it.to))?.label ?? 'VoxyShield'

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap');

        .ly-shell{display:flex;min-height:100vh;font-family:'Sora',sans-serif}

        /* ── SIDEBAR ── */
        .ly-sidebar{
          width:240px;flex-shrink:0;
          background:#fff;
          border-right:1px solid #e0eaff;
          display:flex;flex-direction:column;
          box-shadow:2px 0 16px rgba(37,99,235,.07);
          transition:width .22s cubic-bezier(.22,1,.36,1);
          overflow:hidden;position:relative;z-index:10;
        }
        .ly-sidebar::before{
          content:'';position:absolute;top:0;left:0;right:0;height:1px;
          background:linear-gradient(90deg,transparent,rgba(37,99,235,.3),transparent);
        }
        .ly-sidebar.collapsed{width:68px}

        .ly-logo-area{
            padding:18px 14px 14px;
            border-bottom:1px solid #eef2ff;
            display:flex;
            align-items:center;
            justify-content:space-between;
            min-height:68px;
            gap:8px;
            position:relative;
        }
        .ly-logo-mark{
          width:36px;height:36px;border-radius:10px;
          background:linear-gradient(135deg,#1d4ed8,#3b82f6);
          display:flex;align-items:center;justify-content:center;
          box-shadow:0 3px 12px rgba(37,99,235,.35);flex-shrink:0;
        }
        .ly-logo-text{overflow:hidden;white-space:nowrap;flex:1;transition:opacity .18s,width .22s}
        .ly-sidebar.collapsed .ly-logo-text{opacity:0;width:0;flex:0}
        .ly-logo-name{font-size:15px;font-weight:800;color:#0f172a;letter-spacing:-.4px}
        .ly-logo-sub{font-size:10px;color:#94a3b8;letter-spacing:.6px;text-transform:uppercase;margin-top:1px}

        .ly-collapse-btn{
          width:26px;height:26px;border-radius:7px;border:1px solid #e8f0ff;
          background:#f8fbff;display:flex;align-items:center;justify-content:center;
          cursor:pointer;transition:all .18s;flex-shrink:0;color:#64748b;
          position:relative;
          z-index:20;
        }
        .ly-sidebar.collapsed .ly-logo-area {
          justify-content: center;
          }
        .ly-collapse-btn:hover{border-color:#3b82f6;color:#1d4ed8;background:#eff6ff}

        .ly-nav{flex:1;padding:12px 8px;overflow-y:auto;overflow-x:hidden}
        .ly-nav::-webkit-scrollbar{width:0}

        .ly-status-pill{
          display:flex;align-items:center;gap:6px;
          padding:6px 10px;margin:0 8px 10px;
          background:rgba(22,163,74,.07);border:1px solid rgba(22,163,74,.18);
          border-radius:8px;font-size:11px;font-weight:500;color:#15803d;
          white-space:nowrap;overflow:hidden;
          transition:opacity .18s,height .22s,padding .22s,margin .22s,border-width .22s;
        }
        .ly-sidebar.collapsed .ly-status-pill{opacity:0;height:0;padding:0;margin:0;border-width:0}
        .ly-status-dot{width:6px;height:6px;border-radius:50%;background:#22c55e;flex-shrink:0;animation:ly-pulse 2s ease-in-out infinite}
        @keyframes ly-pulse{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.4)}50%{box-shadow:0 0 0 4px rgba(34,197,94,0)}}

        .ly-quick-stats{
          display:grid;grid-template-columns:1fr 1fr;gap:6px;
          padding:0 8px 10px;
          transition:opacity .18s,height .22s,padding .22s;
        }
        .ly-sidebar.collapsed .ly-quick-stats{opacity:0;height:0;padding:0;overflow:hidden}
        .ly-qs{background:#f8fbff;border:1px solid #eef2ff;border-radius:8px;padding:7px 8px;text-align:center}
        .ly-qs-num{font-size:15px;font-weight:800;letter-spacing:-.5px}
        .ly-qs-lbl{font-size:9px;color:#94a3b8;font-weight:600;letter-spacing:.3px;text-transform:uppercase;margin-top:1px}

        .ly-user-area{padding:10px 8px 14px;border-top:1px solid #eef2ff;position:relative}
        .ly-user-card{
          display:flex;align-items:center;gap:9px;padding:8px 10px;
          border-radius:10px;background:#f8fbff;border:1px solid #eef2ff;
          cursor:pointer;transition:all .18s;
          justify-content:${collapsed ? 'center' : 'flex-start'};
        }
        .ly-user-card:hover{background:#eff6ff;border-color:#dde6f5}
        .ly-avatar{
          width:32px;height:32px;border-radius:50%;
          background:linear-gradient(135deg,#1d4ed8,#3b82f6);
          display:flex;align-items:center;justify-content:center;
          font-size:12px;font-weight:800;color:#fff;flex-shrink:0;
          box-shadow:0 2px 8px rgba(37,99,235,.3);
        }
        .ly-user-info{flex:1;overflow:hidden;transition:opacity .18s,width .22s}
        .ly-sidebar.collapsed .ly-user-info{opacity:0;width:0;flex:0}
        .ly-user-name{font-size:12px;font-weight:700;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ly-user-email{font-size:10.5px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ly-menu-caret{width:22px;height:22px;border-radius:5px;border:none;background:transparent;
          display:flex;align-items:center;justify-content:center;color:#94a3b8;cursor:pointer;
          transition:all .18s;flex-shrink:0}
        .ly-menu-caret:hover{background:#e0eaff;color:#1d4ed8}
        .ly-sidebar.collapsed .ly-menu-caret{display:none}

        /* ── MAIN ── */
        .ly-main{flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0}

        .ly-topbar{
          height:56px;background:#fff;border-bottom:1px solid #e0eaff;
          display:flex;align-items:center;padding:0 20px;gap:14px;
          box-shadow:0 1px 8px rgba(37,99,235,.05);flex-shrink:0;
        }
        .ly-breadcrumb{display:flex;align-items:center;gap:6px;font-size:13px}
        .ly-bc-home{color:#94a3b8;cursor:pointer;transition:color .15s}
        .ly-bc-home:hover{color:#1d4ed8}
        .ly-bc-sep{color:#c7d9f8;font-size:11px}
        .ly-bc-current{font-weight:700;color:#0f172a}

        .ly-topbar-right{margin-left:auto;display:flex;align-items:center;gap:10px}

        .ly-search-wrap{position:relative;width:220px}
        .ly-search-wrap input{
          width:100%;height:34px;background:#f8fbff;border:1px solid #e0eaff;
          border-radius:9px;padding:0 12px 0 32px;font-family:'Sora',sans-serif;
          font-size:12.5px;color:#0f172a;outline:none;transition:all .2s;
        }
        .ly-search-wrap input::placeholder{color:#94a3b8}
        .ly-search-wrap input:focus{border-color:#3b82f6;background:#fff;box-shadow:0 0 0 3px rgba(59,130,246,.1)}
        .ly-search-wrap svg{position:absolute;left:10px;top:50%;transform:translateY(-50%);pointer-events:none}

        .ly-icon-btn{
          width:34px;height:34px;border-radius:9px;border:1px solid #e0eaff;
          background:#f8fbff;display:flex;align-items:center;justify-content:center;
          cursor:pointer;transition:all .18s;color:#64748b;position:relative;
        }
        .ly-icon-btn:hover{border-color:#3b82f6;color:#1d4ed8;background:#eff6ff}
        .ly-notif-dot{
          position:absolute;top:6px;right:7px;width:7px;height:7px;
          background:#dc2626;border-radius:50%;border:1.5px solid #fff;
        }

        .ly-new-btn{
          height:34px;padding:0 14px;border:none;border-radius:9px;
          background:linear-gradient(135deg,#1e40af,#3b82f6);color:#fff;
          font-family:'Sora',sans-serif;font-size:12.5px;font-weight:700;
          cursor:pointer;transition:transform .18s,box-shadow .18s;
          box-shadow:0 3px 10px rgba(37,99,235,.3);display:flex;align-items:center;gap:6px;
          position:relative;overflow:hidden;white-space:nowrap;
        }
        .ly-new-btn::before{content:'';position:absolute;inset:0;background:linear-gradient(135deg,rgba(255,255,255,.15),transparent 55%);pointer-events:none}
        .ly-new-btn:hover{transform:translateY(-1px);box-shadow:0 5px 14px rgba(37,99,235,.4)}

        .ly-content{
          flex:1;overflow:auto;
          background:linear-gradient(155deg,#f0f6ff 0%,#e8f0ff 50%,#dce8ff 100%);
        }

        @media(max-width:640px){
          .ly-search-wrap{display:none}
          .ly-new-btn span{display:none}
        }
      `}</style>

      <div className="ly-shell">

        {/* ── SIDEBAR ── */}
        <aside className={`ly-sidebar ${collapsed ? 'collapsed' : ''}`}>

          {/* Logo */}
          <div className="ly-logo-area">

  {/* Left side (logo + text) */}
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
    
    <div className="ly-logo-mark">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
        <path d="M2 12h2M6 8v8M10 5v14M14 9v6M18 7v10M22 12h-2"
          stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </div>

    {!collapsed && (
      <div className="ly-logo-text">
        <div className="ly-logo-name">VoxyShield</div>
        <div className="ly-logo-sub">AI Detection</div>
      </div>
    )}

  </div>

  {/* RIGHT SIDE → ALWAYS VISIBLE */}
  <button
    className="ly-collapse-btn"
    onClick={() => setCollapsed(c => !c)}
    aria-label="Toggle sidebar"
  >
    {collapsed
      ? (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      )
      : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      )
    }
  </button>

</div>

          {/* Nav */}
          <nav className="ly-nav">
            {NAV_SECTIONS.map(section => (
              <div key={section.title}>
                <SectionLabel label={section.title} collapsed={collapsed} />
                {section.items.map(item => (
                  <NavItemRow key={item.to} item={item} collapsed={collapsed} />
                ))}
              </div>
            ))}
          </nav>

          {/* System status */}
          <div className="ly-status-pill">
            <div className="ly-status-dot" />
            System operational
          </div>

          {/* Quick stats */}
          <div className="ly-quick-stats">
            <div className="ly-qs">
              <div className="ly-qs-num" style={{ color: '#b91c1c' }}>53.9%</div>
              <div className="ly-qs-lbl">AI rate</div>
            </div>
            <div className="ly-qs">
              <div className="ly-qs-num" style={{ color: '#1d4ed8' }}>118ms</div>
              <div className="ly-qs-lbl">Latency</div>
            </div>
          </div>

          {/* User area */}
          {/* <div className="ly-user-area" ref={dropRef}>
            <UserDropdown open={dropdownOpen} onLogout={handleLogout} />
            <div className="ly-user-card" onClick={() => setDropdownOpen(o => !o)}>
              <div className="ly-avatar">{initials}</div>
              <div className="ly-user-info">
                <div className="ly-user-name">{user?.full_name || 'User'}</div>
                <div className="ly-user-email">{user?.email}</div>
              </div>
              <button className="ly-menu-caret" aria-label="User menu">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            </div>
          </div> */}
        </aside>

        {/* ── MAIN ── */}
        <div className="ly-main">

          {/* Top bar */}
          <div className="ly-topbar">
            <div className="ly-breadcrumb">
              <span className="ly-bc-home" onClick={() => navigate('/dashboard')}>VoxyShield</span>
              <span className="ly-bc-sep">›</span>
              <span className="ly-bc-current">{currentPage}</span>
            </div>

            <div className="ly-topbar-right">
              {/* Search */}
              <div className="ly-search-wrap">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input placeholder="Search…" />
              </div>

              {/* Notifications */}
              <button className="ly-icon-btn" title="Notifications">
                <div className="ly-notif-dot" />
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 01-3.46 0" />
                </svg>
              </button>

              {/* Theme */}
              <button className="ly-icon-btn" title="Toggle theme">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              </button>

              {/* New analysis */}
              <button className="ly-new-btn" onClick={() => navigate('/detect')}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="16" /><line x1="8" y1="12" x2="16" y2="12" />
                </svg>
                <span>New analysis</span>
              </button>

              {/* User avatar in topbar */}
              <div ref={dropRef} style={{ position: 'relative' }}>
                <div
                  className="ly-avatar"
                  style={{ cursor: 'pointer' }}
                  onClick={() => setDropdownOpen(o => !o)}
                  title={user?.full_name || user?.email}
                >
                  {initials}
                </div>
                <UserDropdown open={dropdownOpen} onLogout={handleLogout} />
              </div>
            </div>
          </div>

          {/* Page content */}
          <div className="ly-content">
            <Outlet />
          </div>
        </div>
      </div>
    </>
  )
}