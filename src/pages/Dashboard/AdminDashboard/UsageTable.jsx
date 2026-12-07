import { Table } from '../../../components/ui'
import { formatCount } from './userFormat'

/** AI requests per day or month. */
const UsageTable = ({ rows, caption, period = 'Month', empty, bare }) => (
  <Table
    bare={bare}
    caption={caption}
    rows={rows || []}
    rowKey={(row) => row.key || `${row.year}-${row.month}-${row.label}`}
    empty={empty}
    columns={[
      { key: 'label', header: period, render: (row) => <span className="font-medium">{row.label}</span> },
      { key: 'hits', header: 'Requests', align: 'right', render: (row) => formatCount(row.hits) },
      { key: 'ok', header: 'Successful', align: 'right', render: (row) => formatCount(row.ok) },
    ]}
  />
)

export default UsageTable
