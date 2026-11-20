import '@fontsource-variable/fraunces'
import '@fontsource-variable/inter-tight'
import './styles/globals.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { startSync } from './core/sync'
import { prefetchScreens } from './app/prefetchScreens'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Background sync between devices. Stays local-only (no network) until Supabase env vars exist and you sign in.
startSync()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// After the first screen is up, quietly load the other screens so every tab opens instantly.
prefetchScreens()
