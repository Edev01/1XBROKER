import { useCallback, useEffect, useState } from 'react'

// The old app forced "theme" to light in every browser, so that key cannot be trusted as a choice.
const KEY = 'datalou_theme'

const savedTheme = () => {
  const value = localStorage.getItem(KEY)
  return value === 'dark' || value === 'light' ? value : null
}

/** Follows the device setting until the person picks light or dark. */
export const useTheme = () => {
  const [choice, setChoice] = useState(savedTheme)
  const [deviceDark, setDeviceDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const theme = choice || (deviceDark ? 'dark' : 'light')

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event) => setDeviceDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem(KEY, next)
    setChoice(next)
  }, [theme])

  return { theme, toggleTheme }
}
