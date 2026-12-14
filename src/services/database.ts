import type { AppData, ClassGroup, Scores } from '../types'
import { supabase } from '../lib/supabase'

function client() {
  if (!supabase) throw new Error('Supabase não foi configurado.')
  return supabase
}

function asScores(row?: Record<string, unknown>): Scores {
  if (!row) return { trabalhos: [] }
  return {
    prova: typeof row.exam === 'number' ? row.exam : undefined,
    trabalhos: [row.work_1, row.work_2, row.work_3].map((score) => typeof score === 'number' ? score : undefined),
    projeto: typeof row.project === 'number' ? row.project : undefined,
    teorica: typeof row.theory === 'number' ? row.theory : undefined,
    pratica: typeof row.practice === 'number' ? row.practice : undefined,
  }
}

export async function loadWorkspace(): Promise<AppData> {
  const db = client()
  const [profileResult, classesResult, studentsResult, modulesResult, gradesResult] = await Promise.all([
    db.from('profiles').select('passing_grade').single(),
    db.from('classes').select('id, name, course, created_at').order('created_at'),
    db.from('students').select('id, class_id, name, call_number').order('name'),
    db.from('modules').select('id, class_id, name, sort_order, status, model').order('sort_order'),
    db.from('module_grades').select('student_id, module_id, exam, work_1, work_2, work_3, project, theory, practice'),
  ])
  if (profileResult.error) throw profileResult.error
  if (classesResult.error) throw classesResult.error
  if (studentsResult.error) throw studentsResult.error
  if (modulesResult.error) throw modulesResult.error
  if (gradesResult.error) throw gradesResult.error

  const scoresByPair = new Map<string, Scores>()
  for (const row of gradesResult.data) scoresByPair.set(`${row.student_id}:${row.module_id}`, asScores(row))
  const groups: ClassGroup[] = classesResult.data.map((group) => ({
    id: group.id,
    name: group.name,
    course: group.course,
    modules: modulesResult.data.filter((module) => module.class_id === group.id).map((module) => ({ id: module.id, name: module.name, order: module.sort_order, status: module.status, model: module.model })),
    students: studentsResult.data.filter((student) => student.class_id === group.id).map((student) => ({
      id: student.id,
      name: student.name,
      callNumber: student.call_number ?? undefined,
      scores: Object.fromEntries(modulesResult.data.filter((module) => module.class_id === group.id).map((module) => [module.id, scoresByPair.get(`${student.id}:${module.id}`) ?? { trabalhos: [] }])),
    })),
  }))
  return { classes: groups, passingGrade: Number(profileResult.data.passing_grade), demo: false, schemaVersion: 2 }
}

function scoreRow(classId: string, studentId: string, moduleId: string, scores: Scores) {
  return {
    class_id: classId,
    student_id: studentId,
    module_id: moduleId,
    exam: scores.prova ?? null,
    work_1: scores.trabalhos[0] ?? null,
    work_2: scores.trabalhos[1] ?? null,
    work_3: scores.trabalhos[2] ?? null,
    project: scores.projeto ?? null,
    theory: scores.teorica ?? null,
    practice: scores.pratica ?? null,
    updated_at: new Date().toISOString(),
  }
}

export async function persistWorkspaceDiff(previous: AppData, next: AppData, ownerId: string): Promise<void> {
  const db = client()
  const beforeClasses = new Map(previous.classes.map((group) => [group.id, group]))
  const afterClasses = new Map(next.classes.map((group) => [group.id, group]))
  const beforeStudents = new Map(previous.classes.flatMap((group) => group.students.map((student) => [student.id, { ...student, classId: group.id }] as const)))
  const afterStudents = new Map(next.classes.flatMap((group) => group.students.map((student) => [student.id, { ...student, classId: group.id }] as const)))
  const beforeModules = new Map(previous.classes.flatMap((group) => group.modules.map((module) => [module.id, { ...module, classId: group.id }] as const)))
  const afterModules = new Map(next.classes.flatMap((group) => group.modules.map((module) => [module.id, { ...module, classId: group.id }] as const)))

  for (const [id, group] of afterClasses) {
    const old = beforeClasses.get(id)
    if (!old || old.name !== group.name || old.course !== group.course) {
      const { error } = await db.from('classes').upsert({ id, owner_id: ownerId, name: group.name, course: group.course })
      if (error) throw error
    }
  }
  for (const [id, student] of afterStudents) {
    const old = beforeStudents.get(id)
    if (!old || old.name !== student.name || old.callNumber !== student.callNumber || old.classId !== student.classId) {
      const { error } = await db.from('students').upsert({ id, class_id: student.classId, name: student.name, call_number: student.callNumber || null })
      if (error) throw error
    }
  }
  for (const [id, module] of afterModules) {
    const old = beforeModules.get(id)
    if (!old || old.name !== module.name || old.order !== module.order || old.status !== module.status || old.model !== module.model || old.classId !== module.classId) {
      const { error } = await db.from('modules').upsert({ id, class_id: module.classId, name: module.name, sort_order: module.order, status: module.status, model: module.model })
      if (error) throw error
    }
  }
  for (const [id, old] of beforeModules) if (!afterModules.has(id)) {
    const { error } = await db.from('modules').delete().eq('id', id).eq('class_id', old.classId)
    if (error) throw error
  }
  for (const [id, old] of beforeStudents) if (!afterStudents.has(id)) {
    const { error } = await db.from('students').delete().eq('id', id).eq('class_id', old.classId)
    if (error) throw error
  }
  for (const id of beforeClasses.keys()) if (!afterClasses.has(id)) {
    const { error } = await db.from('classes').delete().eq('id', id).eq('owner_id', ownerId)
    if (error) throw error
  }

  for (const group of next.classes) {
    const oldGroup = beforeClasses.get(group.id)
    for (const student of group.students) {
      for (const module of group.modules) {
        const nextScores = student.scores[module.id] ?? { trabalhos: [] }
        const oldScores = oldGroup?.students.find((item) => item.id === student.id)?.scores[module.id] ?? { trabalhos: [] }
        if (JSON.stringify(nextScores) === JSON.stringify(oldScores) && oldGroup) continue
        const { error } = await db.from('module_grades').upsert(scoreRow(group.id, student.id, module.id, nextScores))
        if (error) throw error
      }
    }
  }

  if (previous.passingGrade !== next.passingGrade) {
    const { error } = await db.from('profiles').update({ passing_grade: next.passingGrade }).eq('id', ownerId)
    if (error) throw error
  }
}
