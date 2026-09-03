import React from 'react'

const Header = ({ title, subtitle, onMenuClick, onBack }) => (
  <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-ps-surface/95 px-4 py-2.5 backdrop-blur-sm dark:border-slate-700 bg-ps-page/95 sm:px-5">
    <div className="flex min-w-0 items-center gap-2.5">
      {onMenuClick && (
        <button type="button" onClick={onMenuClick} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700 lg:hidden">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      )}
      {onBack && (
        <button type="button" onClick={onBack} className="hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700 lg:inline-flex" aria-label="Go back">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10 19 3 12m0 0 7-7m-7 7h18" /></svg>
        </button>
      )}
 <div className="min-w-0">
 {title ? <h1 className="truncate text-sm font-bold text-slate-800 dark:text-slate-100 sm:text-base">{title}</h1> : null}
 {subtitle && <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
 </div>
    </div>
  </header>
)

export default Header
