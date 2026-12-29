import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AppErrorBoundary } from './components/layout/AppErrorBoundary'
import { UpdatePrompt } from './components/layout/UpdatePrompt'
import { registerServiceWorker, applyServiceWorkerUpdate, hasWaitingServiceWorkerUpdate } from './app/registerServiceWorker'

registerServiceWorker()

// Vite fires `vite:preloadError` when a hashed chunk/CSS fails to preload after a new deploy
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    if (navigator.onLine === false) return
    try {
      const last = Number(sessionStorage.getItem('talaie_chunk_reload_at') || 0)
      if (Date.now() - last > 15_000) {
        sessionStorage.setItem('talaie_chunk_reload_at', String(Date.now()))
        if (hasWaitingServiceWorkerUpdate()) applyServiceWorkerUpdate()
        else window.location.reload()
      }
    } catch {
      window.location.reload()
    }
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
      <UpdatePrompt />
    </AppErrorBoundary>
  </StrictMode>,
)
