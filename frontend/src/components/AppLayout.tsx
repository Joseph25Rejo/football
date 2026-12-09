import {
  Bot,
  CalendarDays,
  ChartNoAxesCombined,
  House,
  Menu,
  Shield,
  UsersRound,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

const navigation = [
  { to: '/', label: 'AI Assistant', icon: Bot, end: true, prominent: true },
  { to: '/overview', label: 'Overview', icon: House },
  { to: '/players', label: 'Players', icon: UsersRound },
  { to: '/teams', label: 'Teams', icon: Shield },
  { to: '/workspace', label: 'Scouting', icon: ChartNoAxesCombined },
  { to: '/matches', label: 'Matches', icon: CalendarDays },
]

function currentTitle(pathname: string): string {
  if (pathname === '/') return 'AI Assistant'
  if (pathname === '/compare') return 'Player comparison'
  if (pathname === '/workspace') return 'Scouting'
  if (pathname.startsWith('/players/')) return 'Player profile'
  if (pathname.startsWith('/teams/')) return 'Team profile'
  if (pathname.startsWith('/matches/')) return 'Match detail'
  return navigation.find((item) => item.to === pathname)?.label ?? 'Overview'
}

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()

  return (
    <div className="app-shell">
      <button
        className="mobile-menu-toggle"
        type="button"
        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
      {menuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar${menuOpen ? ' sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div>
            <strong>FOOTBALL INTELLIGENCE</strong>
            <span>SCOUTING PLATFORM</span>
          </div>
        </div>
        <nav className="primary-nav" aria-label="Primary navigation">
          {navigation.map(({ to, label, icon: Icon, end, prominent }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `nav-link${isActive ? ' active' : ''}${prominent ? ' nav-link-primary' : ''}`
              }
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-context">
          <span className="context-label">DATASET</span>
          <strong>Premier League</strong>
          <span>2015/16 · Historical</span>
          <span>StatsBomb Open Data</span>
        </div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-section">{currentTitle(location.pathname)}</span>
            <span className="topbar-divider">/</span>
            <span className="topbar-season">Premier League · 2015/16</span>
          </div>
          <div className="topbar-status">
            <span className="status-dot" aria-hidden="true" />
            Historical dataset
          </div>
        </header>
        <main className="page-content" id="main-content">
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>StatsBomb Open Data</span>
          <span>Historical analysis · 2015/16</span>
        </footer>
      </div>
    </div>
  )
}
