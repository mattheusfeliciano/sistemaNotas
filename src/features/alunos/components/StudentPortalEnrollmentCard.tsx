import { BookOpen, ExternalLink, GraduationCap, Library } from 'lucide-react'
import { useLocale } from '../../../contexts/LocaleContext'
import type { Scores } from '../../../types'
import { courseAverage, moduleAverage } from '../../../utils/grades'
import type { StudentPortalEnrollment } from '../services/studentPortalService'

function gradeText(value: number | null, locale: string) {
  return value === null ? '—' : value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 })
}

export default function StudentPortalEnrollmentCard({ enrollment }: { enrollment: StudentPortalEnrollment }) {
  const { t, locale } = useLocale()
  const modules = enrollment.modules
  const scores = Object.fromEntries(modules.map((module) => [module.id, module.scores])) as Record<string, Scores>
  const average = courseAverage({ scores }, modules)
  const materialCount = modules.reduce((total, module) => total + (module.materials?.length ?? 0), 0)

  return <section className="student-portal-enrollment">
    <header className="student-portal-course-header">
      <div className="student-portal-course-icon"><GraduationCap size={23} /></div>
      <div className="student-portal-course-title"><span>{t('TURMA')}</span><h2>{enrollment.className}</h2><p>{enrollment.course}</p></div>
      <span className={`student-portal-status ${enrollment.status === 'encerrado' ? 'ended' : ''}`}>{t(enrollment.status === 'encerrado' ? 'Encerrada' : 'Ativa')}</span>
      <div className="student-portal-average"><small>{t('Média geral')}</small><strong>{gradeText(average, locale)}</strong><span>/ 10</span></div>
    </header>

    <section className="student-portal-materials" aria-label={t('Materiais desta turma')}>
      <div className="student-portal-section-heading"><div><h3>{t('Materiais desta turma')}</h3><p>{t('Conteúdos disponibilizados pelo professor para este curso.')}</p></div><span className="student-portal-count"><Library size={15} />{materialCount}</span></div>
      {materialCount === 0 ? <div className="student-portal-no-materials"><BookOpen size={19} /><span>{t('O professor ainda não disponibilizou materiais para esta turma.')}</span></div> : <div className="student-portal-material-groups">
        {modules.filter((module) => module.materials?.length).map((module) => <section className="student-portal-material-group" key={module.id}>
          <h4>{module.name}</h4>
          <ul>{module.materials?.map((material) => <li key={material.id}><a className="student-portal-material-link" href={material.driveUrl} target="_blank" rel="noopener noreferrer"><span>{material.title}</span><ExternalLink size={15} /></a></li>)}</ul>
        </section>)}
      </div>}
    </section>

    <section className="student-portal-grades" aria-label={t('Notas por módulo')}>
      <div className="student-portal-section-heading"><div><h3>{t('Notas por módulo')}</h3><p>{t('Acompanhe suas avaliações neste curso.')}</p></div><span className="student-portal-count"><BookOpen size={15} />{modules.length}</span></div>
      {modules.length === 0 ? <p className="student-portal-no-modules">{t('Esta turma ainda não possui módulos.')}</p> : <div className="student-portal-module-list">
        {modules.map((module) => {
          const grade = moduleAverage(module.model, module.scores)
          const details = [
            module.scores.prova !== undefined ? `${t('Prova')}: ${gradeText(module.scores.prova, locale)}` : '',
            ...module.scores.trabalhos.map((score, index) => score === undefined ? '' : `${t('Trabalho')} ${index + 1}: ${gradeText(score, locale)}`),
            module.scores.projeto !== undefined ? `${t('Projeto')}: ${gradeText(module.scores.projeto, locale)}` : '',
            module.scores.teorica !== undefined ? `${t('Teórica')}: ${gradeText(module.scores.teorica, locale)}` : '',
            module.scores.pratica !== undefined ? `${t('Prática')}: ${gradeText(module.scores.pratica, locale)}` : '',
            module.scores.notaUnica !== undefined ? `${t('Nota')}: ${gradeText(module.scores.notaUnica, locale)}` : '',
            module.scores.word !== undefined ? `Word: ${gradeText(module.scores.word, locale)}` : '',
            module.scores.excel !== undefined ? `Excel: ${gradeText(module.scores.excel, locale)}` : '',
            module.scores.powerpoint !== undefined ? `PowerPoint: ${gradeText(module.scores.powerpoint, locale)}` : '',
          ].filter(Boolean)

          return <article className="student-portal-module" key={module.id}>
            <div className="student-portal-module-heading"><div><h4>{module.name}</h4><small>{t(module.status === 'concluido' ? 'Concluído' : 'Em andamento')}</small></div><strong>{gradeText(grade, locale)}</strong></div>
            {details.length > 0 && <p>{details.join(' · ')}</p>}
          </article>
        })}
      </div>}
    </section>
  </section>
}
