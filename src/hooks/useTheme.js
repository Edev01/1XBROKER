import { useCallback, useEffect, useState } from 'react'

// The old app forced "theme" to light in every browser, so that key cannot be trusted as a choice.
const KEY = 'datalou_theme'

/** Light until the person picks dark. index.html applies the same rule before the first paint. */
export const useTheme = () => {
  const [theme, setTheme] = useState(() => (localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem(KEY, next)
    setTheme(next)
  }, [theme])

  return { theme, toggleTheme }
}
