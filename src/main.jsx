import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import './index.css'
import App from './App.jsx'

// Earlier versions kept readable passwords and demo accounts in the browser. Remove them.
for (const key of ['local_users', 'registeredUsers', 'admin_active_tab', 'user_active_tab', 'theme']) {
  localStorage.removeItem(key)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
