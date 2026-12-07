import { useState } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { API_ENDPOINTS } from '../../api'
import { cn } from '../../lib/cn'
import { Button, Card, Notice, Page, PageHeader, PasswordInput, SuccessTick } from '../ui'

const MIN_LENGTH = 6
const EMPTY = { current: '', next: '', confirm: '' }

const validate = ({ current, next, confirm }) => {
  const errors = {}
  if (!current) errors.current = 'Enter your current password'
  if (!next) errors.next = 'Enter a new password'
  else if (next.length < MIN_LENGTH) errors.next = `Use at least ${MIN_LENGTH} characters`
  else if (next === current) errors.next = 'Choose a password different from your current one'
  if (!confirm) errors.confirm = 'Type the new password again'
  else if (confirm !== next) errors.confirm = 'The passwords do not match'
  return errors
}

const post = async (url, body, token) => {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'bypass-tunnel-reminder': 'true',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error("Can't reach the server. Check your internet connection and try again.")
  }
}

const readError = async (response, fallback) => {
  const body = await response.json().catch(() => ({}))
  return body?.message || body?.error || fallback
}

/** A rough guide only. Length counts most. */
const strengthOf = (password) => {
  if (!password) return { level: 0, label: '' }
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length
  if (password.length >= 12 && kinds >= 3) return { level: 3, label: 'Strong', color: 'bg-success-500' }
  if (password.length >= 8 && kinds >= 2) return { level: 2, label: 'Fair', color: 'bg-amber-500' }
  return { level: 1, label: 'Weak', color: 'bg-danger' }
}

const Rule = ({ met, children }) => (
  <li className={cn('flex items-center gap-2.5 transition-colors duration-200', met ? 'text-ink' : 'text-muted')}>
    <span className={cn('flex size-5 items-center justify-center rounded-full transition-colors duration-200', met ? 'bg-success-500 text-white' : 'border border-line-strong')} aria-hidden="true">
      {met ? <Check className="size-3.5" strokeWidth={3} /> : null}
    </span>
    {children}{met ? <span className="sr-only">: done</span> : null}
  </li>
)

const ResetPassword = ({ userEmail, setToast, onPasswordChanged }) => {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFormError('')
    const found = validate(form)
    setErrors(found)
    const firstInvalid = Object.keys(found)[0]
    if (firstInvalid) {
      event.currentTarget.elements[firstInvalid]?.focus()
      return
    }

    setSaving(true)
    try {
      if (!userEmail) throw new Error('Your account could not be identified. Sign out, sign in and try again.')
      // The reset call does not check the old password, so signing in with it does
      const check = await post(API_ENDPOINTS.login, { email: userEmail, password: form.current })
      if (check.status === 401) {
        setErrors({ current: 'This is not your current password' })
        return
      }
      if (!check.ok) throw new Error(await readError(check, 'Your current password could not be checked'))

      const response = await post(API_ENDPOINTS.resetPassword, { newPassword: form.next }, localStorage.getItem('authToken'))
      if (!response.ok) throw new Error(await readError(response, 'Your password was not changed. Try again.'))
      setForm(EMPTY)
      setSaved(true)
      setToast?.({ type: 'success', message: 'Password changed' })
      onPasswordChanged?.()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const field = (name) => ({
    name,
    value: form[name],
    error: errors[name],
    onChange: (event) => {
      const { value } = event.target
      setForm((prev) => ({ ...prev, [name]: value }))
      setErrors((prev) => ({ ...prev, [name]: '' }))
      setSaved(false)
    },
  })

  const { current, next, confirm } = form
  const strength = strengthOf(next)

  return (
    <Page
      header={(
        <PageHeader overlap icon={ShieldCheck} title="Change password" description="Your account holds your clients' numbers and your private notes. A password you use only here keeps them safe." />
      )}
    >
      <Card className="mx-auto grid max-w-4xl overflow-hidden shadow-xl md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6 sm:p-8">
          {formError ? <Notice tone="danger" title="Password not changed">{formError}</Notice> : null}
          <PasswordInput label="Current password" autoComplete="current-password" className="!h-12" {...field('current')} />
          <div>
            <PasswordInput label="New password" autoComplete="new-password" className="!h-12" {...field('next')} />
            <div className="mt-3 flex items-center gap-3" aria-live="polite">
              <span className="flex flex-1 gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((step) => <span key={step} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-200', strength.level >= step ? strength.color : 'bg-sunken')} />)}
              </span>
              <span className="w-16 text-right text-sm text-muted">{strength.label}</span>
            </div>
          </div>
          <PasswordInput label="Confirm new password" autoComplete="new-password" className="!h-12" {...field('confirm')} />
          <Button type="submit" size="lg" className="w-full" loading={saving}>{saving ? 'Changing password…' : 'Change password'}</Button>
          {saved ? <p className="flex animate-fadeIn items-center justify-center gap-2 text-sm"><SuccessTick className="size-5" /> Password changed</p> : null}
        </form>

        <div className="border-line bg-canvas p-6 max-md:border-t sm:p-8 md:border-l">
          <h2 className="mb-4 text-base font-semibold">Your new password</h2>
          <ul className="space-y-3 text-sm">
            <Rule met={next.length >= MIN_LENGTH}>At least {MIN_LENGTH} characters</Rule>
            <Rule met={Boolean(next) && Boolean(current) && next !== current}>Different from your current password</Rule>
            <Rule met={Boolean(next) && next === confirm}>Both new passwords match</Rule>
          </ul>
          {userEmail ? <p className="mt-6 truncate border-t border-line pt-4 text-sm text-muted" title={userEmail}>Signed in as {userEmail}</p> : null}
        </div>
      </Card>
    </Page>
  )
}

export default ResetPassword
