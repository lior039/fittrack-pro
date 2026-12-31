import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/heebo'
import './index.css'
import App from './App'
import { SettingsProvider } from './state/SettingsProvider'
import { markOfflineLaunchIfOffline } from './fight/store'

const container = document.getElementById('root')
if (!container) throw new Error('Root container is missing')

createRoot(container).render(
  <StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </StrictMode>,
)

// Fight Academy: record a cold start without network as offline evidence (never blocks startup).
void markOfflineLaunchIfOffline().catch(() => undefined)
