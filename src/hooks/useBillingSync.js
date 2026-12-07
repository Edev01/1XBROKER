import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { billingApi } from '../api'

const RETURN_PARAMS = ['billing', 'tracker', 'token', 'reference', 'order_id']

/**
 * Keeps the signed-in user's billing state fresh and confirms a payment after Safepay returns.
 * The return parameters are read once, on first load, so later URL changes can't confirm again.
 */
export const useBillingSync = ({ onUserUpdate, setToast }) => {
  const [returnSearch] = useState(() => window.location.search)
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  })

  useEffect(() => {
    let cancelled = false
    const applyBilling = (billing) => {
      if (!billing || cancelled) return
      onUserUpdate?.((current) => {
        if (!current) return current
        // Don't let a stale unpaid /me response overwrite a fresher unlocked state
        // (common race right after Safepay return + webhook).
        const prev = current.billing
        if (
          prev
          && (prev.allowed === true || String(prev.status || '').toLowerCase() === 'active')
          && billing.allowed === false
          && String(billing.status || '').toLowerCase() !== 'canceled'
        ) {
          return current
        }
        return { ...current, billing }
      })
    }
    const onEvent = (event) => applyBilling(event.detail)
    window.addEventListener('datalou-billing', onEvent)

    const params = new URLSearchParams(returnSearch)
    const billingFlag = String(params.get('billing') || '').toLowerCase()
    const fromCheckout =
      billingFlag === 'success'
      || params.has('tracker')
      || params.has('token')

    const syncBilling = async () => {
      if (fromCheckout && billingFlag !== 'cancel') {
        try {
          const confirmed = await billingApi.confirm({
            tracker: params.get('tracker') || params.get('token') || '',
            reference: params.get('order_id') || params.get('reference') || '',
          })
          applyBilling(confirmed?.data || confirmed)
        } catch {
          // Webhook may already have marked paid — fall through to polling /me.
        }

        let unlocked = false
        for (let i = 0; i < 8 && !cancelled; i += 1) {
          try {
            const me = await billingApi.me()
            const billing = me?.data || me
            applyBilling(billing)
            if (
              billing?.allowed === true
              || String(billing?.status || '').toLowerCase() === 'active'
              || billing?.paywall === false
            ) {
              unlocked = true
              break
            }
          } catch { /* retry */ }
          await new Promise((r) => setTimeout(r, 900))
        }

        if (!cancelled && unlocked) {
          setToast?.({ type: 'success', message: 'Payment received. Your account is unlocked.' })
        }

        if (!cancelled) {
          const url = new URL(window.location.href)
          RETURN_PARAMS.forEach((k) => url.searchParams.delete(k))
          navigateRef.current(`${url.pathname}${url.search}${url.hash}`, { replace: true })
        }
        return
      }

      try {
        const me = await billingApi.me()
        applyBilling(me?.data || me)
      } catch { /* keep the last known state */ }
    }

    syncBilling()
    return () => {
      cancelled = true
      window.removeEventListener('datalou-billing', onEvent)
    }
  }, [onUserUpdate, returnSearch, setToast])
}
