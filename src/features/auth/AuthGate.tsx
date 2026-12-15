import { lazy, Suspense, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowRight, Eye, EyeOff, GraduationCap, LockKeyhole, Mail } from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import LoadingSpinner from '../../components/feedback/LoadingSpinner'
import { AuthProvider } from './AuthContext'
import type { StaffRole } from './AuthContext'
import { useLocale } from '../../contexts/LocaleContext'
import LoginIllustration from './LoginIllustration'
import LoginFooter from './LoginFooter'

const StudentPortal = lazy(() => import('../alunos/components/StudentPortal'))

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useLocale()
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [staffStatus, setStaffStatus] = useState<'checking' | 'ativo' | 'pendente' | 'bloqueado' | 'error'>('checking')
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null)
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [showPassword, setShowPassword] = useState(false)
  const [showStudentPortal, setShowStudentPortal] = useState(false)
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

  useEffect(() => {
    if (!session?.user || !supabase) return
    let active = true
    setStaffStatus('checking')
    supabase.from('profiles').select('staff_status, staff_role').eq('id', session.user.id).single()
      .then(({ data, error: profileError }) => {
        if (!active) return
        if (profileError || !['gestao', 'professor'].includes(data.staff_role)) {
          setStaffStatus('error')
          setStaffRole(null)
          return
        }
        setStaffStatus(data.staff_status as 'ativo' | 'pendente' | 'bloqueado')
        setStaffRole(data.staff_role as StaffRole)
      }, () => { if (active) setStaffStatus('error') })
    return () => { active = false }
  }, [session?.user.id])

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
        if (!data.session) setMessage(t('Conta criada. Confirme o e-mail; depois aguarde a liberação da gestão.'))
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
        if (authError) throw authError
      }
    } catch {
      setError(t(mode === 'signup' ? 'Não foi possível criar a conta. Verifique os dados e tente novamente.' : 'E-mail ou senha inválidos. Confira os dados e tente novamente.'))
    } finally { setPending(false) }
  }

  if (!isSupabaseConfigured || !supabase) return <main className="auth-screen"><section className="auth-card setup-card"><div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div><p className="auth-eyebrow">{t('CONFIGURAÇÃO NECESSÁRIA')}</p><h1>{t('Conecte seu projeto Supabase')}</h1><p className="auth-copy">{t('Crie um arquivo .env.local na raiz, usando a URL do projeto e a chave publicável do Supabase. Depois, aplique as migrations em supabase/migrations.')}</p><pre>{'VITE_SUPABASE_URL=https://seu-projeto.supabase.co\nVITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publicavel'}</pre><p className="auth-footnote">{t('Não use a chave secreta ou service_role no navegador.')}</p></section></main>
  if (showStudentPortal) return <Suspense fallback={<main className="auth-screen"><div className="auth-loading auth-loading-screen" role="status" aria-live="polite"><LoadingSpinner size="large" /><strong>{t('Quase lá!')}</strong><span>{t('Consultando…')}</span></div></main>}><StudentPortal onBack={() => setShowStudentPortal(false)} /></Suspense>
  const db = supabase
  if (checking) return <main className="auth-screen"><div className="auth-loading auth-loading-screen" role="status" aria-live="polite"><LoadingSpinner size="large" /><strong>{t('Quase lá!')}</strong><span>{t('Verificando sessão…')}</span></div></main>
  if (session?.user && staffStatus === 'checking') return <main className="auth-screen"><div className="auth-loading auth-loading-screen" role="status" aria-live="polite"><LoadingSpinner size="large" /><strong>{t('Quase lá!')}</strong><span>{t('Verificando sessão…')}</span></div></main>
  if (session?.user && staffStatus !== 'ativo') return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div><p className="auth-eyebrow">{t('ÁREA DO PROFESSOR')}</p><h1>{t(staffStatus === 'pendente' ? 'Sua conta aguarda liberação da gestão da escola.' : staffStatus === 'bloqueado' ? 'Esta conta não tem acesso liberado. Fale com a gestão da escola.' : 'Não foi possível verificar as permissões da conta. Tente novamente.')}</h1><button className="button button-dark auth-submit" onClick={() => staffStatus === 'error' ? window.location.reload() : void db.auth.signOut()}>{t(staffStatus === 'error' ? 'Tentar novamente' : 'Sair')}</button></section></main>
  if (session?.user && staffRole) return <AuthProvider value={{ user: session.user, staffRole, signOut: async () => { await db.auth.signOut() } }}>{children}</AuthProvider>

  return <main className="auth-screen login-screen"><div className="login-frame"><section className="auth-card login-card">
    <div className="auth-brand login-brand"><span><GraduationCap size={40} strokeWidth={2.2} /></span><strong>ponto<span>.</span></strong></div>
    <p className="auth-eyebrow login-eyebrow">{t('PAINEL DE NOTAS')}</p>
    <h1>{t(mode === 'signin' ? 'Bem-vindo de volta!' : 'Crie sua conta.')}</h1>
    <p className="auth-copy login-copy">{t(mode === 'signin' ? 'Acesse sua conta para organizar suas turmas, avaliações e acompanhar o desempenho dos alunos.' : 'Sua área de trabalho, organizada em um só lugar.')}</p>
    <form className="auth-form login-form" onSubmit={submit}>
      <label className="field-label login-field">{t('E-mail')}<span className="login-input-wrap"><Mail size={23} aria-hidden="true" /><input name="email" type="email" autoComplete="email" placeholder={t('seu@email.com')} required maxLength={254} /></span></label>
      <label className="field-label login-field">{t('Senha')}<span className="login-input-wrap"><LockKeyhole size={23} aria-hidden="true" /><input name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={t(mode === 'signup' ? 'Mínimo de 8 caracteres' : 'Sua senha')} required minLength={mode === 'signup' ? 8 : 1} maxLength={128} /><button className="auth-password-toggle" type="button" aria-label={t(showPassword ? 'Ocultar senha' : 'Mostrar senha')} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff size={21} /> : <Eye size={21} />}</button></span></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {message && <p className="auth-message" role="status">{message}</p>}
      <button className="button button-dark auth-submit login-submit" type="submit" disabled={pending}>{pending ? <><LoadingSpinner size="small" /> {t('Aguarde…')}</> : <>{t(mode === 'signin' ? 'Entrar' : 'Criar conta')} <ArrowRight size={22} /></>}</button>
    </form>
    {mode === 'signin' && <button className="auth-portal-link login-portal-link" type="button" onClick={() => { setShowStudentPortal(true); setError('') }}>{t('Sou um estudante: verificar notas e materiais')}</button>}
    <p className="auth-switch login-switch">{t(mode === 'signin' ? 'Não tem uma conta?' : 'Já tem uma conta?')} <button type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setShowPassword(false); setError(''); setMessage('') }}>{t(mode === 'signin' ? 'Criar conta' : 'Entrar')}</button></p>
    <p className="auth-footnote login-footnote">{t('Continuando, você confirma que está usando seu próprio espaço para gerenciar suas aulas.')}</p>
    <LoginFooter />
  </section><aside className="login-visual" aria-label={t('Ilustração de organização de turmas e notas')}><LoginIllustration /><p>{t('Mais organização para ensinar.')}<strong>{t('Mais tempo para transformar.')}</strong><span /></p></aside></div></main>
}
