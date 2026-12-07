import AdminDashboard from './AdminDashboard/AdminDashboard'
import UserDashboard from './UserDashboard/UserDashboard'

/** Admins and agents get separate apps. Each redirects addresses it doesn't own to its home page. */
const Dashboard = ({ onUserUpdate, ...props }) => (
  props.user?.role === 'admin'
    ? <AdminDashboard {...props} />
    : <UserDashboard {...props} onUserUpdate={onUserUpdate} />
)

export default Dashboard
