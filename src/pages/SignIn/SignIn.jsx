import { useState } from 'react'
import { CircleAlert } from 'lucide-react'
import { API_ENDPOINTS, isWhatsAppConnected, qrApi, scrapedChatsApi } from '../../api'
import { Button, Input, PasswordInput } from '../../components/ui'
import logo from '../../assets/datalou-logo.png'

const isTrueFlag = (value) => value === true || value === 1 || value === '1' || value === 'true'

const validate = ({ email, password }) => {
  const errors = {}
  if (!email.trim()) errors.email = 'Enter your email address'
  else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'Enter an email address like name@example.com'
  if (!password) errors.password = 'Enter your password'
  return errors
}

const requestSignIn = async ({ email, password }) => {
  let response
  try {
    response = await fetch(API_ENDPOINTS.login, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'bypass-tunnel-reminder': 'true' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new Error("Can't reach the server. Check your internet connection and try again.")
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.message || body?.error || 'The email or password is incorrect.')
  return body || {}
}

/** The server has used several response shapes, so each field is looked up in all of them. */
const readSession = (body, typedEmail) => {
  const data = body.data || {}
  const source = body.user || data.user || body
  const token = body.token || body.accessToken || data.token || data.accessToken || ''
  const email = source.email || typedEmail
  const linked = source.whatsappConnected ?? source.whatsapp_connected ?? body.whatsappConnected ?? data.whatsappConnected
  return {
    id: source.id || source._id || source.userId || '',
    fullName: source.fullName || source.name || email.split('@')[0],
    email,
    role: String(source.role || 'user').toLowerCase(),
    token,
    is_first_login: isTrueFlag(source.is_first_login ?? source.isFirstLogin ?? body.is_first_login ?? data.is_first_login),
    whatsappConnected: isWhatsAppConnected({
      linked,
      whatsappConnected: linked,
      status: source.whatsappStatus ?? source.whatsapp_status ?? body.whatsappStatus ?? data.whatsappStatus,
    }),
    billing: source.billing || body.billing || data.billing || null,
  }
}

/** Start loading WhatsApp data in the background. Signing in doesn't wait for it. */
const warmUp = ({ id, role, token, billing }) => {
  if (role === 'admin' || !id || billing?.paywall) return
  scrapedChatsApi.prefetchMonitoredChats({ userId: id, token, force: true })
  scrapedChatsApi.prefetchAllChats({ userId: id, token, force: true })
  qrApi.warmQrSession({ userId: id, token, force: true }).catch(() => {})
}

const SignIn = ({ onSignIn }) => {
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = ({ target: { name, value } }) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
  }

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

    setLoading(true)
    try {
      const email = form.email.trim()
      const session = readSession(await requestSignIn({ email, password: form.password }), email)
      if (!session.token) throw new Error('The server did not complete the sign in. Try again.')
      localStorage.setItem('authToken', session.token)
      warmUp(session)
      onSignIn(session)
    } catch (err) {
      setFormError(err.message)
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink lg:flex-row">
      <div className="brand-bands flex items-center px-6 py-10 lg:w-1/2 lg:px-16 xl:px-24">
        <div className="max-w-md text-white">
          <img src={logo} alt="Datalou" width="640" height="127" className="h-9 w-auto lg:h-14" />
          <p className="mt-8 hidden text-2xl font-medium leading-snug lg:block">
            Every listing from your WhatsApp groups, in one place you can search.
          </p>
        </div>
      </div>

      <main className="flex flex-1 items-start justify-center px-6 py-10 lg:items-center">
        <div className="page-enter w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-muted">Use the account your administrator gave you.</p>

          <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
            {formError ? (
              <div role="alert" className="flex items-start gap-2 rounded-md border border-danger bg-surface p-3 text-sm">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger dark:text-rose-300" aria-hidden="true" />
                {formError}
              </div>
            ) : null}
            <Input label="Email" name="email" type="email" autoComplete="username" value={form.email} onChange={handleChange} error={errors.email} />
            <PasswordInput label="Password" name="password" autoComplete="current-password" value={form.password} onChange={handleChange} error={errors.password} />
            <Button type="submit" size="lg" loading={loading} className="w-full">
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted">
            Forgot your password? Contact your administrator to reset your password.
          </p>
        </div>
      </main>
    </div>
  )
}

export default SignIn
