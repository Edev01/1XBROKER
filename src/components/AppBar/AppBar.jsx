import { useEffect, useRef, useState } from 'react'
import propsyncLogo from '../../assets/propsync-logo.png'
import { getSubscriptionInfo } from '../../utils/subscription'

/**
 * PropSync top shell: logo · flat / mega nav · mobile panel · account actions.
 * Sole navigation chrome — no sidebar coupling.
 */
const AppBar = ({
  activeTab,
  onNavigate,
  onLogoClick,
  user,
  onSignOut,
  navMenus = [],
  navItems = [],
  theme,
  setTheme,
  onPay,
  paying = false,
}) => {
  const [openMenu, setOpenMenu] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const barRef = useRef(null)
  const closeTimer = useRef(null)

  const sub = getSubscriptionInfo(user)
  const initial = user?.fullName?.charAt(0)?.toUpperCase() || 'U'
  const hasMega = Array.isArray(navMenus) && navMenus.length > 0
  const hasFlat = Array.isArray(navItems) && navItems.length > 0

  useEffect(() => {
    const onDoc = (e) => {
      if (!barRef.current?.contains(e.target)) {
        setOpenMenu(null)
        setAccountOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setOpenMenu(null)
    setAccountOpen(false)
  }, [activeTab])

  const clearClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current)
      closeTimer.current = null
    }
  }

  const scheduleClose = () => {
    clearClose()
    closeTimer.current = setTimeout(() => setOpenMenu(null), 160)
  }

  const open = (id) => {
    clearClose()
    setOpenMenu(id)
    setAccountOpen(false)
    setMobileOpen(false)
  }

  const go = (id) => {
    setOpenMenu(null)
    setMobileOpen(false)
    setAccountOpen(false)
    onNavigate?.(id)
  }

  const activeMenu = hasMega ? navMenus.find((m) => m.id === openMenu) : null

  const menuContainsTab = (menu) => {
    if (menu.children?.some((c) => c.id === activeTab)) return true
    if (menu.columns?.some((col) => col.items?.some((i) => i.id === activeTab))) return true
    return false
  }

  const toggleTheme = () => {
    if (!setTheme) return
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }

  const linkClass = (active) =>
    `rounded-lg px-3 py-2 text-[13px] font-semibold tracking-tight transition ${
      active
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-zinc-800 dark:hover:text-white'
    }`

  const renderMegaPanel = (menu) => {
    if (!menu) return null
    if (menu.columns) {
      return (
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {menu.columns.map((col) => (
            <div key={col.title}>
              <p className="mb-3 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                {col.title}
              </p>
              <ul className="space-y-0.5">
                {col.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => go(item.id)}
                      className={`block w-full rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
                        activeTab === item.id
                          ? 'bg-emerald-600 font-semibold text-white'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-emerald-700 dark:text-slate-300 dark:hover:bg-zinc-900 dark:hover:text-emerald-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )
    }
    return (
      <div className="grid max-w-sm gap-0.5">
        <p className="mb-2 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
          {menu.label}
        </p>
        {(menu.children || []).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => go(item.id)}
            className={`rounded-lg px-2.5 py-2 text-left text-[13px] transition ${
              activeTab === item.id
                ? 'bg-emerald-600 font-semibold text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-emerald-700 dark:text-slate-300 dark:hover:bg-zinc-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    )
  }

  const mobileNavSections = () => {
    if (hasFlat) {
      return (
        <div className="space-y-0.5">
          {navItems.filter((item) => !item.hidden).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`flex w-full items-center rounded-lg px-3 py-2.5 text-left text-sm transition ${
                activeTab === item.id
                  ? 'bg-emerald-600 font-semibold text-white'
                  : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )
    }
    return (
      <div className="space-y-5">
        {navMenus.map((menu) => (
          <div key={menu.id}>
            <p className="mb-2 font-display text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
              {menu.label}
            </p>
            {menu.columns ? (
              <div className="space-y-3">
                {menu.columns.map((col) => (
                  <div key={col.title}>
                    <p className="mb-1 px-1 text-[11px] font-semibold text-slate-500">{col.title}</p>
                    <div className="space-y-0.5">
                      {col.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => go(item.id)}
                          className={`flex w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                            activeTab === item.id
                              ? 'bg-emerald-600 font-semibold text-white'
                              : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-0.5">
                {(menu.children || []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`flex w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                      activeTab === item.id
                        ? 'bg-emerald-600 font-semibold text-white'
                        : 'font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <header
      ref={barRef}
      className="relative sticky top-0 z-50 w-full border-b border-slate-200/90 bg-white/90 backdrop-blur-md dark:border-slate-700/80 dark:bg-zinc-950/90"
      onMouseLeave={scheduleClose}
      onMouseEnter={clearClose}
    >
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-3 sm:h-[3.75rem] sm:gap-3 sm:px-5 lg:px-8">
        {(hasMega || hasFlat) && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen((v) => !v)
              setOpenMenu(null)
              setAccountOpen(false)
            }}
            className="shrink-0 rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-zinc-800"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpenMenu(null)
            setMobileOpen(false)
            onLogoClick?.()
          }}
          className="relative z-[1] flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg text-left transition hover:opacity-90"
          aria-label="PropSync home"
        >
          <span className="pointer-events-none flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 p-1 shadow-sm">
            <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
          </span>
          <span className="pointer-events-none hidden leading-tight sm:block">
            <span className="font-display block text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
              PropSync
            </span>
            <span className="block text-[10px] font-medium text-slate-400">Find property leads faster</span>
          </span>
        </button>

        {/* Desktop flat nav (admin) */}
        {hasFlat && (
          <nav className="ml-3 hidden items-center gap-0.5 lg:flex" aria-label="Primary">
            {navItems.filter((item) => !item.hidden).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={linkClass(activeTab === item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {/* Desktop mega nav (user) */}
        {hasMega && (
          <nav className="ml-3 hidden items-center gap-0.5 lg:flex" aria-label="Primary">
            {navMenus.map((menu) => {
              const isOpen = openMenu === menu.id
              const isActive = menuContainsTab(menu)
              return (
                <button
                  key={menu.id}
                  type="button"
                  onMouseEnter={() => open(menu.id)}
                  onFocus={() => open(menu.id)}
                  onClick={() => open(isOpen ? null : menu.id)}
                  className={`inline-flex items-center gap-1.5 ${linkClass(isOpen || isActive)}`}
                >
                  {menu.label}
                  <svg
                    className={`h-3 w-3 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              )
            })}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {onPay ? (
            <button
              type="button"
              onClick={onPay}
              disabled={paying}
              className="hidden rounded-lg bg-emerald-600 px-3 py-2 text-[12px] font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-60 sm:inline-flex"
            >
              {paying ? 'Opening…' : 'Pay PKR 7,000'}
            </button>
          ) : null}

          {setTheme ? (
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-zinc-800 dark:hover:text-slate-100"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <svg className="h-4.5 w-4.5 h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
              ) : (
                <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
              )}
            </button>
          ) : null}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setAccountOpen((v) => !v)
                setOpenMenu(null)
                setMobileOpen(false)
              }}
              className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition hover:bg-slate-50 dark:hover:bg-zinc-800 sm:px-2"
              aria-expanded={accountOpen}
              aria-haspopup="menu"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                {initial}
              </span>
              <span className="hidden max-w-[8rem] truncate text-left sm:block">
                <span className="block text-[12px] font-semibold leading-tight text-slate-800 dark:text-slate-100">
                  {user?.fullName || 'Account'}
                </span>
                {sub.planLabel ? (
                  <span className="block text-[10px] font-medium text-slate-400">{sub.planLabel}</span>
                ) : null}
              </span>
              <svg
                className={`hidden h-3 w-3 text-slate-400 transition sm:block ${accountOpen ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {accountOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_rgba(15,23,42,0.14)] dark:border-slate-700 dark:bg-zinc-950"
              >
                <div className="border-b border-slate-100 px-4 py-3 dark:border-zinc-800">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{user?.fullName || 'Account'}</p>
                  <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">{user?.email}</p>
                  {sub.planLabel ? (
                    <p className={`mt-1 text-[11px] font-semibold ${sub.isExpired ? 'text-rose-500' : 'text-emerald-600'}`}>
                      {sub.isExpired ? 'Payment required' : sub.planLabel}
                      {sub.daysLeft != null && sub.daysLeft > 0 && !sub.isAdmin ? ` · ${sub.daysLeft}d left` : ''}
                    </p>
                  ) : null}
                </div>
                {onPay ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountOpen(false)
                      onPay()
                    }}
                    disabled={paying}
                    className="flex w-full items-center px-4 py-2.5 text-left text-[13px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60 dark:text-emerald-300 dark:hover:bg-emerald-950/40 sm:hidden"
                  >
                    {paying ? 'Opening Safepay…' : 'Pay PKR 7,000'}
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false)
                    onSignOut?.()
                  }}
                  className="flex w-full items-center px-4 py-2.5 text-left text-[13px] font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-zinc-900"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop mega dropdown */}
      {activeMenu && !mobileOpen && (
        <div
          className="absolute left-0 right-0 top-full z-50 hidden border-b border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.12)] lg:block dark:border-slate-700 dark:bg-zinc-950"
          onMouseEnter={clearClose}
        >
          <div className="mx-auto max-w-[1400px] px-5 py-6 lg:px-8">{renderMegaPanel(activeMenu)}</div>
        </div>
      )}

      {/* Mobile nav panel */}
      {mobileOpen && (
        <div className="absolute left-0 right-0 top-full z-50 max-h-[min(70vh,520px)] overflow-y-auto border-b border-slate-200 bg-white shadow-[0_16px_40px_rgba(15,23,42,0.14)] lg:hidden dark:border-slate-700 dark:bg-zinc-950">
          <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-5">{mobileNavSections()}</div>
        </div>
      )}
    </header>
  )
}

export default AppBar
