import {
  Bot,
  CalendarDays,
  ChartNoAxesCombined,
  House,
  Menu,
  Presentation,
  Search,
  Shield,
  UsersRound,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

const navigation = [
  { to: '/', label: 'AI Assistant', icon: Bot, end: true, prominent: true },
  { to: '/overview', label: 'Overview', icon: House },
  { to: '/players', label: 'Players', icon: UsersRound },
  { to: '/teams', label: 'Teams', icon: Shield },
  { to: '/workspace', label: 'Scouting', icon: ChartNoAxesCombined },
  { to: '/matches', label: 'Matches', icon: CalendarDays },
]

const destinations = [
  ...navigation,
  { to: '/compare', label: 'Player comparison', icon: UsersRound },
  { to: '/workspace?tab=targets', label: 'Candidate rankings', icon: ChartNoAxesCombined },
  { to: '/workspace?tab=styles', label: 'Team styles', icon: Shield },
  { to: '/workspace?tab=report', label: 'Club report', icon: ChartNoAxesCombined },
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
  const navigate = useNavigate()
  const [presenting, setPresenting] = useState(false)
  const [query, setQuery] = useState('')
  const switcher = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const results = destinations.filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase()))

  function openSwitcher() {
    setQuery('')
    switcher.current?.showModal()
    search.current?.focus()
  }

  function goTo(path: string) {
    switcher.current?.close()
    setMenuOpen(false)
    navigate(path)
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (switcher.current?.open) switcher.current.close()
        else openSwitcher()
      } else if (event.key === 'Escape' && !switcher.current?.open) {
        setPresenting(false)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <div className={`app-shell${presenting ? ' presentation-view' : ''}`}>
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
            <button type="button" className="shell-action" onClick={openSwitcher} aria-label="Find a page" title="Find a page (Ctrl or ⌘ + K)">
              <Search size={16} /><span>Find a page</span>
            </button>
            <button type="button" className="shell-action" aria-pressed={presenting} onClick={() => setPresenting(!presenting)} aria-label="Presentation view" title="Toggle presentation view">
              <Presentation size={16} /><span>{presenting ? 'Exit presentation' : 'Present'}</span>
            </button>
            <span className="status-dot" aria-hidden="true" />
            Historical dataset
          </div>
        </header>
        <main key={location.pathname} className="page-content" id="main-content">
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>StatsBomb Open Data</span>
          <span>Historical analysis · 2015/16</span>
        </footer>
      </div>
      <dialog ref={switcher} className="page-switcher" aria-label="Find a page" onClick={(event) => {
        if (event.target === event.currentTarget) switcher.current?.close()
      }}>
        <div className="switcher-search">
          <Search size={20} aria-hidden="true" />
          <input ref={search} aria-label="Search pages and scouting tools" placeholder="Find a page or scouting tool…" value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && results.length) goTo(results[0].to)
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                switcher.current?.querySelector<HTMLButtonElement>('.switcher-result')?.focus()
              }
            }}
          />
          <button type="button" className="icon-button" aria-label="Close page search" onClick={() => switcher.current?.close()}><X size={16} /></button>
        </div>
        <div className="switcher-list" onKeyDown={(event) => {
          if (!(event.target instanceof HTMLButtonElement)) return
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const next = event.key === 'ArrowDown' ? event.target.nextElementSibling : event.target.previousElementSibling
            if (next instanceof HTMLButtonElement) next.focus()
            else if (event.key === 'ArrowUp') search.current?.focus()
          }
        }}>
          {results.map(({ to, label, icon: Icon }) => <button className="switcher-result" key={to} type="button" onClick={() => goTo(to)}><Icon size={17} />{label}</button>)}
          {!results.length && <p>No matching pages. Try “players” or “report”.</p>}
        </div>
      </dialog>
    </div>
  )
}
