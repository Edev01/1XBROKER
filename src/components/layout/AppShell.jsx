import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { LogOut, Menu, Moon, Sun, WalletCards, X } from 'lucide-react'
import logo from '../../assets/datalou-logo.png'
import mark from '../../assets/datalou-mark.png'
import { cn } from '../../lib/cn'
import { Drawer } from '../ui'

const ITEM =
  'flex h-11 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-150'

const QUIET = 'text-slate-300 hover:bg-steel/60 hover:text-white'

/**
 * Sidebar contents. `rail` hides the text between 768 and 1024px, leaving icons with tooltips.
 */
const SidebarContent = ({ home, groups, user, theme, onToggleTheme, onSignOut, onPay, paying, rail, onNavigate, onClose }) => {
  const text = rail ? 'hidden lg:block' : 'block'
  const base = cn(ITEM, rail && 'justify-center lg:justify-start')
  const item = cn(base, QUIET)
  const name = user?.fullName || user?.name || user?.email || 'Account'
  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode'

  return (
    <div className="on-navy flex h-full flex-col bg-sidebar text-white">
      <div className={cn('flex h-16 shrink-0 items-center justify-between px-5', rail && 'md:justify-center md:px-0 lg:justify-between lg:px-5')}>
        <Link to={home} onClick={onNavigate} aria-label="Datalou home" className="rounded-md">
          <img src={logo} alt="" width="640" height="127" className={cn('h-7 w-auto', rail && 'hidden lg:block')} />
          {rail ? <img src={mark} alt="" width="221" height="181" className="h-7 w-auto lg:hidden" /> : null}
        </Link>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Close menu" className="flex size-10 items-center justify-center rounded-md text-slate-300 hover:bg-steel/60 hover:text-white">
            <X className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {groups.map((group, index) => (
          <ul key={group[0].to} className={cn('space-y-1', index > 0 && 'mt-3 border-t border-steel/70 pt-3')}>
            {group.map(({ to, label, icon: Icon, end, onSelect }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  title={rail ? label : undefined}
                  onClick={() => {
                    onSelect?.()
                    onNavigate?.()
                  }}
                  className={({ isActive }) => cn(base, isActive ? 'bg-steel text-white' : QUIET)}
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn('size-5 shrink-0', isActive && 'text-accent')} aria-hidden="true" />
                      <span className={cn(text, rail && 'max-lg:sr-only max-lg:block')}>{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        ))}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-steel/70 p-3">
        {onPay ? (
          <button type="button" onClick={onPay} disabled={paying} aria-label="Pay PKR 7,000" title="Pay PKR 7,000" className={cn(base, 'bg-accent text-navy hover:bg-accent-deep disabled:opacity-60')}>
            <WalletCards className="size-5 shrink-0" aria-hidden="true" />
            <span className={text}>{paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}</span>
          </button>
        ) : null}
        <button type="button" onClick={onToggleTheme} aria-label={themeLabel} title={rail ? themeLabel : undefined} className={item}>
          <ThemeIcon className="size-5 shrink-0" aria-hidden="true" />
          <span className={text}>{themeLabel}</span>
        </button>
        <button type="button" onClick={onSignOut} aria-label="Sign out" title={rail ? 'Sign out' : undefined} className={item}>
          <LogOut className="size-5 shrink-0" aria-hidden="true" />
          <span className={text}>Sign out</span>
        </button>
        <div className={cn('px-3 pb-1 pt-3', text)}>
          <p className="truncate text-sm font-medium">{name}</p>
          {user?.email && user.email !== name ? <p className="truncate text-xs text-slate-300">{user.email}</p> : null}
        </div>
      </div>
    </div>
  )
}

/** Fixed navy sidebar on desktop, icon rail on tablet, slide-in menu on phones. */
const AppShell = ({ children, onSignOut, ...sidebar }) => {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink md:flex-row">
      <a href="#main" className="sr-only z-[100] rounded-md bg-surface px-4 py-2 text-sm font-medium text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4">
        Skip to content
      </a>

      <aside className="hidden w-[4.5rem] shrink-0 md:block lg:w-60">
        <SidebarContent rail onSignOut={onSignOut} {...sidebar} />
      </aside>

      <header className="on-navy flex h-14 shrink-0 items-center gap-2 bg-sidebar px-2 text-white md:hidden">
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen} className="flex size-11 items-center justify-center rounded-md hover:bg-steel/60">
          <Menu className="size-6" aria-hidden="true" />
        </button>
        <Link to={sidebar.home} aria-label="Datalou home" className="rounded-md">
          <img src={logo} alt="" width="640" height="127" className="h-6 w-auto" />
        </Link>
      </header>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} side="left" label="Menu" className="bg-sidebar">
        <SidebarContent
          {...sidebar}
          onSignOut={onSignOut}
          onNavigate={() => setMenuOpen(false)}
          onClose={() => setMenuOpen(false)}
        />
      </Drawer>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

export default AppShell
