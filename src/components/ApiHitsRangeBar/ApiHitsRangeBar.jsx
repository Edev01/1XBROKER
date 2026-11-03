import CustomDropdown from '../ui/CustomDropdown'
import { RANGE_PRESETS, monthStartYmd, pktYmd } from '../../utils/apiHitsRange'

const inputClass =
  'h-9 rounded-xl border border-slate-200 bg-ps-surface px-3 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200'

const ApiHitsRangeBar = ({
  preset,
  onPreset,
  from,
  to,
  onFrom,
  onTo,
  userId,
  onUserId,
  users = null,
}) => {
  const today = pktYmd()
  const handlePreset = (next) => {
    onPreset(next)
    if (next === 'custom') {
      onFrom?.(from || monthStartYmd())
      onTo?.(to || today)
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      {users ? (
        <CustomDropdown
          label="User"
          value={String(userId || 'all')}
          options={['all', ...users.map((u) => String(u.id))]}
          onChange={onUserId}
          formatOption={(v) => {
            if (v === 'all') return 'All users'
            const u = users.find((row) => String(row.id) === String(v))
            if (!u) return v
            return `${u.name || u.fullName || u.email} (#${u.id})`
          }}
          minMenuWidth={220}
          className="w-auto min-w-[12rem] [&>button]:h-9 [&>button]:rounded-xl [&>button]:px-3 [&>button]:text-xs [&>button]:font-bold"
        />
      ) : null}
      <CustomDropdown
        label="Range"
        value={preset}
        options={RANGE_PRESETS.map((p) => p.id)}
        onChange={handlePreset}
        formatOption={(v) => RANGE_PRESETS.find((p) => p.id === v)?.label || v}
        minMenuWidth={160}
        className="w-auto min-w-[10rem] [&>button]:h-9 [&>button]:rounded-xl [&>button]:px-3 [&>button]:text-xs [&>button]:font-bold"
      />
      {preset === 'custom' ? (
        <>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">From</span>
            <input type="date" value={from || monthStartYmd()} max={to || today} onChange={(e) => onFrom(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">To</span>
            <input type="date" value={to || today} min={from || undefined} max={today} onChange={(e) => onTo(e.target.value)} className={inputClass} />
          </label>
        </>
      ) : null}
    </div>
  )
}

export default ApiHitsRangeBar
