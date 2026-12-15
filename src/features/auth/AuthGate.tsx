import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowRight, GraduationCap, LoaderCircle } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import { AuthProvider } from './AuthContext'
import { LanguageSwitch, useLocale } from '../../contexts/LocaleContext'

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useLocale()
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let active = true
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(t('Não foi possível verificar sua sessão. Tente recarregar a página.'))
      setSession(data.session)
      setChecking(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setChecking(false)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')
    setPending(true); setError(''); setMessage('')
    try {
      if (mode === 'signup') {
        if (password.length < 8) { setError(t('Use uma senha com pelo menos 8 caracteres.')); return }
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
        if (authError) throw authError
        if (!data.session) setMessage(t('Conta criada. Confira seu e-mail para confirmar o endereço antes de entrar.'))
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
        if (authError) throw authError
      }
    } catch {
      setError(t(mode === 'signup' ? 'Não foi possível criar a conta. Verifique os dados e tente novamente.' : 'E-mail ou senha inválidos. Confira os dados e tente novamente.'))
    } finally { setPending(false) }
  }

  if (!isSupabaseConfigured || !supabase) return <main className="auth-screen"><div className="auth-language"><LanguageSwitch /></div><section className="auth-card setup-card"><div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div><p className="auth-eyebrow">{t('CONFIGURAÇÃO NECESSÁRIA')}</p><h1>{t('Conecte seu projeto Supabase')}</h1><p className="auth-copy">{t('Crie um arquivo .env.local na raiz, usando a URL do projeto e a chave publicável do Supabase. Depois, aplique as migrations em supabase/migrations.')}</p><pre>{'VITE_SUPABASE_URL=https://seu-projeto.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publicavel'}</pre><p className="auth-footnote">{t('Não use a chave secreta ou service_role no navegador.')}</p></section></main>
  const db = supabase
  if (checking) return <main className="auth-screen"><div className="auth-language"><LanguageSwitch /></div><div className="auth-loading"><LoaderCircle className="spin" size={25} /> {t('Verificando sessão…')}</div></main>
  if (session?.user) return <AuthProvider value={{ user: session.user, signOut: async () => { await db.auth.signOut() } }}>{children}</AuthProvider>

  return <main className="auth-screen"><div className="auth-language"><LanguageSwitch /></div><section className="auth-card"><div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div><p className="auth-eyebrow">{t('ÁREA DO PROFESSOR')}</p><h1>{t(mode === 'signin' ? 'Que bom ter você de volta.' : 'Crie sua conta.')}</h1><p className="auth-copy">{t(mode === 'signin' ? 'Entre para acessar suas turmas e notas.' : 'Sua área de trabalho, organizada em um só lugar.')}</p><form className="auth-form" onSubmit={submit}><label className="field-label">{t('E-mail')}<input name="email" type="email" autoComplete="email" placeholder={t('voce@exemplo.com')} required maxLength={254} /></label><label className="field-label">{t('Senha')}<input name="password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={t(mode === 'signup' ? 'Mínimo de 8 caracteres' : 'Sua senha')} required minLength={mode === 'signup' ? 8 : 1} maxLength={128} /></label>{error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-message" role="status">{message}</p>}<button className="button button-dark auth-submit" type="submit" disabled={pending}>{pending ? <><LoaderCircle className="spin" size={16} /> {t('Aguarde…')}</> : <>{t(mode === 'signin' ? 'Entrar' : 'Criar conta')} <ArrowRight size={16} /></>}</button></form><p className="auth-switch">{t(mode === 'signin' ? 'Ainda não tem uma conta?' : 'Já tem uma conta?')} <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setMessage('') }}>{t(mode === 'signin' ? 'Criar conta' : 'Entrar')}</button></p><p className="auth-footnote">{t('Ao continuar, você confirma que está usando este espaço para gerenciar suas próprias turmas.')}</p></section></main>
}
