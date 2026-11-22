import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'

import { getSubscriptionInfo } from '../../utils/subscription'

const SIDEBAR_SPRING = { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 }
const LIQUID_SPRING = { type: 'spring', stiffness: 480, damping: 26, mass: 0.55 }
const LABEL_SPRING = { type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }

const IconMap = {
  grid: (active) => active ? (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zm0 10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zm10-10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2h-2zm0 10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2h-2z" /></svg>
  ) : (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
  ),
  qr: () => (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M3 3h8v8H3V3zm2 2h4v4H5V5z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M13 3h8v8h-8V3zm2 2h4v4h-4V5z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M3 13h8v8H3v-8zm2 2h4v4H5v-4z" clipRule="evenodd" />
      <path d="M14 14h3v3h-3v-3zm5 0h2v2h-2v-2zm0 4h2v2h-2v-2zm-3 1h2v2h-2v-2zm-2 2h2v2h-2v-2z" />
    </svg>
  ),
  home: (active) => active ? (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d="M11.47 3.841a1.25 1.25 0 011.06 0l8.69 4.115A1.25 1.25 0 0121 8.951V19.25A1.75 1.75 0 0119.25 21h-4.5a.75.75 0 01-.75-.75V14a.75.75 0 00-.75-.75h-2.5a.75.75 0 00-.75.75v6.25a.75.75 0 01-.75.75h-4.5A1.75 1.75 0 013 19.25V8.951a1.25 1.25 0 01.78-1.16l8.69-3.95z" /></svg>
  ) : (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
  ),
  users: (active) => active ? (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor"><path d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 19.5a7.5 7.5 0 0115 0v.75H4.5V19.5z" /></svg>
  ) : (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
  ),
  messages: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 4v-4z" /></svg>
  ),
  heart: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
  ),
  userPlus: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
  ),
  key: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.169.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" /></svg>
  ),
  flag: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3 4.5h14.25a.75.75 0 01.6 1.2L15 9.75l2.85 4.05a.75.75 0 01-.6 1.2H4.5v6" /></svg>
  ),
  complain: () => (
    <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.17 48.17 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" /></svg>
  ),
}

const Chevron = ({ open }) => (
  <svg
    className={`h-3 w-3 shrink-0 text-slate-400 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2.5}
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
  </svg>
)

const SidebarInner = ({
  user,
  activeTab,
  handleNav,
  onSignOut,
  onPay,
  navItems = [],
  navGroups = [],
  isAdmin,
  onClose,
  theme,
  setTheme,
  isMobile = false,
}) => {
  const initial = user?.fullName?.charAt(0).toUpperCase() || 'U'
  const sub = getSubscriptionInfo(user)
  const useGroups = Array.isArray(navGroups) && navGroups.length > 0

  const [openGroups, setOpenGroups] = useState(() => {
    const init = {}
    for (const g of navGroups || []) {
      init[g.id] = true
    }
    return init
  })

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev }
      for (const g of navGroups || []) {
        if ((g.children || []).some((c) => c.id === activeTab)) next[g.id] = true
      }
      return next
    })
  }, [activeTab, navGroups])

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#f7f8fa] dark:bg-zinc-950">
      {/* Compact header — no heavy brand duplicate */}
      {isMobile && (
        <div className="flex shrink-0 justify-end px-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-zinc-800"
            aria-label="Close menu"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {useGroups ? (
          <div className="space-y-1">
            {navGroups.map((group) => {
              const open = openGroups[group.id] !== false
              const renderIcon = IconMap[group.icon]
              const groupActive = (group.children || []).some((c) => c.id === activeTab)
              return (
                <div key={group.id} className="mb-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-2.5 text-left text-[13px] font-semibold transition ${
                      groupActive || open
                        ? 'bg-[#eceef5] text-slate-800 dark:bg-zinc-800 dark:text-slate-100'
                        : 'text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-zinc-800/80'
                    }`}
                  >
                    <Chevron open={open} />
                    <span className={`flex h-5 w-5 items-center justify-center ${groupActive ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {typeof renderIcon === 'function' ? renderIcon(groupActive) : renderIcon}
                    </span>
                    <span className="truncate">{group.label}</span>
                  </button>

                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.ul
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        className="overflow-hidden"
                      >
                        {(group.children || []).map((child) => {
                          const active = activeTab === child.id
                          return (
                            <li key={child.id} className="mt-0.5">
                              <button
                                type="button"
                                onClick={() => handleNav(child.id)}
                                className={`ml-4 w-[calc(100%-1rem)] truncate rounded-md px-2 py-1.5 text-left text-[12px] transition ${
                                  active
                                    ? 'bg-emerald-600 font-semibold text-white shadow-sm'
                                    : 'font-medium text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-zinc-800 dark:hover:text-slate-100'
                                }`}
                                title={child.label}
                              >
                                {child.label}
                              </button>
                            </li>
                          )
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        ) : (
          <LayoutGroup id="sidebar-nav-flat">
            <div className="space-y-0.5">
              {navItems.filter((item) => !item.hidden).map((item) => {
                const active = activeTab === item.id
                const renderIcon = IconMap[item.icon]
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-[13px] transition ${
                      active
                        ? 'bg-emerald-600 font-semibold text-white'
                        : 'font-medium text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className={active ? 'text-white' : 'text-slate-400'}>
                      {typeof renderIcon === 'function' ? renderIcon(active) : renderIcon}
                    </span>
                    {item.label}
                  </button>
                )
              })}
            </div>
          </LayoutGroup>
        )}
      </nav>

      <div className="shrink-0 border-t border-slate-200/80 p-3 dark:border-zinc-800">
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{user?.fullName}</p>
            <p className="truncate text-[10px] text-slate-400">{user?.email}</p>
            {!sub.isAdmin && (
              <p className={`mt-0.5 text-[10px] font-semibold ${sub.isExpired ? 'text-rose-500' : 'text-emerald-600'}`}>
                {sub.isExpired ? 'Payment required' : sub.planLabel}
              </p>
            )}
          </div>
        </div>
        {sub.canPay && onPay ? (
          <button
            type="button"
            onClick={onPay}
            className="mt-2.5 w-full rounded-md bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            Pay
          </button>
        ) : null}
        <button
          type="button"
          onClick={onSignOut}
          className="mt-2.5 w-full rounded-md border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-white dark:border-zinc-700 dark:text-slate-200 dark:hover:bg-zinc-800"
        >
          Sign Out
        </button>
      </div>
    </div>
  )
}

const Sidebar = ({
  user,
  activeTab,
  setActiveTab,
  onHome,
  onSignOut,
  onPay,
  navItems = [],
  navGroups = [],
  isAdmin,
  isOpen,
  onClose,
  theme,
  setTheme,
  mobileDrawerFrom = 'left',
}) => {
  const drawerFromRight = mobileDrawerFrom === 'right'

  const handleNav = (id) => {
    setActiveTab(id)
    onClose?.()
  }

  const handleHome = () => {
    if (onHome) onHome()
    else handleNav(isAdmin ? 'overview' : 'search')
    onClose?.()
  }

  return (
    <>
      <aside
        className="hidden h-full w-[176px] shrink-0 flex-col overflow-hidden border-r border-slate-200 dark:border-zinc-800 lg:flex"
        aria-label="Main navigation"
      >
        <SidebarInner
          user={user}
          activeTab={activeTab}
          handleNav={handleNav}
          onHome={handleHome}
          onSignOut={onSignOut}
          onPay={onPay}
          navItems={navItems}
          navGroups={navGroups}
          isAdmin={isAdmin}
          theme={theme}
          setTheme={setTheme}
        />
      </aside>

      <AnimatePresence>
        {isOpen && (
          <div className={`fixed inset-0 z-[60] flex lg:hidden${drawerFromRight ? ' justify-end' : ''}`}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]"
              onClick={onClose}
            />
            <motion.aside
              initial={{ x: drawerFromRight ? 220 : -220 }}
              animate={{ x: 0 }}
              exit={{ x: drawerFromRight ? 220 : -220 }}
              transition={SIDEBAR_SPRING}
              className="relative z-[61] flex h-full w-[200px] flex-col overflow-hidden shadow-2xl"
            >
              <SidebarInner
                user={user}
                activeTab={activeTab}
                handleNav={handleNav}
                onHome={handleHome}
                onSignOut={onSignOut}
                onPay={onPay}
                navItems={navItems}
                navGroups={navGroups}
                isAdmin={isAdmin}
                onClose={onClose}
                theme={theme}
                setTheme={setTheme}
                isMobile
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}

export default Sidebar
