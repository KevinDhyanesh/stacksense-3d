import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { addPrivateFont } from './fonts/privateFont'
import Root from './Root.tsx'

addPrivateFont()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
