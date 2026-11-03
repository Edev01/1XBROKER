import React, { useState } from 'react'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'

import { getSubscriptionInfo } from '../../utils/subscription'
import propsyncLogo from '../../assets/propsync-logo.png'

const SIDEBAR_SPRING = { type: 'spring', stiffness: 360, damping: 32, mass: 0.85 }
const LIQUID_SPRING = { type: 'spring', stiffness: 480, damping: 26, mass: 0.55 }
const LABEL_SPRING = { type: 'spring', stiffness: 420, damping: 30, mass: 0.6 }
const ICON_SLOT = 'flex w-[52px] shrink-0 items-center justify-center'
// Theme toggle is hidden for now; set to true to bring the button back.
const SHOW_THEME_TOGGLE = false

const IconMap = {
  grid: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zm0 10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zm10-10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2h-2zm0 10a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2h-2z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
  ),
  qr: () => (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M3 3h8v8H3V3zm2 2h4v4H5V5z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M13 3h8v8h-8V3zm2 2h4v4h-4V5z" clipRule="evenodd" />
      <path fillRule="evenodd" d="M3 13h8v8H3v-8zm2 2h4v4H5v-4z" clipRule="evenodd" />
      <path d="M14 14h3v3h-3v-3zm5 0h2v2h-2v-2zm0 4h2v2h-2v-2zm-3 1h2v2h-2v-2zm-2 2h2v2h-2v-2z" />
    </svg>
  ),
  home: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M11.47 3.841a1.25 1.25 0 011.06 0l8.69 4.115A1.25 1.25 0 0121 8.951V19.25A1.75 1.75 0 0119.25 21h-4.5a.75.75 0 01-.75-.75V14a.75.75 0 00-.75-.75h-2.5a.75.75 0 00-.75.75v6.25a.75.75 0 01-.75.75h-4.5A1.75 1.75 0 013 19.25V8.951a1.25 1.25 0 01.78-1.16l8.69-3.95z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
  ),
  users: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 19.5a7.5 7.5 0 0115 0v.75H4.5V19.5z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
  ),
  messages: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d="M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 4v-4zM8 8.9a1.1 1.1 0 100 2.2 1.1 1.1 0 000-2.2zm4 0a1.1 1.1 0 100 2.2 1.1 1.1 0 000-2.2zm4 0a1.1 1.1 0 100 2.2 1.1 1.1 0 000-2.2z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 4v-4z" /></svg>
  ),
  heart: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" /></svg>
  ),
  userPlus: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M6.25 6.375a3.375 3.375 0 117.5 0 3.375 3.375 0 01-7.5 0zM4.5 19.125a7.125 7.125 0 0114.25 0v.003a.75.75 0 01-.363.63 49.224 49.224 0 01-6.856 2.474.75.75 0 01-.65 0 48.567 48.567 0 01-6.856-2.474.75.75 0 01-.364-.63v-.003zM19.75 7.5a.75.75 0 00-1.5 0v2.25H16a.75.75 0 000 1.5h2.25V13.5a.75.75 0 001.5 0v-2.25H22a.75.75 0 000-1.5h-2.25V7.5z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" /></svg>
  ),
  key: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d="M15.75 1.5a6.75 6.75 0 00-6.651 7.906c.067.39-.032.717-.221.906l-6.5 6.499a3 3 0 00-.878 2.121v2.818c0 .414.336.75.75.75H6a.75.75 0 00.75-.75v-1.5h1.5A.75.75 0 009 20.25v-1.5h1.5a.75.75 0 00.53-.22l2.658-2.658c.19-.189.517-.288.906-.221A6.75 6.75 0 1015.75 1.5zm0 3a.75.75 0 000 1.5A2.25 2.25 0 0118 8.25a.75.75 0 001.5 0 3.75 3.75 0 00-3.75-3.75z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.169.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" /></svg>
  ),
  flag: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor"><path d="M5.25 3.75A.75.75 0 016 3h12.75a.75.75 0 01.6 1.2L16.5 8.25l2.85 4.05a.75.75 0 01-.6 1.2H6.75v6.75a.75.75 0 01-1.5 0V3.75z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 4.5h14.25a.75.75 0 01.6 1.2L15 9.75l2.85 4.05a.75.75 0 01-.6 1.2H4.5v6" /></svg>
  ),
  complain: (active) => active ? (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.5 5.25A2.25 2.25 0 016.75 3h10.5a2.25 2.25 0 012.25 2.25v9A2.25 2.25 0 0117.25 16.5H9.75L5.25 20.25V5.25z" /></svg>
  ) : (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.17 48.17 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" /></svg>
  ),
}

const LogoMark = () => (
  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 p-1.5 shadow-sm">
    <img src={propsyncLogo} alt="PropSync" className="h-full w-full object-contain" />
  </div>
)

const ExpandLabel = ({ children, expanded, delay = 0, block = false }) => (
  <AnimatePresence>
    {expanded && (
      <motion.span
        key="label"
        initial={{ opacity: 0, x: -12, filter: 'blur(5px)' }}
        animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, x: -8, filter: 'blur(3px)' }}
        transition={{ ...LABEL_SPRING, delay }}
        className={block ? 'block min-w-0 overflow-hidden' : 'block min-w-0 flex-1 truncate pr-3 text-left'}
      >
        {children}
      </motion.span>
    )}
  </AnimatePresence>
)

const SidebarInner = ({
  user,
  activeTab,
  handleNav,
  onSignOut,
  onPay,
  navItems = [],
  isAdmin,
  onClose,
  expanded,
  theme,
  setTheme,
  isMobile = false,
}) => {
  const toggleTheme = () => setTheme?.(theme === 'dark' ? 'light' : 'dark')
  const initial = user?.fullName?.charAt(0).toUpperCase() || 'U'
  const sub = getSubscriptionInfo(user)

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-black">
      <div className="flex shrink-0 items-center px-2 pb-2 pt-3">
        <div className={ICON_SLOT}>
          <LogoMark />
        </div>
        <div className="min-w-0 flex-1 overflow-hidden">
          <ExpandLabel expanded={expanded} delay={0.04} block>
            <p className="text-sm font-extrabold leading-none text-slate-900 dark:text-slate-100">PropSync</p>
            <p className="mt-1 text-[10px] text-slate-400">{isAdmin ? 'Admin Panel' : 'User Portal'}</p>
          </ExpandLabel>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            className="mr-3 rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <AnimatePresence>
        {isAdmin && expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={LABEL_SPRING}
            className="mx-3 mt-2 overflow-hidden"
          >
            <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
              Administrator
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-2 pb-3 pt-5">
        <LayoutGroup id="sidebar-nav">
          {navItems.filter((item) => !item.hidden).map((item, index) => {
            const active = activeTab === item.id
            const renderIcon = IconMap[item.icon]
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={!expanded ? item.label : undefined}
                className={`group relative flex h-11 w-full items-center rounded-lg text-sm transition-all active:scale-[0.97] ${
                  active
                    ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                    : 'font-medium text-slate-600 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-300'
                }`}
              >
                <span className={`${ICON_SLOT} relative`}>
                  {!active && (
                    <span
                      aria-hidden
                      className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-100 opacity-0 transition-opacity group-hover:opacity-100 dark:bg-emerald-900"
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600 shadow-sm dark:bg-emerald-500"
                      transition={LIQUID_SPRING}
                    />
                  )}
                  <span className={`relative z-[1] flex h-9 w-9 items-center justify-center ${active ? 'text-white' : 'text-slate-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-300'}`}>
                    {typeof renderIcon === 'function' ? renderIcon(active) : renderIcon}
                  </span>
                </span>
                <ExpandLabel expanded={expanded} delay={0.03 + index * 0.025}>
                  <span className="relative z-[1]">{item.label}</span>
                </ExpandLabel>
              </button>
            )
          })}
        </LayoutGroup>
      </nav>

      <div className="shrink-0">
        {expanded ? (
          <div className="space-y-3 px-2 py-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700 shadow-[0_0_10px_rgba(37,99,235,0.22)] dark:bg-emerald-900/60 dark:text-emerald-300 dark:shadow-[0_0_12px_rgba(96,165,250,0.18)]">
                {initial}
              </div>
              <ExpandLabel expanded={expanded} delay={0.05} block>
                <p className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">{user?.fullName}</p>
                <p className="truncate text-[10px] text-slate-400">{user?.email}</p>
                {!sub.isAdmin && (
                  <p className={`mt-1 text-[10px] font-semibold ${sub.isExpired ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {sub.isExpired
                      ? 'Payment required'
                      : (sub.daysLeft == null ? sub.planLabel : `${sub.planLabel} · ${sub.daysLeft}d left`)}
                  </p>
                )}
              </ExpandLabel>
            </div>
            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ ...LABEL_SPRING, delay: 0.08 }}
                  className="flex w-full gap-2"
                >
                  {SHOW_THEME_TOGGLE && (
                    <button
                      type="button"
                      onClick={toggleTheme}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-white/25 dark:text-slate-200 dark:hover:bg-white/10"
                      aria-label="Toggle theme"
                    >
                      {theme === 'dark' ? (
                        <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                        </svg>
                      ) : (
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                        </svg>
                      )}
                      <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                    </button>
                  )}
                  {sub.canPay && onPay ? (
                    <button
                      type="button"
                      onClick={onPay}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                    >
                      Pay
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-200 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Sign Out</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 px-2 py-2">
            <div className="flex h-11 w-full items-center" title={user?.fullName}>
              <div className={ICON_SLOT}>
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  {initial}
                </div>
              </div>
            </div>
            {SHOW_THEME_TOGGLE && (
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                aria-label="Toggle theme"
                className="group flex h-11 w-full items-center rounded-lg text-slate-500 transition-all hover:text-emerald-700 active:scale-[0.97] dark:text-slate-400 dark:hover:text-emerald-300"
              >
                <span className={`${ICON_SLOT} relative`}>
                  <span
                    aria-hidden
                    className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-100 opacity-0 transition-opacity group-hover:opacity-100 dark:bg-emerald-900"
                  />
                  <span className="relative z-[1] flex h-9 w-9 items-center justify-center">
                    {theme === 'dark' ? (
                      <svg className="h-5 w-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                      </svg>
                    ) : (
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                      </svg>
                    )}
                  </span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const Sidebar = ({ user, activeTab, setActiveTab, onSignOut, onPay, navItems = [], isAdmin, isOpen, onClose, theme, setTheme, mobileDrawerFrom = 'left', overlayExpand = false }) => {
  const [hovered, setHovered] = useState(false)
  const drawerFromRight = mobileDrawerFrom === 'right'

  const handleNav = (id) => {
    setActiveTab(id)
    onClose?.()
  }

  const expanded = hovered

  return (
    <>
      {overlayExpand ? (
        /* Connect page: keep 68px rail; expand overlays so main content does not reflow */
        <aside className="relative z-40 hidden h-screen w-[68px] shrink-0 lg:block">
          <motion.div
            className="fixed top-0 left-0 z-40 flex h-screen flex-col overflow-hidden border-r border-slate-200 bg-white shadow-md dark:border-white/20 dark:bg-black"
            initial={false}
            animate={{ width: expanded ? 240 : 68 }}
            transition={SIDEBAR_SPRING}
            style={{ willChange: 'width' }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            <SidebarInner
              user={user}
              activeTab={activeTab}
              handleNav={handleNav}
              onSignOut={onSignOut}
              onPay={onPay}
              navItems={navItems}
              isAdmin={isAdmin}
              expanded={expanded}
              theme={theme}
              setTheme={setTheme}
            />
          </motion.div>
        </aside>
      ) : (
        <motion.aside
          className="hidden lg:sticky lg:top-0 lg:z-40 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:overflow-hidden lg:border-r lg:border-slate-200 lg:bg-white lg:shadow-sm dark:lg:border-white/20 dark:lg:bg-black"
          initial={false}
          animate={{ width: expanded ? 240 : 68 }}
          transition={SIDEBAR_SPRING}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <SidebarInner
            user={user}
            activeTab={activeTab}
            handleNav={handleNav}
            onSignOut={onSignOut}
            onPay={onPay}
            navItems={navItems}
            isAdmin={isAdmin}
            expanded={expanded}
            theme={theme}
            setTheme={setTheme}
          />
        </motion.aside>
      )}

      <AnimatePresence>
        {isOpen && (
          <div className={`fixed inset-0 z-50 flex lg:hidden${drawerFromRight ? ' justify-end' : ''}`}>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
              onClick={onClose}
            />
            <motion.aside
              initial={{ x: drawerFromRight ? 280 : -280 }}
              animate={{ x: 0 }}
              exit={{ x: drawerFromRight ? 280 : -280 }}
              transition={SIDEBAR_SPRING}
              className="relative z-50 flex h-full w-64 flex-col overflow-hidden shadow-xl"
            >
              <SidebarInner
                user={user}
                activeTab={activeTab}
                handleNav={handleNav}
                onSignOut={onSignOut}
                onPay={onPay}
                navItems={navItems}
                isAdmin={isAdmin}
                onClose={onClose}
                expanded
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
