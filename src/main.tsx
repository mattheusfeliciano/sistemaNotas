import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AuthGate } from './features/auth/AuthGate'
import { LocaleProvider } from './contexts/LocaleContext'
import './styles.css'

createRoot(document.getElementById('root')!).render(<React.StrictMode><LocaleProvider><AuthGate><App /></AuthGate></LocaleProvider></React.StrictMode>)
