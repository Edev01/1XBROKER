import { useEffect, useRef, useState } from 'react'
import propsyncLogo from '../../assets/propsync-logo.png'

/**
 * Zameen-style app bar: logo · text nav · full-width mega dropdown · actions.
 */
const AppBar = ({
  activeTab,
  onNavigate,
  onOpenSidebar,
  onLogoClick,
  user,
  onSignOut,
  navMenus = [],
  hideMenuButton = false,
}) => {
  const [openMenu, setOpenMenu] = useState(null)
  const barRef = useRef(null)
  const closeTimer = useRef(null)

  useEffect(() => {
    const onDoc = (e) => {
      if (!barRef.current?.contains(e.target)) setOpenMenu(null)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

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
  }

  const go = (id) => {
    setOpenMenu(null)
    onNavigate?.(id)
  }

  const activeMenu = navMenus.find((m) => m.id === openMenu)

  const menuContainsTab = (menu) => {
    if (menu.children?.some((c) => c.id === activeTab)) return true
    if (menu.columns?.some((col) => col.items?.some((i) => i.id === activeTab))) return true
    return false
  }

  return (
    <header
      ref={barRef}
      className="relative sticky top-0 z-50 w-full border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-zinc-950"
      onMouseLeave={scheduleClose}
      onMouseEnter={clearClose}
    >
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-3 sm:h-16 sm:px-5 lg:px-8">
        {!hideMenuButton && onOpenSidebar && (
          <button
            type="button"
            onClick={onOpenSidebar}
            className="shrink-0 rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-zinc-800"
            aria-label="Open menu"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpenMenu(null)
            onLogoClick?.()
          }}
          className="relative z-[1] flex shrink-0 cursor-pointer items-center gap-2.5 rounded-md text-left transition hover:opacity-90"
          aria-label="Go to Scraped Chats"
          title="Go to Scraped Chats"
        >
          <span className="pointer-events-none flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 p-1 shadow-sm">
            <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
          </span>
          <span className="pointer-events-none hidden leading-tight sm:block">
            <span className="block text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">
              PropSync
            </span>
            <span className="block text-[10px] font-medium text-slate-400">Find property leads faster</span>
          </span>
        </button>

        <nav className="ml-4 hidden items-center gap-1 lg:flex">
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
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[13px] font-semibold transition ${
                  isOpen || isActive
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-zinc-800'
                }`}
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

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
              {user?.fullName?.charAt(0)?.toUpperCase() || 'U'}
            </span>
            <span className="max-w-[7.5rem] truncate text-[12px] font-semibold text-slate-700 dark:text-slate-200">
              {user?.fullName || 'Account'}
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md border border-slate-200 bg-white px-3 py-2 text-[12px] font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:bg-zinc-900 dark:text-slate-200 dark:hover:bg-zinc-800"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Full-width mega dropdown (zameen-style) */}
      {activeMenu && (
        <div
          className="absolute left-0 right-0 top-full z-50 border-b border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.12)] dark:border-slate-700 dark:bg-zinc-950"
          onMouseEnter={clearClose}
        >
          <div className="mx-auto max-w-[1400px] px-5 py-6 lg:px-8">
            {activeMenu.columns ? (
              <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {activeMenu.columns.map((col) => (
                  <div key={col.title}>
                    <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-900 dark:text-slate-100">
                      {col.title}
                    </p>
                    <ul className="space-y-1">
                      {col.items.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => go(item.id)}
                            className={`block w-full rounded-md px-2 py-1.5 text-left text-[13px] transition ${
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
            ) : (
              <div className="grid max-w-sm gap-1">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-900 dark:text-slate-100">
                  {activeMenu.label}
                </p>
                {(activeMenu.children || []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`rounded-md px-2.5 py-2 text-left text-[13px] transition ${
                      activeTab === item.id
                        ? 'bg-emerald-600 font-semibold text-white'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-emerald-700 dark:text-slate-300 dark:hover:bg-zinc-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default AppBar
