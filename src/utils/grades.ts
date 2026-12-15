import type { Model, Scores } from '../types'

export function moduleAverage(model: Model, scores?: Scores): number | null {
  if (!scores) return null
  let values: number[] = []
  if (model === 'nota-unica') {
    if (scores.notaUnica === undefined) return null
    values = [scores.notaUnica]
  } else if (model === 'office') {
    if (scores.word === undefined || scores.excel === undefined || scores.powerpoint === undefined) return null
    values = [scores.word, scores.excel, scores.powerpoint]
  } else if (model === 'prova-trabalhos') {
    if (scores.prova === undefined) return null
    values = [scores.prova, ...scores.trabalhos.filter((v): v is number => v !== undefined)]
    return Math.min(10, Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100)
  } else if (model === 'projeto') {
    if (scores.projeto === undefined) return null
    values = [scores.projeto]
  } else {
    if (scores.teorica === undefined || scores.pratica === undefined) return null
    values = [scores.teorica, scores.pratica]
  }
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100
}

export function courseAverage(student: { scores: Record<string, Scores> }, modules: { id: string; model: Model; status: string }[]): number | null {
  const officeComponents = modules.filter((module) => 'officeComponent' in module && module.officeComponent)
  const regularGrades = modules.filter((module) => !('officeComponent' in module && module.officeComponent) && module.status === 'concluido').map((module) => moduleAverage(module.model, student.scores[module.id])).filter((grade): grade is number => grade !== null)
  const officeGrade = officeAverage(student, officeComponents)
  const grades = officeGrade === null ? regularGrades : [...regularGrades, officeGrade]
  return grades.length ? Math.round((grades.reduce((sum, grade) => sum + grade, 0) / grades.length) * 100) / 100 : null
}

export function officeAverage(student: { scores: Record<string, Scores> }, modules: { id: string; model: Model; status: string }[]): number | null {
  if (modules.length !== 3 || modules.some((module) => module.status !== 'concluido')) return null
  const grades = modules.map((module) => moduleAverage(module.model, student.scores[module.id]))
  if (grades.some((grade) => grade === null)) return null
  const total = (grades as number[]).reduce((sum, grade) => sum + grade, 0)
  return Math.round((total / grades.length) * 100) / 100
}

export function performance(grade: number | null, passingGrade: number): 'Aprovado' | 'Recuperação' | 'Reprovado' | 'Pendente' {
  if (grade === null) return 'Pendente'
  if (grade >= passingGrade) return 'Aprovado'
  if (grade >= 5) return 'Recuperação'
  return 'Reprovado'
}

export function validScore(value: string): number | undefined {
  if (value.trim() === '') return undefined
  const normalized = value.replace(',', '.')
  if (!/^\d{1,2}(\.\d{0,2})?$/.test(normalized)) return undefined
  const score = Number(normalized)
  return Number.isFinite(score) && score >= 0 && score <= 10 ? score : undefined
}
