import { useEffect } from 'react'
import { Toaster, toast as hotToast } from 'react-hot-toast'
import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { SuccessTick } from '../ui'

const ICONS = {
  success: <SuccessTick className="size-5" />,
  error: <CircleAlert className="size-5 shrink-0 text-danger dark:text-rose-300" aria-hidden="true" />,
  warning: <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden="true" />,
  info: <Info className="size-5 shrink-0 text-link" aria-hidden="true" />,
}

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu

/** Shows `{ type, message }`. Type is success, error, warning or info (the default). */
const Toast = ({ toast, onClose }) => {
  useEffect(() => {
    const message = String(toast?.message || '').replace(EMOJI, '').trim()
    if (!message) return
    const type = ICONS[toast.type] ? toast.type : 'info'
    hotToast(message, {
      id: `${type}:${message}`,
      icon: ICONS[type],
      duration: type === 'error' ? 7000 : 4000,
      ariaProps: type === 'error'
        ? { role: 'alert', 'aria-live': 'assertive' }
        : { role: 'status', 'aria-live': 'polite' },
    })
    onClose?.()
  }, [toast, onClose])

  return (
    <Toaster
      position="top-right"
      containerStyle={{ top: 20, right: 20, zIndex: 10000 }}
      toastOptions={{
        style: {
          maxWidth: 400,
          padding: '12px 14px',
          fontSize: 14,
          borderRadius: 6,
          background: 'var(--color-surface)',
          color: 'var(--color-ink)',
          border: '1px solid var(--color-line)',
          boxShadow: 'var(--shadow-xl)',
        },
      }}
    />
  )
}

export default Toast
