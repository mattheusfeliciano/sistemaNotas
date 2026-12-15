import type { Module } from '../../../types'

const professionalInformaticsSubjects = [
  { name: 'Sistemas Operacionais', model: 'nota-unica' },
  { name: 'Word', model: 'prova-trabalhos', officeComponent: true },
  { name: 'Excel', model: 'prova-trabalhos', officeComponent: true },
  { name: 'PowerPoint', model: 'prova-trabalhos', officeComponent: true },
  { name: 'Edição de Vídeo', model: 'nota-unica' },
  { name: 'Digitação', model: 'nota-unica' },
  { name: 'Montagem e Manutenção', model: 'nota-unica' },
  { name: 'TCC', model: 'nota-unica' },
] as const

function normalizedName(value: string) {
  return value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
}

export function createDefaultModulesForCourse(courseName: string, createId: () => string): Module[] {
  if (normalizedName(courseName) !== 'informatica profissional') return []
  return professionalInformaticsSubjects.map((subject, index) => ({
    id: createId(),
    name: subject.name,
    order: index + 1,
    status: 'andamento',
    model: subject.model,
    officeComponent: 'officeComponent' in subject ? subject.officeComponent : false,
  }))
}
