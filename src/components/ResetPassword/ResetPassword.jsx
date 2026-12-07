import { useState } from 'react'
import { API_ENDPOINTS } from '../../api'
import { Button, Card, Notice, Page, PageHeader, PasswordInput, SuccessTick } from '../ui'

const EMPTY = { current: '', next: '', confirm: '' }

const validate = ({ current, next, confirm }) => {
  const errors = {}
  if (!current) errors.current = 'Enter your current password'
  if (!next) errors.next = 'Enter a new password'
  else if (next.length < 6) errors.next = 'Use at least 6 characters'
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

  return (
    <Page>
      <PageHeader title="Change password" description="Use a password you don't use anywhere else." />
      <Card className="max-w-xl p-5 sm:p-6">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {formError ? <Notice tone="danger" title="Password not changed">{formError}</Notice> : null}
          <PasswordInput label="Current password" autoComplete="current-password" {...field('current')} />
          <PasswordInput label="New password" autoComplete="new-password" hint="At least 6 characters" {...field('next')} />
          <PasswordInput label="Confirm new password" autoComplete="new-password" {...field('confirm')} />
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" loading={saving}>{saving ? 'Changing password…' : 'Change password'}</Button>
            {saved ? <p className="flex animate-fadeIn items-center gap-2 text-sm"><SuccessTick className="size-5" /> Password changed</p> : null}
          </div>
        </form>
      </Card>
    </Page>
  )
}

export default ResetPassword
