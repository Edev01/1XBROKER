import { useState } from 'react'
import { API_ENDPOINTS } from '../../api'

const ResetPassword = ({ userEmail, setToast, onPasswordChanged }) => {
 const [oldPassword, setOldPassword] = useState('')
 const [newPassword, setNewPassword] = useState('')
 const [confirmPassword, setConfirmPassword] = useState('')
 const [showOldPassword, setShowOldPassword] = useState(false)
 const [showPassword, setShowPassword] = useState(false)
 const [showConfirmPassword, setShowConfirmPassword] = useState(false)
 const [isLoading, setIsLoading] = useState(false)
 const [errorMsg, setErrorMsg] = useState('')

 const handleReset = async (e) => {
 e.preventDefault()
 setErrorMsg('')

 if (!oldPassword) {
 setErrorMsg('Current password is required')
 return
 }
 if (!newPassword) {
 setErrorMsg('New password is required')
 return
 }
 if (newPassword.length < 6) {
 setErrorMsg('Password must be at least 6 characters')
 return
 }
 if (newPassword !== confirmPassword) {
 setErrorMsg('Passwords do not match')
 return
 }
 if (oldPassword === newPassword) {
 setErrorMsg('New password must be different from your current password')
 return
 }

 setIsLoading(true)

 try {
 const token = localStorage.getItem('authToken')
 const headers = {
 'Content-Type': 'application/json',
 'bypass-tunnel-reminder': 'true'
 }
 if (token) {
 headers['Authorization'] = `Bearer ${token}`
 }

 if (!userEmail) {
 throw new Error('Unable to identify the signed-in account')
 }

 const verificationResponse = await fetch(API_ENDPOINTS.login, {
 method: 'POST',
 headers: {
 'Content-Type': 'application/json',
 'bypass-tunnel-reminder': 'true'
 },
 body: JSON.stringify({
 email: userEmail,
 password: oldPassword
 })
 })

 if (!verificationResponse.ok) {
 if (verificationResponse.status === 401) {
 throw new Error('Current password is incorrect')
 }
 const verificationError = await verificationResponse.json().catch(() => ({}))
 throw new Error(verificationError.message || verificationError.error || 'Unable to verify current password')
 }

 const response = await fetch(API_ENDPOINTS.resetPassword, {
 method: 'POST',
 headers,
 body: JSON.stringify({
 newPassword
 })
 })

 if (response.ok) {
 if (setToast) {
 setToast({ type: 'success', message: 'Password updated successfully' })
 }
 setOldPassword('')
 setNewPassword('')
 setConfirmPassword('')
 onPasswordChanged?.()
 } else {
 const errData = await response.json().catch(() => ({}))
 const errMsg = errData.message || errData.error || 'Failed to update password'
 throw new Error(errMsg)
 }
 } catch (err) {
 console.error(err)
 setErrorMsg(err.message)
 if (setToast) {
 setToast({ type: 'error', message: err.message })
 }
 } finally {
 setIsLoading(false)
 }
 }

 return (
 <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:py-8 lg:pl-28 lg:pr-8 xl:pl-32 transition-colors">
 <div className="mb-6">
 <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">Reset Password</h1>
 <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
 Change your temporary administrator-assigned password to a secure new one.
 </p>
 </div>

 <div className="max-w-xl bg-ps-surface rounded-2xl border border-slate-200 dark:border-slate-700 p-6 sm:p-8 shadow-sm transition-colors">
 <form onSubmit={handleReset} className="space-y-5 text-left">
 {errorMsg && (
 <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
 <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
 </svg>
 {errorMsg}
 </div>
 )}

 {/* Current Password */}
 <div>
 <label htmlFor="current-password" className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Current Password</label>
 <div className="relative">
 <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
 </svg>
 </span>
 <input
 id="current-password"
 type={showOldPassword ? 'text' : 'password'}
 autoComplete="current-password"
 value={oldPassword}
 onChange={(e) => setOldPassword(e.target.value)}
 className="w-full pl-11 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-ps-input"
 placeholder="Enter current password"
 />
 <button
 type="button"
 aria-label={showOldPassword ? 'Hide current password' : 'Show current password'}
 onClick={() => setShowOldPassword(!showOldPassword)}
 className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
 >
 {showOldPassword ? (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 01-1.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
 </svg>
 ) : (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
 <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
 </svg>
 )}
 </button>
 </div>
 </div>

 {/* New Password */}
 <div>
 <label htmlFor="new-password" className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">New Password</label>
 <div className="relative">
 <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
 </svg>
 </span>
 <input
 id="new-password"
 type={showPassword ? 'text' : 'password'}
 autoComplete="new-password"
 value={newPassword}
 onChange={(e) => setNewPassword(e.target.value)}
 className="w-full pl-11 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-ps-input"
 placeholder="Enter new password"
 />
 <button
 type="button"
 aria-label={showPassword ? 'Hide new password' : 'Show new password'}
 onClick={() => setShowPassword(!showPassword)}
 className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
 >
 {showPassword ? (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 01-1.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
 </svg>
 ) : (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
 <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
 </svg>
 )}
 </button>
 </div>
 </div>

 {/* Confirm Password */}
 <div>
 <label htmlFor="confirm-password" className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Confirm New Password</label>
 <div className="relative">
 <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 pointer-events-none">
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
 </svg>
 </span>
 <input
 id="confirm-password"
 type={showConfirmPassword ? 'text' : 'password'}
 autoComplete="new-password"
 value={confirmPassword}
 onChange={(e) => setConfirmPassword(e.target.value)}
 className="w-full pl-11 pr-11 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none text-sm transition-all text-slate-900 dark:text-white bg-ps-input"
 placeholder="Confirm new password"
 />
 <button
 type="button"
 aria-label={showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'}
 onClick={() => setShowConfirmPassword(!showConfirmPassword)}
 className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
 >
 {showConfirmPassword ? (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 01-1.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
 </svg>
 ) : (
 <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
 <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
 </svg>
 )}
 </button>
 </div>
 </div>

 {/* Submit Button */}
 <button
 type="submit"
 disabled={isLoading}
 className="w-full mt-4 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold hover:shadow-lg hover:shadow-emerald-500/20 active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
 >
 {isLoading ? (
 <>
 <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
 </svg>
 Updating Password...
 </>
 ) : (
 <>
 Change Password
 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
 <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
 </svg>
 </>
 )}
 </button>
 </form>
 </div>
 </div>
 )
}

export default ResetPassword
