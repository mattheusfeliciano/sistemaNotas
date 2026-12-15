import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, GraduationCap, LockKeyhole, Search } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import { useLocale } from '../../../contexts/LocaleContext'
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

  return <main className="auth-screen student-portal-screen"><section className="auth-card student-portal-card">
    <div className="auth-brand"><span><GraduationCap size={22} /></span><strong>ponto<span>.</span></strong></div>
    {!result ? <>
      <p className="auth-eyebrow">{t('PORTAL DO ALUNO')}</p>
      <h1>{t('Consulte suas notas')}</h1>
      <p className="auth-copy">{t('Use o código e o PIN entregues pela gestão da escola para consultar suas notas e materiais.')}</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <label className="field-label">{t('Código de acesso')}<input name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={32} placeholder="Ex.: ABCDE-FGHIJ-KLMNP-QRSTU" /></label>
        <label className="field-label">{t('PIN de 8 dígitos')}<input name="pin" type="password" inputMode="numeric" autoComplete="off" required pattern="[0-9]{8}" minLength={8} maxLength={8} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-dark auth-submit" type="submit" disabled={busy}>{busy ? <><LoadingSpinner size="small" />{t('Consultando…')}</> : <>{t('Consultar')} <Search size={16} /></>}</button>
      </form>
      <p className="auth-footnote"><LockKeyhole size={14} /> {t('Seus dados são privados. Após várias tentativas, o acesso fica temporariamente bloqueado.')}</p>
    </> : <>
      <div className="student-portal-result-heading"><div><p className="auth-eyebrow">{t('PORTAL DO ALUNO')}</p><h1>{t('Olá')}, {result.studentName}</h1><p className="student-portal-welcome-copy">{t('Confira suas turmas, notas e materiais em um só lugar.')}</p></div><button className="button button-light" type="button" onClick={clearResult}>{t('Sair da consulta')}</button></div>
      <div className="student-portal-summary"><article><span>{t('Cursos ativos')}</span><strong>{result.enrollments.filter((enrollment) => enrollment.status === 'ativo').length}</strong></article><article><span>{t('Materiais disponíveis')}</span><strong>{result.enrollments.reduce((total, enrollment) => total + enrollment.modules.reduce((count, module) => count + (module.materials?.length ?? 0), 0), 0)}</strong></article></div>
      {result.enrollments.length === 0 ? <div className="empty-state"><GraduationCap size={24} /><p>{t('Não há turmas vinculadas a este acesso.')}</p></div> : result.enrollments.map((enrollment, enrollmentIndex) => <StudentPortalEnrollmentCard key={`${enrollment.className}-${enrollmentIndex}`} enrollment={enrollment} />)}
      <p className="auth-footnote"><LockKeyhole size={14} /> {t('Por segurança, feche esta tela em um dispositivo compartilhado.')}</p>
    </>}
    <button className="student-portal-back" type="button" onClick={() => { clearResult(); onBack() }}><ArrowLeft size={15} />{t('Voltar para a área da equipe')}</button>
  </section></main>
}
