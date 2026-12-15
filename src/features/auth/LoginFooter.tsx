import { useLocale } from '../../contexts/LocaleContext'

export default function LoginFooter() {
  const { t } = useLocale()

  return <footer className="login-copyright">© {new Date().getFullYear()} <a href="https://harya.com.br" target="_blank" rel="noopener noreferrer">harya.com.br - Harya Tech</a><span>·</span>{t('Todos os direitos reservados.')}</footer>
}
