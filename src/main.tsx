import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { addPrivateFont } from './fonts/privateFont'
import Root from './Root.tsx'

// A page left open across an update asks for files that are gone. Open the new version, but never in a loop.
window.addEventListener('vite:preloadError', () => {
  if (Date.now() - Number(sessionStorage.getItem('reloaded') ?? 0) < 30_000) return
  sessionStorage.setItem('reloaded', String(Date.now()))
  location.reload()
})

addPrivateFont()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
