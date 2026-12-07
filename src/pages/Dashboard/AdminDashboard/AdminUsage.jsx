import { lazy, Suspense, useEffect, useState } from 'react'
import { ChartNoAxesColumn } from 'lucide-react'
import { adminApi } from '../../../api'
import ApiHitsRangeBar from '../../../components/ApiHitsRangeBar/ApiHitsRangeBar'
import { Card, Notice, Page, PageHeader, SkeletonBlock, StatStrip } from '../../../components/ui'
import { monthStartYmd, pktYmd, usageOptsFromRange } from '../../../utils/apiHitsRange'
import UsageTable from './UsageTable'
import { dailyRows, monthlyRows } from './usageSeries'

const RequestsGraph = lazy(() => import('./AdminCharts').then((m) => ({ default: m.RequestsGraph })))

const AdminUsage = ({ users }) => {
  const [preset, setPreset] = useState('month')
  const [from, setFrom] = useState(monthStartYmd())
  const [to, setTo] = useState(pktYmd())
  const [userId, setUserId] = useState('all')
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const payload = await adminApi.getUsage(usageOptsFromRange({ preset, from, to, userId }))
        if (!cancelled) setUsage(payload?.data || payload)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not load usage')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [preset, from, to, userId])

  return (
    <Page header={<PageHeader overlap icon={ChartNoAxesColumn} title="Usage" description="AI requests made to read WhatsApp messages. Dates are in Pakistan time." />}>
      <Card className="mx-auto w-fit max-w-full p-5 shadow-xl">
        <ApiHitsRangeBar {...{ preset, from, to, userId, users }} onPreset={setPreset} onFrom={setFrom} onTo={setTo} onUserId={setUserId} />
      </Card>
      {error ? <Notice tone="danger" title="Usage could not be loaded" className="mt-6">{error}</Notice> : (
        <div className="mt-6 space-y-8">
          <StatStrip
            loading={loading}
            items={[
              { label: 'Selected dates', value: usage?.hits, note: usage?.rangeLabel || usage?.monthLabel },
              { label: 'This month', value: usage?.currentMonth, note: usage?.currentMonthLabel },
              { label: 'All time', value: usage?.allTime },
            ]}
          />
          {loading ? <SkeletonBlock className="h-64 rounded-2xl" /> : (
            <>
              <Suspense fallback={<SkeletonBlock className="h-80 rounded-2xl" />}>
                <RequestsGraph rows={dailyRows(usage) || monthlyRows(usage)} description={dailyRows(usage) ? 'Per day in the selected dates' : 'Per month'} />
              </Suspense>
              {usage?.custom || usage?.grain === 'day' ? (
                <section>
                  <h2 className="mb-3 text-base font-semibold">Selected dates</h2>
                  <UsageTable caption="AI requests in the selected dates" rows={usage.byPeriod} period={usage.grain === 'day' ? 'Day' : 'Month'} empty="No requests in these dates. Choose a longer range." />
                </section>
              ) : null}
              <section>
                <h2 className="mb-3 text-base font-semibold">Recent months</h2>
                <UsageTable caption="AI requests by month" rows={usage?.byMonth} empty="No requests recorded yet." />
              </section>
            </>
          )}
        </div>
      )}
    </Page>
  )
}

export default AdminUsage
