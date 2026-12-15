import { BackendStatus } from './components/BackendStatus'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { isStandaloneApp } from './lib/pwa'

if (isStandaloneApp()) document.documentElement.dataset.pwa = 'true'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BackendStatus><App /></BackendStatus>
  </StrictMode>,
)
