import { useMemo, useState } from 'react'
import { BookOpen, Search, Users } from 'lucide-react'
import { useLocale } from '../../../contexts/LocaleContext'
import type { ClassGroup, Module, Scores, Student } from '../../../types'
import { courseAverage, moduleAverage } from '../../../utils/grades'
import { dateKey } from '../../../utils/schedule'

type EnrollmentSummary = { student: Student; group: ClassGroup; present: number; absent: number; recorded: number; presenceRate: number | null; absenceRate: number | null }

function normalizeSearch(value: string, locale: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase(locale)
}

function attendanceSummary(group: ClassGroup, student: Student): Pick<EnrollmentSummary, 'present' | 'absent' | 'recorded' | 'presenceRate' | 'absenceRate'> {
  let present = 0
  let absent = 0
  const today = dateKey(new Date())
  for (const session of group.attendanceSessions) {
    if (session.date > today) continue
    const status = session.attendance[student.id]
    if (status === 'presente') present += 1
    else if (status === 'falta') absent += 1
  }
  const recorded = present + absent
  return {
    present,
    absent,
    recorded,
    presenceRate: recorded ? Math.round((present / recorded) * 1000) / 10 : null,
    absenceRate: recorded ? Math.round((absent / recorded) * 1000) / 10 : null,
  }
}

function gradeText(value: number | null, locale: string) {
  return value === null ? '—' : value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}

function rateText(value: number | null, locale: string) {
  return value === null ? '—' : `${value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function moduleScoreDetails(module: Module, scores: Scores, locale: string, t: (value: string) => string) {
  if (module.model === 'prova-trabalhos') return [
    scores.prova !== undefined ? `${t('Prova')}: ${gradeText(scores.prova, locale)}` : '',
    ...scores.trabalhos.map((score, index) => score === undefined ? '' : `${t('Trabalho')} ${index + 1}: ${gradeText(score, locale)}`),
  ].filter(Boolean)
  if (module.model === 'projeto') return scores.projeto === undefined ? [] : [`${t('Projeto')}: ${gradeText(scores.projeto, locale)}`]
  if (module.model === 'nota-unica') return scores.notaUnica === undefined ? [] : [`${t('Nota')}: ${gradeText(scores.notaUnica, locale)}`]
  if (module.model === 'office') return [
    scores.word !== undefined ? `Word: ${gradeText(scores.word, locale)}` : '',
    scores.excel !== undefined ? `Excel: ${gradeText(scores.excel, locale)}` : '',
    scores.powerpoint !== undefined ? `PowerPoint: ${gradeText(scores.powerpoint, locale)}` : '',
  ].filter(Boolean)
  return [
    scores.teorica !== undefined ? `${t('Teórica')}: ${gradeText(scores.teorica, locale)}` : '',
    scores.pratica !== undefined ? `${t('Prática')}: ${gradeText(scores.pratica, locale)}` : '',
  ].filter(Boolean)
}

export default function StudentsDirectory({ classes, onOpenStudent }: { classes: ClassGroup[]; onOpenStudent: (classId: string, studentId: string) => void }) {
  const { t, locale } = useLocale()
  const [query, setQuery] = useState('')
  const enrollments = useMemo(() => classes.flatMap((group) => group.students.map((student) => ({ student, group, ...attendanceSummary(group, student) } satisfies EnrollmentSummary)))
    .sort((left, right) => left.student.name.localeCompare(right.student.name, locale, { sensitivity: 'base' })), [classes, locale])
  const filtered = useMemo(() => {
    const term = normalizeSearch(query.trim(), locale)
    if (!term) return enrollments
    return enrollments.filter(({ student, group }) => normalizeSearch(`${student.name} ${group.name} ${group.course}`, locale).includes(term))
  }, [enrollments, locale, query])

  return <section className="content students-directory-page">
    <div className="students-directory-heading"><div><div className="eyebrow">{t('VISÃO GERAL')}</div><h1>{t('Alunos')}</h1><p>{t('Pesquise alunos e consulte as notas e a frequência em cada turma.')}</p></div><div className="students-directory-total"><Users size={17} /><strong>{enrollments.length}</strong><span>{t('matrículas')}</span></div></div>
    <div className="students-directory-tools"><label className="search-box"><Search size={16} /><input aria-label={t('Pesquisar aluno')} placeholder={t('Buscar aluno...')} value={query} onChange={(event) => setQuery(event.target.value)} /></label><span>{filtered.length} {t(filtered.length === 1 ? 'resultado' : 'resultados')}</span></div>
    {filtered.length === 0 ? <div className="empty-state students-directory-empty"><Users size={24} /><p>{enrollments.length ? t('Nenhum aluno encontrado para esta pesquisa.') : t('Ainda não há alunos nas suas turmas.')}</p></div> : <div className="students-directory-grid">{filtered.map(({ student, group, present, absent, recorded, presenceRate, absenceRate }) => {
      const overallAverage = courseAverage(student, group.modules)
      return <article className="directory-student-card" key={`${group.id}:${student.id}`}>
        <header className="directory-student-heading"><button type="button" className="directory-student-open" aria-label={`${t('Abrir informações do aluno')} ${student.name} · ${group.name}`} onClick={() => onOpenStudent(group.id, student.id)}><span className="directory-student-avatar">{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><h2>{student.name}</h2><p>{group.name} · {group.course}</p></div></button><span className={`directory-enrollment-status ${student.enrollmentStatus === 'encerrado' ? 'ended' : ''}`}>{t(student.enrollmentStatus === 'encerrado' ? 'Encerrada' : 'Ativa')}</span></header>
        <div className="directory-student-metrics"><div><span>{t('Média geral')}</span><strong>{gradeText(overallAverage, locale)}</strong></div><div><span>{t('Presenças')}</span><strong>{present} <small>· {rateText(presenceRate, locale)}</small></strong></div><div><span>{t('Faltas')}</span><strong>{absent} <small>· {rateText(absenceRate, locale)}</small></strong></div><div><span>{t('Chamadas registradas')}</span><strong>{recorded}</strong></div></div>
        {recorded === 0 && <p className="directory-attendance-empty">{t('Ainda não há frequência lançada para esta matrícula.')}</p>}
        <details className="directory-grades"><summary><BookOpen size={15} />{t('Notas por módulo')}<span>{group.modules.length}</span></summary>{group.modules.length === 0 ? <p className="form-description">{t('Esta turma ainda não possui módulos.')}</p> : <div className="directory-module-list">{group.modules.map((module) => {
          const scores = student.scores[module.id] ?? { trabalhos: [] }
          const average = moduleAverage(module.model, scores)
          const details = moduleScoreDetails(module, scores, locale, t)
          return <div className="directory-module-grade" key={module.id}><div><strong>{module.name}</strong>{details.length > 0 && <small>{details.join(' · ')}</small>}</div><span>{gradeText(average, locale)}</span></div>
        })}</div>}</details>
      </article>
    })}</div>}
  </section>
}
