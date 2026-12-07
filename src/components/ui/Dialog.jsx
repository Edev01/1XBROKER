import { useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { fade, pop, slideFrom } from '../../lib/motion'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { Button, IconButton } from './Button'

const Panel = ({ motionProps, label, labelledBy, describedBy, role = 'dialog', onClose, wrapClass, className, children }) => {
  const ref = useRef(null)
  useDialogFocus(ref, onClose)
  return (
    <div className={cn('fixed inset-0 z-[90] flex', wrapClass)}>
      <motion.div {...fade} className="absolute inset-0 bg-navy/60" onClick={onClose} aria-hidden="true" />
      <motion.div
        ref={ref}
        {...motionProps}
        role={role}
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={cn('relative flex flex-col bg-surface text-ink shadow-2xl', className)}
      >
        {children}
      </motion.div>
    </div>
  )
}

/** Centred dialog on desktop, bottom-aligned on phones. */
export const Modal = ({ open, onClose, title, description, icon: Icon, footer, children, role }) => {
  const id = useId()
  return createPortal(
    <AnimatePresence>
      {open ? (
        <Panel
          motionProps={pop}
          role={role}
          onClose={onClose}
          labelledBy={`${id}-title`}
          describedBy={description ? `${id}-desc` : undefined}
          wrapClass="items-end justify-center sm:items-center sm:p-4"
          className="max-h-[92dvh] w-full max-w-md rounded-t-2xl border border-line sm:rounded-2xl"
        >
          <div className="flex items-start gap-3 p-5 pb-0 sm:p-6 sm:pb-0">
            {Icon ? <Icon className="mt-0.5 size-6 shrink-0 text-link" aria-hidden="true" /> : null}
            <h2 id={`${id}-title`} className="min-w-0 flex-1 text-xl font-semibold">{title}</h2>
            <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2 -mt-2" />
          </div>
          <div className="overflow-y-auto p-5 pt-2 sm:p-6 sm:pt-2">
            {description ? <p id={`${id}-desc`} className="text-sm leading-6 text-muted">{description}</p> : null}
            {children}
          </div>
          {footer ? (
            <div className="flex flex-col-reverse gap-2 border-t border-line p-4 sm:flex-row sm:justify-end sm:px-6">{footer}</div>
          ) : null}
        </Panel>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

const SIDES = {
  left: { wrap: 'justify-start', panel: 'h-full w-72 max-w-[85vw]' },
  right: { wrap: 'justify-end', panel: 'h-full w-full max-w-xl border-l border-line' },
  bottom: { wrap: 'items-end', panel: 'max-h-[90dvh] w-full rounded-t-2xl' },
}

/** Panel that slides in from the left, right or bottom edge. */
export const Drawer = ({ open, onClose, side = 'right', label, className, children }) =>
  createPortal(
    <AnimatePresence>
      {open ? (
        <Panel
          motionProps={slideFrom(side)}
          label={label}
          onClose={onClose}
          wrapClass={SIDES[side].wrap}
          className={cn(SIDES[side].panel, className)}
        >
          {children}
        </Panel>
      ) : null}
    </AnimatePresence>,
    document.body,
  )

export const BottomSheet = (props) => <Drawer side="bottom" {...props} />

export const ConfirmDialog = ({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) => (
  <Modal
    open={open}
    role="alertdialog"
    onClose={loading ? undefined : onCancel}
    title={title}
    description={description}
    footer={
      <>
        <Button variant="secondary" onClick={onCancel} disabled={loading} data-autofocus>Go back</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>
    }
  />
)
