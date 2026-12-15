import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthGate } from './features/auth/AuthGate'
import { LocaleProvider } from './contexts/LocaleContext'
import LoadingSpinner from './components/feedback/LoadingSpinner'
import PwaExperience from './components/feedback/PwaExperience'
import { useLocale } from './contexts/LocaleContext'
import './styles.css'

const App = lazy(() => import('./App'))

function LoadingScreen() {
  const { t } = useLocale()
  return <main className="auth-screen"><div className="auth-loading auth-loading-screen" role="status" aria-live="polite"><LoadingSpinner size="large" /><strong>ponto.</strong><span>{t('Preparando suas turmas…')}</span></div></main>
}

createRoot(document.getElementById('root')!).render(<StrictMode><LocaleProvider><Suspense fallback={<LoadingScreen />}><AuthGate><App /></AuthGate></Suspense><PwaExperience /></LocaleProvider></StrictMode>)
