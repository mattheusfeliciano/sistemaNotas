import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, BookOpen, ExternalLink, GraduationCap, LockKeyhole, Search } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import { useLocale } from '../../../contexts/LocaleContext'
import type { Scores } from '../../../types'
import { courseAverage, moduleAverage } from '../../../utils/grades'
import { consultStudentPortal } from '../services/studentPortalService'
import type { StudentPortalData } from '../services/studentPortalService'

function gradeText(value: number | null, locale: string) {
  return value === null ? '—' : value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}

export default function StudentPortal({ onBack }: { onBack: () => void }) {
  const { t, locale } = useLocale()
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
      <div className="student-portal-result-heading"><div><p className="auth-eyebrow">{t('PORTAL DO ALUNO')}</p><h1>{t('Olá')}, {result.studentName}</h1></div><button className="button button-light" type="button" onClick={clearResult}>{t('Sair da consulta')}</button></div>
      {result.enrollments.length === 0 ? <div className="empty-state"><BookOpen size={24} /><p>{t('Não há turmas vinculadas a este acesso.')}</p></div> : result.enrollments.map((enrollment, enrollmentIndex) => {
        const modules = enrollment.modules
        const scores = Object.fromEntries(modules.map((module) => [module.id, module.scores])) as Record<string, Scores>
        const average = courseAverage({ scores }, modules)
        return <section className="student-portal-enrollment" key={`${enrollment.className}-${enrollmentIndex}`}>
          <header><div><h2>{enrollment.className}</h2><p>{enrollment.course}{enrollment.status === 'encerrado' ? ` · ${t('Matrícula encerrada')}` : ''}</p></div><div><small>{t('Média geral')}</small><strong>{gradeText(average, locale)}</strong></div></header>
          <div className="student-portal-module-list">{modules.length === 0 ? <p className="form-description">{t('Esta turma ainda não possui módulos.')}</p> : modules.map((module) => {
            const grade = moduleAverage(module.model, module.scores)
            const parts = [module.scores.prova !== undefined ? `${t('Prova')}: ${gradeText(module.scores.prova, locale)}` : '', ...module.scores.trabalhos.map((score, index) => score === undefined ? '' : `${t('Trabalho')} ${index + 1}: ${gradeText(score, locale)}`), module.scores.projeto !== undefined ? `${t('Projeto')}: ${gradeText(module.scores.projeto, locale)}` : '', module.scores.teorica !== undefined ? `${t('Teórica')}: ${gradeText(module.scores.teorica, locale)}` : '', module.scores.pratica !== undefined ? `${t('Prática')}: ${gradeText(module.scores.pratica, locale)}` : '', module.scores.notaUnica !== undefined ? `${t('Nota')}: ${gradeText(module.scores.notaUnica, locale)}` : ''].filter(Boolean)
            return <article className="student-portal-module" key={module.id}><div className="student-portal-module-heading"><div><h3>{module.name}</h3><small>{t(module.status === 'concluido' ? 'Concluído' : 'Em andamento')}</small></div><strong>{gradeText(grade, locale)}</strong></div>{parts.length > 0 && <p>{parts.join(' · ')}</p>}{module.scores.word !== undefined || module.scores.excel !== undefined || module.scores.powerpoint !== undefined ? <p>Word: {gradeText(module.scores.word ?? null, locale)} · Excel: {gradeText(module.scores.excel ?? null, locale)} · PowerPoint: {gradeText(module.scores.powerpoint ?? null, locale)}</p> : null}{Boolean(module.materials?.length) && <ul>{module.materials?.map((material) => <li key={material.id}><a href={material.driveUrl} target="_blank" rel="noopener noreferrer">{material.title} <ExternalLink size={14} /></a></li>)}</ul>}</article>
          })}</div>
        </section>
      })}
      <p className="auth-footnote"><LockKeyhole size={14} /> {t('Por segurança, feche esta tela em um dispositivo compartilhado.')}</p>
    </>}
    <button className="student-portal-back" type="button" onClick={() => { clearResult(); onBack() }}><ArrowLeft size={15} />{t('Voltar para a área da equipe')}</button>
  </section></main>
}
