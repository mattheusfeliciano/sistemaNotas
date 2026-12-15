import { useEffect, useState } from 'react'
import { RefreshCw, Share } from 'lucide-react'
import { useLocale } from '../../contexts/LocaleContext'

type InstallableNavigator = Navigator & { standalone?: boolean }

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as InstallableNavigator).standalone)
}

export default function PwaExperience() {
  const { t } = useLocale()
  const [iosInstallHint, setIosInstallHint] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const [installHintDismissed, setInstallHintDismissed] = useState(false)

  useEffect(() => {
    setIosInstallHint(isIosDevice() && !isInstalled())
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return

    let mounted = true
    let reloading = false
    let currentRegistration: ServiceWorkerRegistration | null = null
    const detectWaitingWorker = () => {
      if (mounted && currentRegistration?.waiting && navigator.serviceWorker.controller) {
        setRegistration(currentRegistration)
        setUpdateReady(true)
      }
    }
    const checkForUpdate = () => {
      void currentRegistration?.update().catch(() => undefined)
      void fetch('/index.html', { cache: 'no-store', credentials: 'same-origin' }).then((response) => response.text()).then((html) => {
        const publishedEntry = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/i)?.[1]
        const loadedEntry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src')
        if (mounted && publishedEntry && loadedEntry && new URL(publishedEntry, location.origin).pathname !== new URL(loadedEntry, location.origin).pathname) {
          setRegistration(currentRegistration)
          setUpdateReady(true)
        }
      }).catch(() => undefined)
    }
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') checkForUpdate() }
    const onControllerChange = () => {
      if (!reloading) {
        reloading = true
        window.location.reload()
      }
    }

    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((nextRegistration) => {
      if (!mounted) return
      currentRegistration = nextRegistration
      setRegistration(nextRegistration)
      detectWaitingWorker()
      nextRegistration.addEventListener('updatefound', () => {
        nextRegistration.installing?.addEventListener('statechange', detectWaitingWorker)
      })
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
      document.addEventListener('visibilitychange', onVisibilityChange)
      window.addEventListener('focus', checkForUpdate)
      checkForUpdate()
    }).catch(() => undefined)

    const periodicCheck = window.setInterval(checkForUpdate, 60 * 60 * 1000)
    return () => {
      mounted = false
      window.clearInterval(periodicCheck)
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', checkForUpdate)
    }
  }, [])

  const applyUpdate = () => {
    registration?.waiting?.postMessage('SKIP_WAITING')
    setUpdateReady(false)
    window.location.reload()
  }

  if (updateReady) return <aside className="pwa-notice" role="status">
    <span>{t('Uma nova versão do Ponto está pronta.')}</span>
    <button className="button button-dark" type="button" onClick={applyUpdate}><RefreshCw size={15} />{t('Atualizar agora')}</button>
  </aside>

  if (iosInstallHint && !installHintDismissed) return <aside className="pwa-notice pwa-install-notice">
    <div><strong>{t('Instale o Ponto no iPhone')}</strong><span>{t('No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.')}</span></div>
    <Share size={19} aria-hidden="true" />
    <button className="pwa-dismiss" type="button" aria-label={t('Fechar')} onClick={() => setInstallHintDismissed(true)}>×</button>
  </aside>

  return null
}
