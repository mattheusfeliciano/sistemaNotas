import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, GraduationCap, KeyRound, LockKeyhole, Search } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import { useLocale } from '../../../contexts/LocaleContext'
import LoginFooter from '../../auth/LoginFooter'
import LoginIllustration from '../../auth/LoginIllustration'
import { consultStudentPortal } from '../services/studentPortalService'
import type { StudentPortalData } from '../services/studentPortalService'
import StudentPortalEnrollmentCard from './StudentPortalEnrollmentCard'

export default function StudentPortal({ onBack }: { onBack: () => void }) {
  const { t } = useLocale()
  const [result, setResult] = useState<StudentPortalData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const code = String(formData.get('code') ?? '').trim().toUpperCase()
    const pin = String(formData.get('pin') ?? '')
    if (!/^[A-Z2-7-]{20,32}$/.test(code) || !/^\d{8}$/.test(pin)) {
      setError(t('Informe o código e o PIN de 8 dígitos recebidos da escola.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      setResult(await consultStudentPortal(code, pin))
    } catch {
      setError(t('Não foi possível validar o acesso agora. Confira o código e o PIN ou tente novamente mais tarde.'))
    } finally {
      setBusy(false)
    }
  }

  function clearResult() {
    setResult(null)
    setError('')
  }

  return <main className={`auth-screen student-portal-screen ${result ? 'student-portal-results-screen' : 'login-screen student-access-screen'}`}>
    {!result ? <div className="login-frame">
      <section className="auth-card student-portal-card login-card student-access-card">
        <div className="auth-brand login-brand"><span><GraduationCap size={40} strokeWidth={2.2} /></span><strong>ponto<span>.</span></strong></div>
        <p className="auth-eyebrow login-eyebrow">{t('PORTAL DO ALUNO')}</p>
        <h1>{t('Consulte suas notas')}</h1>
        <p className="auth-copy login-copy">{t('Use o código e o PIN entregues pela gestão da escola para consultar suas notas e materiais.')}</p>
        <form className="auth-form login-form" onSubmit={(event) => void submit(event)}>
          <label className="field-label login-field">{t('Código de acesso')}<span className="login-input-wrap"><KeyRound size={22} aria-hidden="true" /><input name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={32} placeholder="Ex.: ABCDE-FGHIJ-KLMNP-QRSTU" /></span></label>
          <label className="field-label login-field">{t('PIN de 8 dígitos')}<span className="login-input-wrap"><LockKeyhole size={22} aria-hidden="true" /><input name="pin" type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{8}" minLength={8} maxLength={8} /></span></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="button button-dark auth-submit login-submit" type="submit" disabled={busy}>{busy ? <><LoadingSpinner size="small" />{t('Consultando…')}</> : <>{t('Consultar')} <Search size={18} /></>}</button>
        </form>
        <p className="auth-footnote student-portal-security-note"><LockKeyhole size={14} /> {t('Seus dados são privados. Após várias tentativas, o acesso fica temporariamente bloqueado.')}</p>
        <button className="student-portal-back login-portal-link" type="button" onClick={() => { clearResult(); onBack() }}><ArrowLeft size={15} />{t('Voltar para a área da equipe')}</button>
        <LoginFooter />
      </section>
      <aside className="login-visual" aria-label={t('Ilustração de organização de turmas e notas')}><LoginIllustration /><p>{t('Acompanhe seu progresso.')}<strong>{t('Suas conquistas em um só lugar.')}</strong><span /></p></aside>
    </div> : <section className="auth-card student-portal-card student-portal-result-frame">
      <div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div>
      <div className="student-portal-result-heading"><div><p className="auth-eyebrow">{t('PORTAL DO ALUNO')}</p><h1>{t('Olá')}, {result.studentName}</h1><p className="student-portal-welcome-copy">{t('Confira suas turmas, notas e materiais em um só lugar.')}</p></div><button className="button button-light" type="button" onClick={clearResult}>{t('Sair da consulta')}</button></div>
      <div className="student-portal-summary"><article><span>{t('Cursos ativos')}</span><strong>{result.enrollments.filter((enrollment) => enrollment.status === 'ativo').length}</strong></article><article><span>{t('Materiais disponíveis')}</span><strong>{result.enrollments.reduce((total, enrollment) => total + enrollment.modules.reduce((count, module) => count + (module.materials?.length ?? 0), 0), 0)}</strong></article></div>
      {result.enrollments.length === 0 ? <div className="empty-state"><GraduationCap size={24} /><p>{t('Não há turmas vinculadas a este acesso.')}</p></div> : result.enrollments.map((enrollment, enrollmentIndex) => <StudentPortalEnrollmentCard key={`${enrollment.className}-${enrollmentIndex}`} enrollment={enrollment} />)}
      <p className="auth-footnote"><LockKeyhole size={14} /> {t('Por segurança, feche esta tela em um dispositivo compartilhado.')}</p>
      <button className="student-portal-back" type="button" onClick={() => { clearResult(); onBack() }}><ArrowLeft size={15} />{t('Voltar para a área da equipe')}</button>
      <LoginFooter />
    </section>}
  </main>
}
