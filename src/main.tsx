import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// In development, unregister any existing service workers to avoid stale cache
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister()
    }
  })
} else {
  // Register Service Worker with update notification (production only)
  const updateSW = registerSW({
    onNeedRefresh() {
      if (confirm('A new version of the app is available. Reload to update?')) {
        updateSW(true)
      }
    },
    onOfflineReady() {
      console.log('App is ready for offline use')
    },
  })
}
