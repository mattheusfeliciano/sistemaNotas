import type { AppData, ClassGroup, Scores, Weekday } from '../types'
import { supabase } from '../lib/supabase'

const weekdayByNumber: Record<number, Weekday> = { 1: 'segunda', 2: 'terca', 3: 'quarta', 4: 'quinta', 5: 'sexta', 6: 'sabado', 7: 'domingo' }
const numberByWeekday: Record<Weekday, number> = { segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6, domingo: 7 }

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
    notaUnica: typeof row.single_grade === 'number' ? row.single_grade : undefined,
    word: typeof row.word_grade === 'number' ? row.word_grade : undefined,
    excel: typeof row.excel_grade === 'number' ? row.excel_grade : undefined,
    powerpoint: typeof row.powerpoint_grade === 'number' ? row.powerpoint_grade : undefined,
  }
}

export async function loadWorkspace(): Promise<AppData> {
  const db = client()
  const [profileResult, classesResult, studentsResult, modulesResult, gradesResult, coursesResult, teachersResult, sessionsResult, attendanceResult, materialsResult] = await Promise.all([
    db.from('profiles').select('passing_grade').single(),
    db.from('classes').select('id, name, course, course_id, teacher_id, weekly_lessons, weekday_1, weekday_2, start_time, end_time, start_date, created_at').order('created_at'),
    db.from('students').select('id, class_id, student_profile_id, name, call_number, enrollment_status, ended_at').order('name'),
    db.from('modules').select('id, class_id, name, sort_order, status, model, office_component').order('sort_order'),
    db.from('module_grades').select('student_id, module_id, exam, work_1, work_2, work_3, project, theory, practice, single_grade, word_grade, excel_grade, powerpoint_grade'),
    db.from('courses').select('id, name').order('name'),
    db.from('teachers').select('id, name').order('name'),
    db.from('attendance_sessions').select('id, class_id, session_date, lesson_number, recurring_weekday, occurrence_no, holiday_adjusted').order('session_date'),
    db.from('attendance_records').select('session_id, student_id, status'),
    db.from('module_materials').select('id, module_id, title, drive_url').order('created_at'),
  ])
  if (profileResult.error) throw profileResult.error
  if (classesResult.error) throw classesResult.error
  if (studentsResult.error) throw studentsResult.error
  if (modulesResult.error) throw modulesResult.error
  if (gradesResult.error) throw gradesResult.error
  if (coursesResult.error) throw coursesResult.error
  if (teachersResult.error) throw teachersResult.error
  if (sessionsResult.error) throw sessionsResult.error
  if (attendanceResult.error) throw attendanceResult.error
  if (materialsResult.error) throw materialsResult.error

  const scoresByPair = new Map<string, Scores>()
  for (const row of gradesResult.data) scoresByPair.set(`${row.student_id}:${row.module_id}`, asScores(row))
  const materialsByModule = new Map<string, { id: string; title: string; driveUrl: string }[]>()
  for (const material of materialsResult.data) materialsByModule.set(material.module_id, [...(materialsByModule.get(material.module_id) ?? []), { id: material.id, title: material.title, driveUrl: material.drive_url }])
  const groups: ClassGroup[] = classesResult.data.map((group) => ({
    id: group.id,
    name: group.name,
    course: group.course,
    courseId: group.course_id ?? undefined,
    teacherId: group.teacher_id ?? undefined,
    weeklyLessons: group.weekly_lessons === 2 ? 2 : 1,
    weekdays: [group.weekday_1, group.weekday_2].filter((day): day is number => day !== null).map((day) => weekdayByNumber[day]).filter((day): day is Weekday => Boolean(day)),
    startDate: group.start_date ?? undefined,
    startTime: group.start_time?.slice(0, 5) ?? undefined,
    endTime: group.end_time?.slice(0, 5) ?? undefined,
    attendanceSessions: sessionsResult.data.filter((session) => session.class_id === group.id).map((session) => ({
      id: session.id,
      date: session.session_date,
      weekday: session.recurring_weekday === null ? undefined : weekdayByNumber[session.recurring_weekday],
      occurrence: session.occurrence_no ?? undefined,
      holidayAdjusted: session.holiday_adjusted,
      lessonNumber: session.lesson_number ?? undefined,
      attendance: Object.fromEntries(attendanceResult.data.filter((record) => record.session_id === session.id).map((record) => [record.student_id, record.status as 'presente' | 'falta'])),
    })),
    modules: modulesResult.data.filter((module) => module.class_id === group.id).map((module) => ({ id: module.id, name: module.name, order: module.sort_order, status: module.status, model: module.model, officeComponent: module.office_component, materials: materialsByModule.get(module.id) ?? [] })),
    students: studentsResult.data.filter((student) => student.class_id === group.id).map((student) => ({
      id: student.id,
      profileId: student.student_profile_id,
      name: student.name,
      callNumber: student.call_number ?? undefined,
      enrollmentStatus: student.enrollment_status as 'ativo' | 'encerrado',
      endedAt: student.ended_at ?? undefined,
      scores: Object.fromEntries(modulesResult.data.filter((module) => module.class_id === group.id).map((module) => [module.id, scoresByPair.get(`${student.id}:${module.id}`) ?? { trabalhos: [] }])),
    })),
  }))
  return { classes: groups, courses: coursesResult.data, teachers: teachersResult.data, passingGrade: Number(profileResult.data.passing_grade), demo: false, schemaVersion: 6 }
}

export async function loadCurrentTeacher(): Promise<{ id: string; name: string } | null> {
  const { data, error } = await client().from('teachers').select('id, name').limit(1).maybeSingle()
  if (error) throw error
  return data
}

export async function rescheduleTeacherLessons(sessionIds: string[], newDate: string): Promise<AppData> {
  const db = client()
  const { error } = await db.rpc('reschedule_teacher_lessons_cascade', { p_session_ids: sessionIds, p_new_date: newDate })
  if (error) throw error
  return loadWorkspace()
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
    single_grade: scores.notaUnica ?? null,
    word_grade: scores.word ?? null,
    excel_grade: scores.excel ?? null,
    powerpoint_grade: scores.powerpoint ?? null,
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

  for (const table of ['courses', 'teachers'] as const) {
    const before = new Map(previous[table].map((item) => [item.id, item]))
    for (const item of next[table]) {
      const old = before.get(item.id)
      if (!old || old.name !== item.name) {
        const result = old
          ? await db.from(table).update({ name: item.name }).eq('id', item.id)
          : await db.from(table).insert({ id: item.id, owner_id: ownerId, name: item.name })
        if (result.error) throw result.error
      }
    }
  }

  for (const [id, group] of afterClasses) {
    const old = beforeClasses.get(id)
    if (!old || old.name !== group.name || old.course !== group.course || old.courseId !== group.courseId || old.teacherId !== group.teacherId || old.weeklyLessons !== group.weeklyLessons || JSON.stringify(old.weekdays) !== JSON.stringify(group.weekdays) || old.startDate !== group.startDate || old.startTime !== group.startTime || old.endTime !== group.endTime) {
      const values = { name: group.name, course: group.course, course_id: group.courseId ?? null, teacher_id: group.teacherId ?? null, weekly_lessons: group.weeklyLessons, weekday_1: numberByWeekday[group.weekdays[0]] ?? null, weekday_2: numberByWeekday[group.weekdays[1]] ?? null, start_date: group.startDate ?? null, start_time: group.startTime ?? null, end_time: group.endTime ?? null }
      const result = old
        ? await db.from('classes').update(values).eq('id', id)
        : await db.from('classes').insert({ id, owner_id: ownerId, ...values })
      if (result.error) throw result.error
    }
  }
  const beforeStudentProfiles = new Map([...beforeStudents.values()].map((student) => [student.profileId ?? student.id, student.name]))
  const afterStudentProfiles = new Map([...afterStudents.values()].map((student) => [student.profileId ?? student.id, student.name]))
  for (const [id, name] of afterStudentProfiles) {
    const oldName = beforeStudentProfiles.get(id)
    if (oldName === undefined) {
      const { error } = await db.from('student_profiles').insert({ id, name, created_by: ownerId })
      if (error) throw error
    } else if (oldName !== name) {
      const { error } = await db.from('student_profiles').update({ name }).eq('id', id)
      if (error) throw error
    }
  }
  for (const [id, student] of afterStudents) {
    const old = beforeStudents.get(id)
    const profileId = student.profileId ?? student.id
    if (!old || old.name !== student.name || old.callNumber !== student.callNumber || old.classId !== student.classId || (old.profileId ?? old.id) !== profileId || old.enrollmentStatus !== student.enrollmentStatus || old.endedAt !== student.endedAt) {
      const enrollmentStatus = student.enrollmentStatus ?? 'ativo'
      const { error } = await db.from('students').upsert({ id, class_id: student.classId, student_profile_id: profileId, name: student.name, call_number: student.callNumber || null, enrollment_status: enrollmentStatus, ended_at: enrollmentStatus === 'encerrado' ? student.endedAt ?? new Date().toISOString().slice(0, 10) : null })
      if (error) throw error
    }
  }
  for (const [id, module] of afterModules) {
    const old = beforeModules.get(id)
    if (!old || old.name !== module.name || old.order !== module.order || old.status !== module.status || old.model !== module.model || old.officeComponent !== module.officeComponent || old.classId !== module.classId) {
      const { error } = await db.from('modules').upsert({ id, class_id: module.classId, name: module.name, sort_order: module.order, status: module.status, model: module.model, office_component: module.officeComponent ?? false })
      if (error) throw error
    }
  }
  for (const [moduleId, module] of afterModules) {
    const oldMaterials = new Map((beforeModules.get(moduleId)?.materials ?? []).map((material) => [material.id, material]))
    const newMaterials = new Map((module.materials ?? []).map((material) => [material.id, material]))
    for (const [id, material] of newMaterials) {
      const old = oldMaterials.get(id)
      if (!old) {
        const { error } = await db.from('module_materials').insert({ id, module_id: moduleId, title: material.title, drive_url: material.driveUrl, created_by: ownerId })
        if (error) throw error
      } else if (old.title !== material.title || old.driveUrl !== material.driveUrl) {
        const { error } = await db.from('module_materials').update({ title: material.title, drive_url: material.driveUrl }).eq('id', id)
        if (error) throw error
      }
    }
    for (const id of oldMaterials.keys()) if (!newMaterials.has(id)) {
      const { error } = await db.from('module_materials').delete().eq('id', id).eq('module_id', moduleId)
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
    const { data, error } = await db.from('classes').delete().eq('id', id).select('id')
    if (error) throw error
    if (!data.length) throw new Error('Acesso negado ou turma não encontrada.')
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

  for (const table of ['courses', 'teachers'] as const) {
    const before = new Map(previous[table].map((item) => [item.id, item]))
    const after = new Map(next[table].map((item) => [item.id, item]))
    for (const id of before.keys()) if (!after.has(id)) {
      const { data, error } = await db.from(table).delete().eq('id', id).select('id')
      if (error) throw error
      if (!data.length) throw new Error('Acesso negado ou item não encontrado.')
    }
  }

  for (const group of next.classes) {
    const oldGroup = beforeClasses.get(group.id)
    const oldSessions = new Map((oldGroup?.attendanceSessions ?? []).map((session) => [session.id, session]))
    const newSessions = new Map(group.attendanceSessions.map((session) => [session.id, session]))
    const sessionsToDelete = [...oldSessions].filter(([id, oldSession]) => newSessions.get(id)?.date !== oldSession.date).map(([id]) => id)
    if (sessionsToDelete.length) {
      const { error } = await db.from('attendance_sessions').delete().in('id', sessionsToDelete).eq('class_id', group.id)
      if (error) throw error
    }
    const sessionsToUpsert = [...newSessions].filter(([id, session]) => {
      const old = oldSessions.get(id)
      return !old || old.date !== session.date || old.lessonNumber !== session.lessonNumber || old.weekday !== session.weekday || old.occurrence !== session.occurrence || old.holidayAdjusted !== session.holidayAdjusted
    }).map(([id, session]) => ({ id, class_id: group.id, session_date: session.date, lesson_number: session.lessonNumber ?? null, recurring_weekday: session.weekday ? numberByWeekday[session.weekday] : null, occurrence_no: session.occurrence ?? null, holiday_adjusted: session.holidayAdjusted ?? false }))
    if (sessionsToUpsert.length) {
      const { error } = await db.from('attendance_sessions').upsert(sessionsToUpsert)
      if (error) throw error
    }
    const recordsToUpsert: { class_id: string; session_id: string; student_id: string; status: string }[] = []
    for (const [id, session] of newSessions) {
      const old = oldSessions.get(id)
      for (const [studentId, status] of Object.entries(session.attendance)) {
        if (old?.date === session.date && old.attendance[studentId] === status) continue
        recordsToUpsert.push({ class_id: group.id, session_id: id, student_id: studentId, status })
      }
      for (const studentId of Object.keys(old?.attendance ?? {})) if (!(studentId in session.attendance)) {
        const { error } = await db.from('attendance_records').delete().eq('session_id', id).eq('student_id', studentId)
        if (error) throw error
      }
    }
    if (recordsToUpsert.length) {
      const { error } = await db.from('attendance_records').upsert(recordsToUpsert)
      if (error) throw error
    }
  }

  if (previous.passingGrade !== next.passingGrade) {
    const { error } = await db.from('profiles').update({ passing_grade: next.passingGrade }).eq('id', ownerId)
    if (error) throw error
  }
}
