import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { adminApi } from '../../../api'
import { Button, Card, Input, Notice, Page, PageHeader, PasswordInput } from '../../../components/ui'

const EMPTY_USER = { fullName: '', email: '', password: '', phone_number: '' }

const validateNewUser = (form) => {
  const errors = {}
  if (!form.fullName.trim()) errors.fullName = 'Enter their full name'
  if (!form.email.trim()) errors.email = 'Enter their email address'
  else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Enter an email address like name@example.com'
  if (!form.password) errors.password = 'Enter a temporary password'
  else if (form.password.length < 6) errors.password = 'Use at least 6 characters'
  if (!form.phone_number.trim()) errors.phone_number = 'Enter their phone number'
  return errors
}

const AdminCreateUser = ({ setToast, onUserCreated }) => {
  const [form, setForm] = useState(EMPTY_USER)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = ({ target: { name, value } }) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setServerError('')
    const found = validateNewUser(form)
    setErrors(found)
    const firstInvalid = Object.keys(found)[0]
    if (firstInvalid) {
      event.currentTarget.elements[firstInvalid]?.focus()
      return
    }

    setLoading(true)
    try {
      await adminApi.createUser({
        email: form.email.trim(),
        password: form.password,
        name: form.fullName.trim(),
        phone_number: form.phone_number.trim(),
      })
      setToast({ type: 'success', message: `${form.fullName.trim()} was created. They must pay PKR 7,000 per month before using Datalou.` })
      setForm(EMPTY_USER)
      onUserCreated()
    } catch (err) {
      // The form keeps its values so the admin can correct them and try again
      setServerError(err.status ? err.message : "Can't reach the server. The user was not confirmed as created. Check the users list before trying again.")
    } finally {
      setLoading(false)
    }
  }

  const field = (name) => ({ name, value: form[name], onChange: handleChange, error: errors[name] })

  return (
    <Page header={<PageHeader overlap icon={UserPlus} title="Create user" description="Add an agent to Datalou and give them a temporary password." />}>
      <Card className="mx-auto max-w-xl p-6 shadow-xl sm:p-8">
        <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-5">
          {serverError ? (
            <Notice tone="danger" title="User not created">{serverError}</Notice>
          ) : null}
          <Input label="Full name" autoComplete="off" {...field('fullName')} />
          <Input label="Email" type="email" autoComplete="off" {...field('email')} />
          <PasswordInput label="Temporary password" autoComplete="new-password" hint="At least 6 characters. They are asked to change it when they first sign in." {...field('password')} />
          <Input label="Phone number" type="tel" autoComplete="off" {...field('phone_number')} />
          <Button type="submit" loading={loading}>{loading ? 'Creating user…' : 'Create user'}</Button>
        </form>
      </Card>
    </Page>
  )
}

export default AdminCreateUser
