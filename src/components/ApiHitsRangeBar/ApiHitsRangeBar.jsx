import CustomDropdown from '../ui/CustomDropdown'
import { Input } from '../ui'
import { RANGE_PRESETS, monthStartYmd, pktYmd } from '../../utils/apiHitsRange'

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
    <div className="flex flex-wrap items-end gap-4">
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
          className="w-auto min-w-[12rem] [&>button]:h-11"
        />
      ) : null}
      <CustomDropdown
        label="Dates"
        value={preset}
        options={RANGE_PRESETS.map((p) => p.id)}
        onChange={handlePreset}
        formatOption={(v) => RANGE_PRESETS.find((p) => p.id === v)?.label || v}
        minMenuWidth={160}
        className="w-auto min-w-[10rem] [&>button]:h-11"
      />
      {preset === 'custom' ? (
        <>
          <Input label="From" type="date" value={from || monthStartYmd()} max={to || today} onChange={(e) => onFrom(e.target.value)} />
          <Input label="To" type="date" value={to || today} min={from || undefined} max={today} onChange={(e) => onTo(e.target.value)} />
        </>
      ) : null}
    </div>
  )
}

export default ApiHitsRangeBar
