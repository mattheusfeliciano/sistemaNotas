import { useMemo, useRef, useState, useEffect } from 'react'
import { ArrowLeft, BookOpen, Check, ChevronDown, ClipboardCheck, Download, FileText, GraduationCap, LayoutDashboard, LogOut, Pencil, Plus, Search, Settings2, Trash2, Upload, Users, X } from 'lucide-react'
import type { AppData, AttendanceStatus, ClassGroup, Model, Module, ModuleMaterial, Scores, Student, Weekday } from './types'
import { loadCurrentTeacher, loadWorkspace, persistWorkspaceDiff, rescheduleTeacherLessons } from './services/database'
import { rescheduleLesson } from './utils/schedule'
import ClassScheduleFields, { weekdayLabels, weekdays } from './features/turmas/components/ClassScheduleFields'
import { createDefaultModulesForCourse } from './features/turmas/utils/courseCurricula'
import ConfirmDialog from './components/overlays/ConfirmDialog'
import LoadingSpinner from './components/feedback/LoadingSpinner'
import { useAuth } from './features/auth/AuthContext'
import { getCurrentLocale, useLocale } from './contexts/LocaleContext'
import SettingsPanel from './features/settings/components/SettingsPanel'
import StudentEnrollmentForm from './features/alunos/components/StudentEnrollmentForm'
import StudentDocuments from './features/alunos/components/StudentDocuments'
import StudentsDirectory from './features/alunos/components/StudentsDirectory'
import StudentPortalCredentialManager from './features/alunos/components/StudentPortalCredentialManager'
import ClassMaterialsBoard from './features/turmas/components/ClassMaterialsBoard'
import { courseAverage, moduleAverage, performance, validScore } from './utils/grades'
import { dateKey, generateCourseLessons, isValidDateKey, recalculateFutureLessons } from './utils/schedule'

const modelLabels: Record<Model, string> = { 'prova-trabalhos': 'Prova + trabalhos', projeto: 'Projeto final', 'teorica-pratica': 'Teórica + prática', 'nota-unica': 'Nota da matéria', office: 'Office · Word, Excel e PowerPoint' }
const uid = () => crypto.randomUUID()
const emptyScores = (): Scores => ({ trabalhos: [] })
const averageText = (n: number | null) => n === null ? '—' : n.toLocaleString(getCurrentLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 2 })
function formatTime(value: string, locale: string) { return new Date(`1970-01-01T${value}:00`).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) }
function activeStudentCount(group: ClassGroup) { return group.students.filter((student) => (student.enrollmentStatus ?? 'ativo') === 'ativo').length }
function displayDateInput(value: string, locale: string) {
  const [year, month, day] = value.split('-')
  return locale === 'pt-BR' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`
}
function formatPartialDateInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return digits
}
function parseDateInput(value: string, locale: string) {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!match) return undefined
  const first = Number(match[1]); const second = Number(match[2]); const year = Number(match[3])
  const day = locale === 'pt-BR' ? first : second
  const month = locale === 'pt-BR' ? second : first
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
function rescheduleFailureMessage(reason: unknown) {
  const code = typeof reason === 'object' && reason !== null && 'code' in reason && typeof reason.code === 'string' ? reason.code : ''
  if (code === 'PGRST202' || code === '42883') return 'RPC de reagendamento não encontrada. Confirme as migrations 014, 015 e 016 no projeto Supabase conectado ao app.'
  if (code === '23505') return 'O calendário encontrou conflito com uma aula anterior. Atualize os dados e escolha outra data.'
  if (code === '55000') return 'A aula selecionada ou uma das aulas seguintes já tem frequência registrada e não pode ser deslocada.'
  if (code === '42501') return 'O banco recusou o reagendamento. Confirme seu acesso às turmas e se as aulas ainda podem ser reagendadas.'
  return code && /^[A-Z0-9]+$/.test(code)
    ? 'Falha ao reagendar. Atualize os dados e informe o código ao suporte.'
    : 'Não foi possível reagendar as aulas. Atualize os dados e confira se alguma aula já foi alterada ou recebeu frequência.'
}
function rescheduleErrorCode(reason: unknown) {
  const code = typeof reason === 'object' && reason !== null && 'code' in reason && typeof reason.code === 'string' ? reason.code : ''
  return /^[A-Z0-9]+$/.test(code) ? code : ''
}
type Confirmation = { title: string; description: string; confirmLabel: string; onConfirm: () => Promise<void> }

export default function App() {
  const { user, signOut, staffRole } = useAuth()
  const { t, locale } = useLocale()
  const [data, setData] = useState<AppData>({ classes: [], courses: [], teachers: [], passingGrade: 7, demo: false, schemaVersion: 6 })
  const dataRef = useRef(data)
  const writeQueue = useRef(Promise.resolve())
  const [loadingData, setLoadingData] = useState(true)
  const [workspaceError, setWorkspaceError] = useState('')
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [workspaceSection, setWorkspaceSection] = useState<'turmas' | 'alunos'>('turmas')
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'notas' | 'alunos' | 'frequencia' | 'materiais'>('notas')
  const [modal, setModal] = useState<'class' | 'student' | 'student-edit' | 'module' | 'settings' | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [sort, setSort] = useState<'name' | 'call'>('name')
  const selected = data.classes.find((group) => group.id === selectedId) ?? null
  const uniqueStudentCount = new Set(data.classes.flatMap((group) => group.students.map((student) => student.profileId ?? student.id))).size
  const reusableStudentProfiles = useMemo(() => {
    const activeProfileIds = new Set((selected?.students ?? []).filter((student) => (student.enrollmentStatus ?? 'ativo') === 'ativo').map((student) => student.profileId ?? student.id))
    const profiles = new Map<string, { id: string; name: string }>()
    for (const student of data.classes.flatMap((group) => group.students)) {
      const id = student.profileId ?? student.id
      if (!activeProfileIds.has(id)) profiles.set(id, { id, name: student.name })
    }
    return [...profiles.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }, [data.classes, selected])
  const notify = (message: string) => { setNotice(t(message)); window.setTimeout(() => setNotice(''), 2600) }
  useEffect(() => {
    let active = true
    setLoadingData(true)
    loadWorkspace().then((workspace) => { if (active) { dataRef.current = workspace; setData(workspace); setWorkspaceError(''); setError('') } }).catch((reason: unknown) => { if (active) setWorkspaceError(workspaceFailureMessage(reason)) }).finally(() => { if (active) setLoadingData(false) })
    return () => { active = false }
  }, [user.id])

  const update = async (next: AppData): Promise<boolean> => {
    const previous = dataRef.current
    const persisted = { ...next, demo: false }
    dataRef.current = persisted
    setData(persisted)
    setSaving(true)
    const operation = writeQueue.current.catch(() => undefined).then(() => persistWorkspaceDiff(previous, persisted, user.id))
    writeQueue.current = operation.then(() => undefined, () => undefined)
    try {
      await operation
      return true
    } catch {
      if (dataRef.current === persisted) { dataRef.current = previous; setData(previous) }
      setError('Não foi possível salvar no Supabase. Confira sua conexão e tente novamente.')
      return false
    } finally { setSaving(false) }
  }
  const mutateClass = (id: string, fn: (group: ClassGroup) => ClassGroup) => update({ ...dataRef.current, classes: dataRef.current.classes.map((group) => group.id === id ? fn(group) : group) })

  const filteredStudents = useMemo(() => selected?.students.filter((student) => student.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'))).sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'pt-BR') : (a.callNumber ?? '').localeCompare(b.callNumber ?? '', 'pt-BR', { numeric: true })) ?? [], [selected, query, sort])
  const classAverage = (group: ClassGroup) => {
    const grades = group.students.map((student) => courseAverage(student, group.modules)).filter((grade): grade is number => grade !== null)
    return grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null
  }

  async function saveClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const name = String(form.get('name') ?? '').trim(); const courseId = String(form.get('courseId') ?? ''); const teacherId = staffRole === 'gestao' ? String(form.get('teacherId') ?? '') : data.teachers[0]?.id ?? ''; const weeklyLessons = Number(form.get('weeklyLessons')); const courseEntry = data.courses.find((item) => item.id === courseId); const day1 = String(form.get('weekday1') ?? '') as Weekday; const day2 = String(form.get('weekday2') ?? '') as Weekday; const startDate = String(form.get('startDate') ?? ''); const startTime = String(form.get('startTime') ?? ''); const endTime = String(form.get('endTime') ?? '')
    const selectedWeekdays = weeklyLessons === 2 ? [day1, day2] : [day1]
    if (staffRole === 'professor' && !teacherId) { setError('Peça à gestão para vincular sua conta a um cadastro de professor antes de criar turmas.'); return }
    if (!name || name.length > 120 || !courseEntry || !data.teachers.some((item) => item.id === teacherId) || ![1, 2].includes(weeklyLessons) || selectedWeekdays.some((day) => !weekdays.includes(day)) || new Set(selectedWeekdays).size !== selectedWeekdays.length || !isValidDateKey(startDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime) { setError('Confira o nome, curso, professor, início, dias e horários da turma.'); return }
    const schedule = { weeklyLessons: weeklyLessons as 1 | 2, weekdays: selectedWeekdays, startDate, startTime, endTime }
    const currentClass = data.classes.find((group) => group.id === editingId)
    const generatedLessons = generateCourseLessons(startDate, selectedWeekdays, 48, uid)
    const defaultModules = createDefaultModulesForCourse(courseEntry.name, uid)
    const scheduleChanged = Boolean(currentClass && (currentClass.startDate !== startDate || currentClass.weeklyLessons !== weeklyLessons || JSON.stringify(currentClass.weekdays) !== JSON.stringify(selectedWeekdays)))
    const today = dateKey(new Date())
    const attendanceSessions = currentClass ? scheduleChanged ? (!currentClass.startDate && currentClass.attendanceSessions.length === 0 ? generatedLessons : recalculateFutureLessons(currentClass.attendanceSessions, currentClass.weekdays, startDate, selectedWeekdays, 48, today, uid)) : currentClass.attendanceSessions : generatedLessons
    const saved = editingId ? await update({ ...data, classes: data.classes.map((group) => group.id === editingId ? { ...group, name, course: courseEntry.name, courseId, teacherId, ...schedule, modules: group.modules.length ? group.modules : defaultModules, attendanceSessions } : group) }) : await update({ ...data, demo: false, classes: [...data.classes, { id: uid(), name, course: courseEntry.name, courseId, teacherId, ...schedule, students: [], modules: defaultModules, attendanceSessions }] })
    if (!saved) return
    setModal(null); setEditingId(null); setError(''); notify(editingId ? 'Turma atualizada.' : 'Turma criada.')
  }
  async function openClassEditor(id?: string) {
    setEditingId(id ?? null)
    setError('')
    if (staffRole === 'professor') {
      try {
        const linkedTeacher = await loadCurrentTeacher()
        const refreshed = { ...dataRef.current, teachers: linkedTeacher ? [linkedTeacher] : [] }
        dataRef.current = refreshed
        setData(refreshed)
      } catch {
        setError('Não foi possível verificar seu vínculo de professor. Tente novamente ou atualize a página.')
      }
    }
    setModal('class')
  }
  async function saveStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    const form = new FormData(event.currentTarget); const selectedProfileId = String(form.get('studentProfileId') ?? '') || undefined; const existingProfile = selectedProfileId ? reusableStudentProfiles.find((profile) => profile.id === selectedProfileId) : undefined; const name = (existingProfile?.name ?? String(form.get('name') ?? '')).trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR'); const callNumber = String(form.get('callNumber') ?? '').trim()
    if (selectedProfileId && !existingProfile) { setError('Este cadastro de aluno não está disponível. Atualize a página e tente novamente.'); return }
    if (!name || name.length > 160) { setError('Informe o nome completo do aluno, com até 160 caracteres.'); return }
    if (!editingId && selectedProfileId && selected.students.some((student) => (student.profileId ?? student.id) === selectedProfileId && (student.enrollmentStatus ?? 'ativo') === 'ativo')) { setError('Este aluno já está matriculado nesta turma.'); return }
    const comparisonName = normalizeStudentName(name)
    const duplicate = selected.students.find((student) => student.id !== editingId && (student.profileId ?? student.id) !== selectedProfileId && normalizeStudentName(student.name) === comparisonName)
    if (duplicate) {
      const editing = Boolean(editingId)
      setConfirmation({ title: 'Nome já cadastrado', description: `Já existe um aluno chamado ${duplicate.name} nesta turma. ${editing ? 'Deseja salvar mesmo assim?' : 'Deseja cadastrar outro aluno com esse nome?'}`, confirmLabel: editing ? 'Salvar mesmo assim' : 'Cadastrar mesmo assim', onConfirm: () => persistStudent(name, callNumber, selectedProfileId) })
      return
    }
    await persistStudent(name, callNumber, selectedProfileId)
  }
  async function persistStudent(name: string, callNumber: string, selectedProfileId?: string) {
    const group = dataRef.current.classes.find((item) => item.id === selectedId)
    if (!group) return
    const editing = Boolean(editingId)
    const currentEnrollment = group.students.find((student) => student.id === editingId)
    if (editing && !currentEnrollment) { setError('Este aluno não está mais nesta turma. Atualize a página e tente novamente.'); return }
    const profileId = selectedProfileId ?? currentEnrollment?.profileId ?? currentEnrollment?.id ?? uid()
    const enrollmentId = editing ? editingId! : uid()
    const classes = dataRef.current.classes.map((currentGroup) => ({
      ...currentGroup,
      students: currentGroup.id === group.id && !editing
        ? [...currentGroup.students, { id: enrollmentId, profileId, name, callNumber, enrollmentStatus: 'ativo' as const, scores: {} }]
        : currentGroup.students.map((student) => {
          if (editing && student.id === editingId) return { ...student, profileId, name, callNumber }
          if (editing && (student.profileId ?? student.id) === profileId) return { ...student, name }
          return student
        }),
    }))
    if (!await update({ ...dataRef.current, classes })) return
    setModal(null); setEditingId(null); setError(''); notify(editing ? 'Aluno atualizado.' : 'Aluno cadastrado.')
  }
  async function saveModule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    const form = new FormData(event.currentTarget); const name = String(form.get('name') ?? '').trim(); const model = String(form.get('model')) as Model; const status = String(form.get('status')) as Module['status']
    if (!name || !['prova-trabalhos', 'projeto', 'teorica-pratica', 'nota-unica'].includes(model)) { setError('Informe um nome e um modelo válidos.'); return }
    const existing = selected.modules.find((module) => module.id === editingId)
    const module: Module = { id: existing?.id ?? uid(), name, order: existing?.order ?? selected.modules.length + 1, model, status, officeComponent: model === 'prova-trabalhos' && existing?.officeComponent === true, materials: existing?.materials ?? [] }
    if (!await mutateClass(selected.id, (group) => ({ ...group, modules: editingId ? group.modules.map((item) => item.id === editingId ? module : item) : [...group.modules, module].sort((a, b) => a.order - b.order) }))) return
    setModal(null); setEditingId(null); setError(''); notify(editingId ? 'Módulo atualizado.' : 'Módulo criado.')
  }
  async function saveModuleMaterials(moduleId: string, materials: ModuleMaterial[]): Promise<boolean> {
    const group = dataRef.current.classes.find((item) => item.id === selectedId)
    if (!group || !group.modules.some((module) => module.id === moduleId)) return false
    return mutateClass(group.id, (current) => ({ ...current, modules: current.modules.map((module) => module.id === moduleId ? { ...module, materials } : module) }))
  }
  async function saveScores(student: Student, module: Module, scores: Scores): Promise<boolean> {
    const currentClass = dataRef.current.classes.find((group) => group.id === selectedId)
    if (!currentClass?.students.some((item) => item.id === student.id)) return false
    return mutateClass(currentClass.id, (group) => ({ ...group, students: group.students.map((item) => item.id === student.id ? { ...item, scores: { ...item.scores, [module.id]: scores } } : item) }))
  }
  async function removeStudent(student: Student) {
    if (!selected) return
    if ((student.enrollmentStatus ?? 'ativo') === 'encerrado') return
    setConfirmation({ title: 'Encerrar matrícula?', description: `Encerrar a matrícula de ${student.name}? As notas e a frequência serão preservadas no histórico.`, confirmLabel: 'Encerrar matrícula', onConfirm: async () => {
      if (await mutateClass(selected.id, (group) => ({ ...group, students: group.students.map((item) => item.id === student.id ? { ...item, enrollmentStatus: 'encerrado', endedAt: dateKey(new Date()) } : item) }))) {
        setModal(null)
        notify('Matrícula encerrada. Histórico preservado.')
      }
    } })
  }
  async function removeModule(module: Module) {
    if (!selected) return
    setConfirmation({ title: 'Excluir módulo?', description: `Excluir “${module.name}” e todas as notas registradas para este módulo?`, confirmLabel: 'Excluir módulo', onConfirm: async () => {
      if (await mutateClass(selected.id, (group) => ({ ...group, modules: group.modules.filter((item) => item.id !== module.id), students: group.students.map((student) => { const scores = { ...student.scores }; delete scores[module.id]; return { ...student, scores } }) }))) notify('Módulo excluído.')
    } })
  }
  async function removeClass(group: ClassGroup) {
    setConfirmation({ title: 'Excluir turma?', description: `Excluir “${group.name}”, os alunos, as notas e todos os registros de frequência?`, confirmLabel: 'Excluir turma', onConfirm: async () => {
      if (!await update({ ...dataRef.current, classes: dataRef.current.classes.filter((item) => item.id !== group.id) })) return
      if (selectedId === group.id) setSelectedId(null)
      notify('Turma excluída.')
    } })
  }
  async function saveAttendance(date: string, studentId: string, status: AttendanceStatus | '') {
    if (!selected || !isValidDateKey(date)) { setError('Selecione uma data válida para a aula.'); return }
    const existing = selected.attendanceSessions.find((session) => session.date === date)
    if (date > dateKey(new Date())) { setError('A presença pode ser lançada somente no dia da aula ou depois dela.'); return }
    if (selected.startDate && !existing) { setError('Selecione uma aula do calendário do curso.'); return }
    const session = existing ?? { id: uid(), date, attendance: {} }
    const attendance = { ...session.attendance }
    if (status) attendance[studentId] = status
    else delete attendance[studentId]
    if (await mutateClass(selected.id, (group) => ({ ...group, attendanceSessions: existing ? group.attendanceSessions.map((item) => item.id === session.id ? { ...item, attendance } : item) : [...group.attendanceSessions, { ...session, attendance }].sort((a, b) => b.date.localeCompare(a.date)) }))) notify('Frequência atualizada.')
  }
  async function moveLesson(sessionId: string, date: string, otherClassIds: string[] = []): Promise<string | undefined> {
    const current = dataRef.current
    const group = current.classes.find((item) => item.id === selectedId)
    const session = group?.attendanceSessions.find((item) => item.id === sessionId)
    if (!group || !session || !isValidDateKey(date) || date < dateKey(new Date()) || date <= session.date) { setError('Escolha uma data posterior à data atual da aula.'); return }
    if (Object.keys(session.attendance).length) { setError('Esta aula já tem frequência registrada e não pode ser reagendada.'); return }
    if (!rescheduleLesson(group.attendanceSessions, sessionId, date, group.weekdays)) { setError('Não é possível adiar esta aula porque há frequência registrada em uma das aulas seguintes.'); return }
    const sessionsToMove = [session.id]
    const uniqueOtherClassIds = [...new Set(otherClassIds)].filter((id) => id !== group.id)
    for (const classId of uniqueOtherClassIds) {
      const otherGroup = current.classes.find((item) => item.id === classId)
      const otherSession = otherGroup?.attendanceSessions.find((item) => item.date === session.date)
      if (!otherGroup || !group.teacherId || otherGroup.teacherId !== group.teacherId || !otherSession) {
        setError('Não foi possível validar as turmas selecionadas. Atualize a página e tente novamente.')
        return
      }
      if (Object.keys(otherSession.attendance).length) {
        setError('Uma das turmas selecionadas já tem frequência registrada e não pode ser reagendada.')
        return
      }
      if (!rescheduleLesson(otherGroup.attendanceSessions, otherSession.id, date, otherGroup.weekdays)) {
        setError('Uma das turmas selecionadas tem frequência em uma aula seguinte e não pode ser reagendada.')
        return
      }
      sessionsToMove.push(otherSession.id)
    }

    try {
      const refreshed = await rescheduleTeacherLessons(sessionsToMove, date)
      dataRef.current = refreshed
      setData(refreshed)
      const movedDate = refreshed.classes.find((item) => item.id === group.id)?.attendanceSessions.find((item) => item.id === sessionId)?.date
      setError('')
      notify(uniqueOtherClassIds.length ? 'A aula desta turma e as aulas selecionadas foram adiadas para a nova data.' : 'Data da aula alterada e calendário recalculado.')
      return movedDate
    } catch (reason: unknown) {
      const message = rescheduleFailureMessage(reason)
      const errorCode = rescheduleErrorCode(reason)
      setError(`${t(message)}${message === 'Falha ao reagendar. Atualize os dados e informe o código ao suporte.' && errorCode ? ` (${errorCode})` : ''}`)
      return undefined
    }
  }
  async function addCatalog(kind: 'courses' | 'teachers', rawName: string) {
    if (kind === 'teachers' && staffRole !== 'gestao') { setError('Somente a gestão pode cadastrar professores.'); return }
    const name = rawName.trim()
    const items = dataRef.current[kind]
    if (!name || name.length > 160) { setError('Informe um nome com até 160 caracteres.'); return }
    if (items.some((item) => item.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) { setError('Esse nome já existe no cadastro.'); return }
    if (await update({ ...dataRef.current, [kind]: [...items, { id: uid(), name }].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) })) { setError(''); notify(kind === 'courses' ? 'Curso cadastrado.' : 'Professor cadastrado.') }
  }
  async function removeCatalog(kind: 'courses' | 'teachers', id: string) {
    if (kind === 'teachers' && staffRole !== 'gestao') { setError('Somente a gestão pode remover professores.'); return }
    if (dataRef.current.classes.some((group) => kind === 'courses' ? group.courseId === id : group.teacherId === id)) { setError('Este cadastro está vinculado a uma turma. Atualize a turma antes de excluir.'); return }
    const label = kind === 'courses' ? 'curso' : 'professor'
    setConfirmation({ title: `Excluir ${label}?`, description: `Excluir este ${label} do cadastro?`, confirmLabel: `Excluir ${label}`, onConfirm: async () => {
      if (await update({ ...dataRef.current, [kind]: dataRef.current[kind].filter((item) => item.id !== id) })) { setError(''); notify(`${label[0].toUpperCase()}${label.slice(1)} excluído.`) }
    } })
  }
  function exportBackup(scope?: ClassGroup) {
    const payload = scope ? { ...data, classes: [scope], courses: data.courses.filter((item) => item.id === scope.courseId), teachers: data.teachers.filter((item) => item.id === scope.teacherId) } : data
    download(`${scope ? safeName(scope.name) : 'backup-ponto'}.json`, JSON.stringify(payload, null, 2), 'application/json')
  }
  function download(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
  }
  function exportCsv(group: ClassGroup) {
    const headers = [t('Aluno'), t('Chamada'), ...group.modules.flatMap((module) => module.model === 'prova-trabalhos' ? [`${module.name} - ${t('Prova')}`, ...[0, 1, 2].map((i) => `${module.name} - ${t('Trabalho')} ${i + 1}`), `${module.name} - ${t('Total')}`] : module.model === 'projeto' ? [`${module.name} - ${t('Projeto')}`, `${module.name} - ${t('Média')}`] : module.model === 'nota-unica' ? [`${module.name} - ${t('Nota')}`, `${module.name} - ${t('Média')}`] : module.model === 'office' ? ['Word', 'Excel', 'PowerPoint', `${module.name} - ${t('Média')}`] : [`${module.name} - ${t('Teórica')}`, `${module.name} - ${t('Prática')}`, `${module.name} - ${t('Média')}`]), t('Média geral')]
    const rows = group.students.map((student) => [student.name, student.callNumber ?? '', ...group.modules.flatMap((module) => { const scores = student.scores[module.id] ?? emptyScores(); const fields = module.model === 'prova-trabalhos' ? [scores.prova, ...[0, 1, 2].map((i) => scores.trabalhos[i])] : module.model === 'projeto' ? [scores.projeto] : module.model === 'nota-unica' ? [scores.notaUnica] : module.model === 'office' ? [scores.word, scores.excel, scores.powerpoint] : [scores.teorica, scores.pratica]; return [...fields, moduleAverage(module.model, scores)] }), courseAverage(student, group.modules)])
    const delimiter = locale === 'pt-BR' ? ';' : ','
    const csv = [headers, ...rows].map((row) => row.map((value) => csvCell(value, locale)).join(delimiter)).join('\r\n')
    download(`${safeName(group.name)}-notas.csv`, csv, 'text/csv;charset=utf-8')
  }
  function restoreBackup(file?: File) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result))
        if (!isAppData(parsed)) throw new Error('invalid')
        const incoming = normalizeBackupIds(parsed)
        const current = dataRef.current
        const courses = [...current.courses]
        const teachers = [...current.teachers]
        const courseIds = new Map(courses.map((item) => [item.name.toLocaleLowerCase('pt-BR'), item.id]))
        const teacherIds = new Map(teachers.map((item) => [item.name.toLocaleLowerCase('pt-BR'), item.id]))
        for (const item of incoming.courses) if (!courseIds.has(item.name.toLocaleLowerCase('pt-BR'))) { courses.push(item); courseIds.set(item.name.toLocaleLowerCase('pt-BR'), item.id) }
        for (const item of incoming.teachers) if (!teacherIds.has(item.name.toLocaleLowerCase('pt-BR'))) { teachers.push(item); teacherIds.set(item.name.toLocaleLowerCase('pt-BR'), item.id) }
        const restoredClasses = incoming.classes.map((group) => ({ ...group, courseId: courseIds.get(group.course.toLocaleLowerCase('pt-BR')), teacherId: group.teacherId ? teacherIds.get(incoming.teachers.find((item) => item.id === group.teacherId)?.name.toLocaleLowerCase('pt-BR') ?? '') : undefined }))
        const merged = new Map(current.classes.map((group) => [group.id, group]))
        restoredClasses.forEach((group) => merged.set(group.id, group))
        if (await update({ ...current, courses, teachers, classes: [...merged.values()], passingGrade: Number.isFinite(incoming.passingGrade) && incoming.passingGrade >= 0 && incoming.passingGrade <= 10 ? incoming.passingGrade : current.passingGrade, demo: false })) { notify('Backup restaurado. Turmas com o mesmo identificador foram atualizadas.'); setError('') }
      } catch { setError('O arquivo não é um backup válido do Ponto.') }
    }
    reader.onerror = () => setError('Não foi possível ler o arquivo selecionado.'); reader.readAsText(file)
  }
  function startEdit(kind: 'class' | 'student' | 'module', id: string) { setEditingId(id); setModal(kind); setError('') }

  function navigateMobile(destination: 'turmas' | 'alunos' | 'frequencia' | 'materiais' | 'configuracoes') {
    setQuery('')
    if (destination === 'turmas') { setSelectedId(null); setWorkspaceSection('turmas'); return }
    if (destination === 'alunos') { setSelectedId(null); setWorkspaceSection('alunos'); return }
    if (destination === 'configuracoes') { setModal('settings'); setEditingId(null); return }
    const targetClass = selected ?? data.classes[0]
    if (!targetClass) { setSelectedId(null); setWorkspaceSection('turmas'); notify('Cadastre ou abra uma turma para acessar esta opção.'); return }
    setSelectedId(targetClass.id)
    setWorkspaceSection('turmas')
    setTab(destination)
  }

  if (loadingData) return <div className="auth-screen"><div className="auth-loading auth-loading-screen" role="status" aria-live="polite"><LoadingSpinner size="large" /><strong>{t('Preparando suas turmas…')}</strong><div className="loading-progress-dots" aria-hidden="true"><i /><i /><i /></div></div></div>
  if (workspaceError) return <main className="auth-screen"><section className="auth-card"><p className="auth-eyebrow">{t('NÃO FOI POSSÍVEL CARREGAR')}</p><h1>{t('Seus dados não carregaram.')}</h1><p className="auth-copy">{t(workspaceError)}</p><button className="button button-dark auth-submit" onClick={() => window.location.reload()}>{t('Tentar novamente')}</button></section></main>

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-icon"><GraduationCap size={21} strokeWidth={2.6} /></div><div><strong>ponto<span>.</span></strong><small>{t(staffRole === 'gestao' ? 'PAINEL DE GESTÃO' : 'PAINEL DO PROFESSOR')}</small></div></div><div className="side-label">{t('ESPAÇO DE TRABALHO')}</div><button className={`nav-link ${!selected && workspaceSection === 'turmas' ? 'active' : ''}`} onClick={() => { setSelectedId(null); setWorkspaceSection('turmas'); setQuery('') }}><LayoutDashboard size={18} /> {t(staffRole === 'gestao' ? 'Turmas da escola' : 'Minhas turmas')} <span className="nav-count">{data.classes.length}</span></button><button className={`nav-link ${!selected && workspaceSection === 'alunos' ? 'active' : ''}`} onClick={() => { setSelectedId(null); setWorkspaceSection('alunos'); setQuery('') }}><Users size={18} /> {t('Alunos')} <span className="nav-count">{uniqueStudentCount}</span></button>{selected && <div className="side-current"><div className="side-label">{t('TURMA ABERTA')}</div><p>{selected.name}</p><span>{selected.course}</span></div>}<div className="sidebar-bottom"><button className="nav-link" onClick={() => { setModal('settings'); setEditingId(null) }}><Settings2 size={18} /> {t(staffRole === 'gestao' ? 'Gestão da escola' : 'Configurações')}</button><p>{t('Feito para dar espaço ao que importa: ensinar.')}</p></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb">{t('Painel')} <span>/</span> {selected ? selected.name : workspaceSection === 'alunos' ? t('Alunos') : t(staffRole === 'gestao' ? 'Turmas da escola' : 'Minhas turmas')}</div><div className="topbar-right"><span className="sync-status">{saving ? <><LoadingSpinner size="small" />{t('Salvando…')}</> : t('Salvo')}</span><div className="avatar">{(user.email?.[0] ?? 'P').toUpperCase()}</div><span className="user-email">{user.email}</span>{staffRole === 'gestao' && <button className="signout-button management-shortcut" onClick={() => { setModal('settings'); setEditingId(null) }} aria-label={t('Gestão da escola')} title={t('Gestão da escola')}><Settings2 size={17} /></button>}<button className="signout-button" onClick={() => void signOut()} aria-label={t('Sair')}><LogOut size={16} /></button></div></header>
    {selected ? <section className="content class-view"><button className="back-button" onClick={() => { setSelectedId(null); setQuery('') }}><ArrowLeft size={16} /> {t('Todas as turmas')}</button><div className="class-heading"><div><div className="eyebrow">{t('SUA TURMA')}</div><h1>{selected.name}</h1><p>{selected.course} <span className="dot-sep">·</span> {data.teachers.find((item) => item.id === selected.teacherId)?.name ?? t('Professor não definido')} <span className="dot-sep">·</span> {selected.weeklyLessons} {t(selected.weeklyLessons === 1 ? 'aula' : 'aulas')} {t('por semana:')} {selected.weekdays.length ? selected.weekdays.map((day) => t(weekdayLabels[day])).join(locale === 'en-US' ? ' and ' : ' e ') : t('dias a definir')} {selected.startTime && selected.endTime ? `· ${formatTime(selected.startTime, locale)}–${formatTime(selected.endTime, locale)}` : ''} <span className="dot-sep">·</span> {selected.students.length} {t(selected.students.length === 1 ? 'aluno' : 'alunos')}</p></div><div className="heading-actions"><button className="button button-outline" onClick={() => exportBackup(selected)}><Download size={16} /> JSON</button><button className="button button-outline" onClick={() => exportCsv(selected)}><Download size={16} /> CSV</button><button className="button button-dark" onClick={() => { setEditingId(null); setError(''); setModal('student') }}><Plus size={17} /> {t('Novo aluno')}</button></div></div>
      <div className="class-stats"><div className="stat-card"><span>{t('ALUNOS')}</span><strong>{selected.students.length}</strong><Users size={20} /></div><div className="stat-card"><span>{t('MÓDULOS')}</span><strong>{selected.modules.length}</strong><BookOpen size={20} /></div><div className="stat-card"><span>{t('MÉDIA DA TURMA')}</span><strong>{averageText(classAverage(selected))}</strong><span className="stat-unit">/ 10</span></div><div className="stat-card yellow"><span>{t('NOTA MÍNIMA')}</span><strong>{data.passingGrade.toLocaleString(locale)}</strong><span className="stat-unit">{t('para aprovação')}</span></div></div>
      <div className="toolbar"><div className="tabs"><button className={tab === 'notas' ? 'tab active' : 'tab'} onClick={() => setTab('notas')}>{t('Lançamento de notas')}</button><button className={tab === 'alunos' ? 'tab active' : 'tab'} onClick={() => setTab('alunos')}>{t('Alunos')} <span>{selected.students.length}</span></button><button className={tab === 'frequencia' ? 'tab active' : 'tab'} onClick={() => setTab('frequencia')}>{t('Frequência')} <span>{selected.attendanceSessions.length}</span></button><button className={tab === 'materiais' ? 'tab active' : 'tab'} onClick={() => setTab('materiais')}>{t('Materiais')} <span>{selected.modules.reduce((sum, module) => sum + (module.materials?.length ?? 0), 0)}</span></button></div><div className="toolbar-actions"><label className="search-box"><Search size={16} /><input aria-label={t('Pesquisar aluno')} placeholder={t('Buscar aluno...')} value={query} onChange={(event) => setQuery(event.target.value)} /></label><button className="button button-light" onClick={() => setSort((current) => current === 'name' ? 'call' : 'name')}><ChevronDown size={16} /> {sort === 'name' ? 'A–Z' : t('Chamada')}</button></div></div>
      {tab === 'notas' ? <div className="grade-content">{selected.modules.length === 0 ? <div className="empty-modules"><div className="empty-icon"><BookOpen /></div><h2>{t('Comece criando seu primeiro módulo')}</h2><p>{t('Organize as avaliações da turma e lance notas em poucos cliques.')}</p><button className="button button-dark" onClick={() => { setEditingId(null); setError(''); setModal('module') }}><Plus size={17} /> {t('Criar primeiro módulo')}</button></div> : <>{selected.modules.map((module) => <ModuleTable key={module.id} module={module} students={filteredStudents} passingGrade={data.passingGrade} onSave={(student, scores) => saveScores(student, module, scores)} onToggle={() => mutateClass(selected.id, (group) => ({ ...group, modules: group.modules.map((item) => item.id === module.id ? { ...item, status: item.status === 'concluido' ? 'andamento' : 'concluido' } : item) }))} onEditModule={() => startEdit('module', module.id)} onDelete={() => removeModule(module)} onProfile={(student) => { setEditingId(student.id); setModal('student') }} />)}<button className="add-module" onClick={() => { setEditingId(null); setError(''); setModal('module') }}><Plus size={16} /> {t('Adicionar módulo')}</button></>}</div> : tab === 'alunos' ? <div className="student-list">{filteredStudents.length === 0 ? <div className="empty-state"><Users size={24} /><p>{t(query ? 'Nenhum aluno encontrado.' : 'Ainda não há alunos nesta turma.')}</p></div> : filteredStudents.map((student, index) => <StudentRow key={student.id} student={student} index={index} average={courseAverage(student, selected.modules)} onEdit={() => { setEditingId(student.id); setModal('student-edit'); setError('') }} onDelete={() => removeStudent(student)} onProfile={() => { setEditingId(student.id); setModal('student') }} />)}</div> : tab === 'frequencia' ? <AttendanceRegister group={selected} students={filteredStudents} otherClasses={selected.teacherId ? data.classes.filter((item) => item.id !== selected.id && item.teacherId === selected.teacherId) : []} onSave={saveAttendance} onReschedule={moveLesson} /> : <ClassMaterialsBoard modules={selected.modules} onSave={saveModuleMaterials} />}
      <footer className="class-footer"><span>{t('As alterações são salvas automaticamente no Supabase.')}</span><button onClick={() => exportCsv(selected)}><Download size={14} /> {t('Exportar planilha')}</button></footer>
    </section> : workspaceSection === 'alunos' ? <StudentsDirectory classes={data.classes} onOpenStudent={(classId, studentId) => { setSelectedId(classId); setWorkspaceSection('turmas'); setEditingId(studentId); setError(''); setModal('student') }} /> : <Dashboard data={data} classAverage={classAverage} onOpen={(id) => { setSelectedId(id); setWorkspaceSection('turmas'); setTab('notas') }} onAdd={() => void openClassEditor()} onEdit={(id) => void openClassEditor(id)} onDelete={removeClass} onRestore={restoreBackup} onExport={() => exportBackup()} />}
    </main>
    <nav className={modal || confirmation ? 'mobile-bottom-nav is-hidden' : 'mobile-bottom-nav'} aria-label={t('Navegação principal')}>
      <button type="button" className={!selected && workspaceSection === 'turmas' || Boolean(selected && tab === 'notas') ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-current={!selected && workspaceSection === 'turmas' || Boolean(selected && tab === 'notas') ? 'page' : undefined} onClick={() => navigateMobile('turmas')}><LayoutDashboard /><span>{t('Turmas')}</span></button>
      <button type="button" className={!selected && workspaceSection === 'alunos' || Boolean(selected && tab === 'alunos') ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-current={!selected && workspaceSection === 'alunos' || Boolean(selected && tab === 'alunos') ? 'page' : undefined} onClick={() => navigateMobile('alunos')}><Users /><span>{t('Alunos')}</span></button>
      <button type="button" className={selected && tab === 'frequencia' ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-current={selected && tab === 'frequencia' ? 'page' : undefined} onClick={() => navigateMobile('frequencia')}><ClipboardCheck /><span>{t('Frequência')}</span></button>
      <button type="button" className={selected && tab === 'materiais' ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-current={selected && tab === 'materiais' ? 'page' : undefined} onClick={() => navigateMobile('materiais')}><FileText /><span>{t('Materiais')}</span></button>
      <button type="button" className={modal === 'settings' ? 'mobile-nav-item active' : 'mobile-nav-item'} aria-current={modal === 'settings' ? 'page' : undefined} onClick={() => navigateMobile('configuracoes')}><Settings2 /><span>{t('Configurações')}</span></button>
    </nav>
    {modal && <Modal title={t(modal === 'class' ? (editingId ? 'Editar turma' : 'Nova turma') : modal === 'student-edit' ? 'Editar dados do aluno' : modal === 'student' ? (editingId ? (selected?.students.some((s) => s.id === editingId) ? 'Detalhes do aluno' : 'Novo aluno') : 'Novo aluno') : modal === 'module' ? (editingId ? 'Editar módulo' : 'Novo módulo') : 'Configurações')} wide onClose={() => { setModal(null); setEditingId(null); setError('') }}>
      {modal === 'class' && (() => { const current = data.classes.find((group) => group.id === editingId); const linkedTeacher = data.teachers[0]; return <form onSubmit={saveClass} className="form-stack"><Field label="Nome da turma" name="name" placeholder="Ex.: Turma de terça" defaultValue={current?.name} /><label className="field-label">{t('Curso')}<select name="courseId" required defaultValue={current?.courseId ?? ''}><option value="" disabled>{t('Selecione um curso')}</option>{data.courses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{staffRole === 'gestao' ? <label className="field-label">{t('Professor')}<select name="teacherId" required defaultValue={current?.teacherId ?? ''}><option value="" disabled>{t('Selecione um professor')}</option>{data.teachers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label> : <><label className="field-label">{t('Professor associado')}<input value={linkedTeacher?.name ?? t('Cadastro ainda não vinculado')} readOnly /></label><input type="hidden" name="teacherId" value={linkedTeacher?.id ?? ''} />{!linkedTeacher && <p className="form-description">{t('Peça à gestão para vincular sua conta a um cadastro de professor antes de criar turmas.')}</p>}</>}{staffRole === 'gestao' && (!data.courses.length || !data.teachers.length) && <><p className="form-description">{t('Cadastre cursos e professores antes de criar uma turma.')}</p><button type="button" className="button button-light" onClick={() => { setModal('settings'); setError('') }}>{t('Gerenciar cursos e professores')}</button></>}<ClassScheduleFields current={current} /><FormError error={error} /><FormActions onCancel={() => setModal(null)} save={editingId ? 'Salvar alterações' : 'Criar turma'} /></form> })()}
      {modal === 'student-edit' && selected && (() => { const student = selected.students.find((item) => item.id === editingId); return student ? <form onSubmit={saveStudent} className="form-stack"><Field label="Nome completo" name="name" defaultValue={student.name} uppercase /><Field label="Número de chamada (opcional)" name="callNumber" defaultValue={student.callNumber} /><FormError error={error} /><FormActions onCancel={() => { setModal(null); setEditingId(null) }} save="Salvar alterações" /></form> : null })()}
      {modal === 'student' && selected && (() => { const student = selected.students.find((s) => s.id === editingId); return student ? <StudentProfile student={student} group={selected} passingGrade={data.passingGrade} isManagement={staffRole === 'gestao'} onEdit={() => { setModal('student'); setEditingId(student.id) }} onSaveEdit={(event) => saveStudent(event)} onDelete={() => { removeStudent(student); setModal(null) }} /> : <StudentEnrollmentForm profiles={reusableStudentProfiles} error={error} onCancel={() => setModal(null)} onSubmit={saveStudent} /> })()}
      {modal === 'module' && <form onSubmit={saveModule} className="form-stack"><Field label="Nome do módulo" name="name" placeholder="Ex.: Fundamentos" defaultValue={selected?.modules.find((m) => m.id === editingId)?.name} /><label className="field-label">{t('Modelo de avaliação')}<select name="model" defaultValue={selected?.modules.find((m) => m.id === editingId)?.model ?? 'prova-trabalhos'}>{Object.entries(modelLabels).filter(([key]) => key !== 'office').map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label><label className="field-label">{t('Situação')}<select name="status" defaultValue={selected?.modules.find((m) => m.id === editingId)?.status ?? 'andamento'}><option value="andamento">{t('Em andamento')}</option><option value="concluido">{t('Concluído')}</option></select></label><FormError error={error} /><FormActions onCancel={() => setModal(null)} save={editingId ? 'Salvar alterações' : 'Criar módulo'} /></form>}
      {modal === 'settings' && <SettingsPanel email={user.email ?? ''} currentUserId={user.id} isManagement={staffRole === 'gestao'} passingGrade={data.passingGrade} courses={data.courses} teachers={data.teachers} error={error} onSavePassingGrade={async (grade) => { if (!Number.isFinite(grade) || grade < 0 || grade > 10) { setError('A nota deve estar entre 0 e 10.'); return false } if (await update({ ...dataRef.current, passingGrade: grade })) { setError(''); notify('Preferências atualizadas.'); return true } return false }} onAddCatalog={addCatalog} onRemoveCatalog={removeCatalog} onClose={() => { setModal(null); setError('') }} />}
    </Modal>}
    {confirmation && <ConfirmDialog title={confirmation.title} description={confirmation.description} confirmLabel={confirmation.confirmLabel} onCancel={() => setConfirmation(null)} onConfirm={confirmation.onConfirm} />}
    {notice && <div className="toast success"><Check size={16} />{notice}</div>}{error && !modal && <div className="toast error"><X size={16} />{error}</div>}
  </div>
}

function workspaceFailureMessage(reason: unknown) {
  const error = reason && typeof reason === 'object' ? reason as { code?: unknown; message?: unknown } : {}
  const code = typeof error.code === 'string' ? error.code : ''
  const message = typeof error.message === 'string' ? error.message.toLocaleLowerCase('pt-BR') : ''
  if (message.includes('supabase não foi configurado')) return 'A conexão do Supabase não está configurada neste deploy. Confira as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.'
  if (['42P01', '42703', 'PGRST204', 'PGRST205'].includes(code) || message.includes('schema cache') || message.includes('does not exist')) return 'O banco ainda não tem todas as atualizações necessárias. No SQL Editor do Supabase, confira o README e aplique apenas as migrations pendentes, em ordem. Depois, recarregue esta página.'
  if (code === '42501' || code === 'PGRST301' || message.includes('permission denied')) return 'O Supabase recusou o acesso aos dados. Confira se as migrations e as políticas de acesso (RLS) foram aplicadas neste projeto.'
  if (message.includes('failed to fetch') || message.includes('networkerror') || message.includes('load failed')) return 'Não foi possível alcançar o Supabase. Confira sua conexão com a internet e se o projeto Supabase está ativo.'
  return 'Não foi possível alcançar ou consultar o Supabase. Confira a conexão e se as migrations pendentes foram aplicadas. Nenhum dado foi alterado.'
}

function normalizeStudentName(name: string) { return name.trim().replace(/\s+/g, ' ').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleUpperCase('pt-BR') }
function safeName(name: string) { return name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-') }
function csvCell(value: string | number | null | undefined, locale: string) {
  const text = String(typeof value === 'number' ? value.toLocaleString(locale) : value ?? '')
  const safeText = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}
function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== 'object' || !('classes' in value) || !Array.isArray(value.classes)) return false
  const classes = value.classes as unknown[]; const ids = new Set<string>(); const moduleIds = new Set<string>(); const studentIds = new Set<string>()
  return classes.every((entry) => {
    if (!entry || typeof entry !== 'object' || !('id' in entry) || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) || !('name' in entry) || typeof entry.name !== 'string' || !entry.name.trim() || !('course' in entry) || typeof entry.course !== 'string' || !entry.course.trim() || !('students' in entry) || !Array.isArray(entry.students) || !('modules' in entry) || !Array.isArray(entry.modules)) return false
    ids.add(entry.id)
    const group = entry as ClassGroup
    const currentModuleIds = new Set<string>()
    if (!group.modules.every((module) => {
      if (!module || typeof module.id !== 'string' || !module.id || moduleIds.has(module.id) || typeof module.name !== 'string' || !module.name.trim() || !Number.isInteger(module.order) || !['andamento', 'concluido'].includes(module.status) || !['prova-trabalhos', 'projeto', 'teorica-pratica', 'nota-unica', 'office'].includes(module.model) || (module.officeComponent !== undefined && typeof module.officeComponent !== 'boolean') || (module.materials !== undefined && (!Array.isArray(module.materials) || !module.materials.every((material) => material && typeof material.id === 'string' && typeof material.title === 'string' && material.title.trim().length <= 120 && typeof material.driveUrl === 'string' && material.driveUrl.length <= 2048 && (() => { try { const url = new URL(material.driveUrl); return url.protocol === 'https:' && ['drive.google.com', 'docs.google.com'].includes(url.hostname) && !url.username && !url.password } catch { return false } })())))) return false
      moduleIds.add(module.id); currentModuleIds.add(module.id); return true
    })) return false
    if (group.attendanceSessions !== undefined && (!Array.isArray(group.attendanceSessions) || !group.attendanceSessions.every((session) => session && typeof session.date === 'string' && isValidDateKey(session.date) && session.attendance && typeof session.attendance === 'object' && Object.values(session.attendance).every((status) => status === 'presente' || status === 'falta') && (session.lessonNumber === undefined || (Number.isInteger(session.lessonNumber) && session.lessonNumber > 0)) && (session.occurrence === undefined || (Number.isInteger(session.occurrence) && session.occurrence >= 0))))) return false
    return group.students.every((student) => {
      if (!student || typeof student.id !== 'string' || !student.id || studentIds.has(student.id) || typeof student.name !== 'string' || !student.name.trim() || !student.scores || typeof student.scores !== 'object' || (student.profileId !== undefined && typeof student.profileId !== 'string') || (student.enrollmentStatus !== undefined && !['ativo', 'encerrado'].includes(student.enrollmentStatus)) || (student.endedAt !== undefined && (typeof student.endedAt !== 'string' || !isValidDateKey(student.endedAt)))) return false
      studentIds.add(student.id)
      return Object.entries(student.scores).every(([moduleId, scores]) => {
        if (!currentModuleIds.has(moduleId) || !scores || typeof scores !== 'object' || !Array.isArray(scores.trabalhos) || scores.trabalhos.length > 3) return false
        const values = [scores.prova, scores.projeto, scores.teorica, scores.pratica, scores.notaUnica, scores.word, scores.excel, scores.powerpoint, ...scores.trabalhos]
        return values.every((score) => score === undefined || (typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 10))
      })
    })
  })
}
function normalizeBackupIds(data: AppData): AppData {
  const courses = Array.isArray(data.courses) ? data.courses.filter((item) => item && typeof item.name === 'string').map((item) => ({ ...item, id: isUuid(item.id) ? item.id : uid(), name: item.name.trim() })) : []
  const teachers = Array.isArray(data.teachers) ? data.teachers.filter((item) => item && typeof item.name === 'string').map((item) => ({ ...item, id: isUuid(item.id) ? item.id : uid(), name: item.name.trim() })) : []
  const courseByName = new Map(courses.map((item) => [item.name.toLocaleLowerCase('pt-BR'), item]))
  const studentProfileIds = new Map<string, string>()
  for (const student of data.classes.flatMap((group) => group.students)) {
    const sourceId = student.profileId ?? student.id
    if (!studentProfileIds.has(sourceId)) studentProfileIds.set(sourceId, isUuid(sourceId) ? sourceId : uid())
  }
  return { ...data, courses, teachers, schemaVersion: 6, classes: data.classes.map((group) => {
    const classId = isUuid(group.id) ? group.id : uid()
    const moduleIdMap = new Map(group.modules.map((module) => [module.id, isUuid(module.id) ? module.id : uid()]))
    const studentIdMap = new Map(group.students.map((student) => [student.id, isUuid(student.id) ? student.id : uid()]))
    const legacyCourse = courseByName.get(group.course.trim().toLocaleLowerCase('pt-BR')) ?? { id: uid(), name: group.course.trim() }
    if (!courseByName.has(legacyCourse.name.toLocaleLowerCase('pt-BR'))) { courses.push(legacyCourse); courseByName.set(legacyCourse.name.toLocaleLowerCase('pt-BR'), legacyCourse) }
    return {
      ...group,
      id: classId,
      course: legacyCourse.name,
      courseId: legacyCourse.id,
      teacherId: teachers.find((item) => item.id === group.teacherId)?.id,
      weeklyLessons: group.weeklyLessons === 2 ? 2 : 1,
      weekdays: Array.isArray(group.weekdays) ? group.weekdays.filter((day): day is Weekday => weekdays.includes(day)) : [],
      startDate: typeof group.startDate === 'string' && isValidDateKey(group.startDate) ? group.startDate : undefined,
      startTime: typeof group.startTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(group.startTime) ? group.startTime : undefined,
      endTime: typeof group.endTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(group.endTime) ? group.endTime : undefined,
      attendanceSessions: (group.attendanceSessions ?? []).map((session) => ({ ...session, id: isUuid(session.id) ? session.id : uid(), attendance: Object.fromEntries(Object.entries(session.attendance ?? {}).filter(([studentId, status]) => studentIdMap.has(studentId) && (status === 'presente' || status === 'falta')).map(([studentId, status]) => [studentIdMap.get(studentId)!, status as AttendanceStatus])) })),
      modules: group.modules.map((module) => ({ ...module, id: moduleIdMap.get(module.id)!, materials: (module.materials ?? []).map((material) => ({ ...material, id: isUuid(material.id) ? material.id : uid() })) })),
      students: group.students.map((student) => ({
        ...student,
        id: studentIdMap.get(student.id)!,
        profileId: studentProfileIds.get(student.profileId ?? student.id)!,
        enrollmentStatus: student.enrollmentStatus === 'encerrado' ? 'encerrado' as const : 'ativo' as const,
        endedAt: student.enrollmentStatus === 'encerrado' && typeof student.endedAt === 'string' && isValidDateKey(student.endedAt) ? student.endedAt : undefined,
        scores: Object.fromEntries(Object.entries(student.scores).map(([moduleId, scores]) => [moduleIdMap.get(moduleId)!, scores])),
      })),
    }
  }) }
}
function isUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function Dashboard({ data, classAverage, onOpen, onAdd, onEdit, onDelete, onRestore, onExport }: { data: AppData; classAverage: (group: ClassGroup) => number | null; onOpen: (id: string) => void; onAdd: () => void; onEdit: (id: string) => void; onDelete: (group: ClassGroup) => void; onRestore: (file?: File) => void; onExport: () => void }) {
  const { t } = useLocale()
  const totalStudents = data.classes.reduce((sum, group) => sum + activeStudentCount(group), 0)
  const grades = data.classes.map(classAverage).filter((grade): grade is number => grade !== null)
  const avg = grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null
  return <section className="content dashboard"><div className="dashboard-top"><div><div className="eyebrow">{t('VISÃO GERAL')}</div><h1>{t('Minhas turmas')}<span className="title-period">.</span></h1><p>{t('Um espaço simples para acompanhar cada avanço.')}</p></div><button className="button button-dark" onClick={onAdd}><Plus size={18} /> {t('Nova turma')}</button></div><div className="overview-cards"><div className="overview-card"><div className="overview-icon yellow-bg"><BookOpen size={19} /></div><div><span>{t('TURMAS ATIVAS')}</span><strong>{data.classes.length.toString().padStart(2, '0')}</strong></div><span className="overview-note">{t('neste período')}</span></div><div className="overview-card"><div className="overview-icon blue-bg"><Users size={19} /></div><div><span>{t('TOTAL DE ALUNOS')}</span><strong>{totalStudents.toString().padStart(2, '0')}</strong></div><span className="overview-note">{t('em todas as turmas')}</span></div><div className="overview-card"><div className="overview-icon green-bg"><GraduationCap size={19} /></div><div><span>{t('MÉDIA GERAL')}</span><strong>{averageText(avg)}</strong></div><span className="overview-note">{t('módulos concluídos')}</span></div></div><div className="section-heading"><div><h2>{t('Suas turmas')} <span>{data.classes.length}</span></h2><p>{t('Gerencie seus cursos e acompanhe os resultados.')}</p></div><div className="backup-actions"><button className="button button-light" onClick={onExport}><Download size={15} /> {t('Backup JSON')}</button><label className="button button-light file-button"><Upload size={15} /> {t('Restaurar')}<input type="file" accept="application/json,.json" onChange={(event) => { onRestore(event.target.files?.[0]); event.currentTarget.value = '' }} /></label></div></div>{data.classes.length === 0 ? <div className="empty-dashboard"><div className="empty-icon"><GraduationCap /></div><h2>{t('Seu espaço de ensino começa aqui')}</h2><p>{t('Crie uma turma para cadastrar alunos, organizar módulos e acompanhar notas em um só lugar.')}</p><button className="button button-dark" onClick={onAdd}><Plus size={17} /> {t('Criar primeira turma')}</button></div> : <div className="class-grid">{data.classes.map((group, index) => { const avgClass = classAverage(group); const colors = ['card-yellow', 'card-blue', 'card-pink', 'card-green']; return <article className="class-card" key={group.id}><button className={`class-card-main ${colors[index % colors.length]}`} onClick={() => onOpen(group.id)}><div className="card-topline"><span className="course-label">{t('CURSO')}</span><span className="card-arrow">↗</span></div><h3>{group.name}</h3><p>{group.course}</p><div className="card-bottom"><span><Users size={15} /> {group.students.length} {t(group.students.length === 1 ? 'aluno' : 'alunos')}</span><span><strong>{averageText(avgClass)}</strong> {t('média')}</span></div></button><div className="card-tools"><span className="status-pill"><i /> {t(group.modules.length ? 'Em andamento' : 'Começar agora')}</span><div><button aria-label={t('Editar turma')} onClick={() => onEdit(group.id)}><Settings2 size={16} /></button><button aria-label={t('Excluir turma')} onClick={() => onDelete(group)}><Trash2 size={16} /></button></div></div></article> })}<button className="class-card add-class-card" onClick={onAdd}><span className="add-class-icon"><Plus size={21} /></span><strong>{t('Adicionar turma')}</strong><span>{t('Comece uma nova jornada de aprendizado.')}</span></button></div>}{data.demo && <div className="demo-note"><span>✦</span><p>{t('Esta turma é um exemplo. Você pode editar, excluir ou criar as suas próprias turmas. Ao fazer qualquer alteração, os dados de demonstração saem do modo de exemplo.')}</p></div>}<div className="dashboard-footer"><span>✳</span> {t('Progresso, organizado com cuidado.')}</div></section>
}

function ModuleTable({ module, students, passingGrade, onSave, onToggle, onEditModule, onDelete, onProfile }: { module: Module; students: Student[]; passingGrade: number; onSave: (student: Student, scores: Scores) => Promise<boolean>; onToggle: () => void; onEditModule: () => void; onDelete: () => void; onProfile: (student: Student) => void }) {
  const { t, locale } = useLocale()
  const keys: { label: string; key: keyof Scores; index?: number }[] = module.model === 'prova-trabalhos' ? [{ label: 'Prova', key: 'prova' }, ...[0, 1, 2].map((index) => ({ label: `Trabalho ${index + 1}`, key: 'trabalhos' as keyof Scores, index }))] : module.model === 'projeto' ? [{ label: 'Projeto final', key: 'projeto' }] : module.model === 'nota-unica' ? [{ label: 'Nota', key: 'notaUnica' }] : module.model === 'office' ? [{ label: 'Word', key: 'word' }, { label: 'Excel', key: 'excel' }, { label: 'PowerPoint', key: 'powerpoint' }] : [{ label: 'Teórica', key: 'teorica' }, { label: 'Prática', key: 'pratica' }]
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [draftError, setDraftError] = useState('')
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null)
  const draftKey = (item: { key: keyof Scores; index?: number }) => item.key === 'trabalhos' ? `trabalhos-${item.index ?? 0}` : item.key
  const beginEdit = (student: Student) => {
    const scores = student.scores[module.id] ?? emptyScores()
    setDraft(Object.fromEntries(keys.map((item) => [draftKey(item), String(item.key === 'trabalhos' ? scores.trabalhos[item.index ?? 0] ?? '' : scores[item.key] ?? '')])))
    setDraftError('')
    setEditingStudentId(student.id)
  }
  const cancelEdit = () => { setEditingStudentId(null); setDraft({}); setDraftError('') }
  const submitScores = async (student: Student) => {
    let nextScores: Scores = { ...(student.scores[module.id] ?? emptyScores()), trabalhos: [...(student.scores[module.id]?.trabalhos ?? [])] }
    for (const item of keys) {
      const raw = draft[draftKey(item)] ?? ''
      if (raw !== '' && validScore(raw) === undefined) { setDraftError(t('Use notas entre 0 e 10, com até duas casas decimais.')); return }
      const value = validScore(raw)
      if (item.key === 'trabalhos') nextScores.trabalhos[item.index ?? 0] = value
      else if (item.key === 'prova') nextScores.prova = value
      else if (item.key === 'projeto') nextScores.projeto = value
      else if (item.key === 'teorica') nextScores.teorica = value
      else if (item.key === 'pratica') nextScores.pratica = value
      else if (item.key === 'notaUnica') nextScores.notaUnica = value
      else if (item.key === 'word') nextScores.word = value
      else if (item.key === 'excel') nextScores.excel = value
      else if (item.key === 'powerpoint') nextScores.powerpoint = value
    }
    setSavingStudentId(student.id)
    if (await onSave(student, nextScores)) cancelEdit()
    setSavingStudentId(null)
  }
  return <section className="module-block"><div className="module-head"><div className="module-title"><span className="module-index">{String(module.order).padStart(2, '0')}</span><div><h2>{module.name}</h2><p>{t(modelLabels[module.model])} <span>·</span> {students.length} {t('alunos')}</p></div></div><div className="module-tools"><span className={`module-status ${module.status}`}>{t(module.status === 'concluido' ? 'Concluído' : 'Em andamento')}</span><button title={t('Alternar situação')} onClick={onToggle}><Check size={15} /></button><button title={t('Editar módulo')} onClick={onEditModule}><Settings2 size={15} /></button><button title={t('Excluir módulo')} onClick={onDelete}><Trash2 size={15} /></button></div></div>{students.length === 0 ? <div className="empty-table">{t('Nenhum aluno encontrado para esta pesquisa.')}</div> : <div className="table-scroll"><table className="grade-table"><thead><tr><th className="student-th">{t('ALUNO')}</th>{keys.map((item) => <th key={`${item.key}-${item.index ?? ''}`}>{t(item.label).toUpperCase()}</th>)}<th>{t(module.model === 'prova-trabalhos' ? 'TOTAL' : 'MÉDIA')}</th><th>{t('SITUAÇÃO')}</th><th>{t('AÇÕES')}</th></tr></thead><tbody>{students.map((student, index) => { const scores = student.scores[module.id] ?? emptyScores(); const average = moduleAverage(module.model, scores); const result = performance(average, passingGrade); const isEditing = editingStudentId === student.id; const getValue = (key: keyof Scores, i?: number) => key === 'trabalhos' ? scores.trabalhos[i ?? 0] : scores[key] as number | undefined; return <tr key={student.id}><td className="student-cell"><button onClick={() => onProfile(student)}><span className={`student-avatar avatar-${index % 4}`}>{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{student.name}</strong><small>ID: {student.id.slice(0, 8).toUpperCase()} · {t('Chamada')} {student.callNumber || '—'}</small></span></button></td>{keys.map((item) => <td key={`${item.key}-${item.index ?? ''}`}>{isEditing ? <input className="score-input" type="number" min="0" max="10" step="0.01" inputMode="decimal" aria-label={`${t(item.label)} ${t('de')} ${student.name}`} value={draft[draftKey(item)] ?? ''} onChange={(event) => { setDraft((current) => ({ ...current, [draftKey(item)]: event.target.value })); setDraftError('') }} /> : <span className="score-display">{getValue(item.key, item.index)?.toLocaleString(locale) ?? '—'}</span>}</td>)}<td className="average-cell">{averageText(average)}</td><td><span className={`result-badge ${result.toLowerCase().replace('ã', 'a')}`}>{t(result)}</span></td><td className="grade-row-actions">{isEditing ? <><button type="button" aria-label={`${t('Salvar notas de')} ${student.name}`} title={t('Salvar notas')} disabled={savingStudentId === student.id} onClick={() => void submitScores(student)}>{savingStudentId === student.id ? <LoadingSpinner size="small" /> : <Check size={15} />}</button><button type="button" aria-label={`${t('Cancelar edição das notas de')} ${student.name}`} title={t('Cancelar')} onClick={cancelEdit}><X size={15} /></button>{draftError && <span className="form-error">{draftError}</span>}</> : <button type="button" aria-label={`${t('Editar notas de')} ${student.name}`} title={t('Editar notas')} onClick={() => beginEdit(student)}><Pencil size={14} /></button>}</td></tr> })}</tbody></table></div>}<div className="module-foot"><span><span className="required-dot" /> {t(module.model === 'office' ? 'Preencha Word, Excel e PowerPoint para calcular a média de Office.' : module.model === 'prova-trabalhos' ? 'A nota da prova e dos trabalhos é somada. Campos em branco não entram no total.' : 'Notas entre 0 e 10. Campos em branco não entram na média.')}</span><button onClick={() => { if (module.status !== 'concluido') onToggle() }}>{module.status === 'concluido' ? <><Check size={14} /> {t('Módulo concluído')}</> : <>{t('Marcar como concluído')} <ChevronDown size={14} /></>}</button></div></section>
}

function AttendanceRegister({ group, students, otherClasses, onSave, onReschedule }: { group: ClassGroup; students: Student[]; otherClasses: ClassGroup[]; onSave: (date: string, studentId: string, status: AttendanceStatus | '') => Promise<void>; onReschedule: (sessionId: string, date: string, otherClassIds?: string[]) => Promise<string | undefined> }) {
  const { t, locale } = useLocale()
  const localDate = new Date()
  const today = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`
  const sessions = [...group.attendanceSessions].sort((a, b) => a.date.localeCompare(b.date))
  const nextLessonDate = sessions.find((session) => session.date >= today)?.date ?? sessions[0]?.date ?? today
  const [date, setDate] = useState(nextLessonDate)
  const [editingReschedule, setEditingReschedule] = useState(false)
  const [selectedOtherClassIds, setSelectedOtherClassIds] = useState<string[]>([])
  const selectOtherClassesRef = useRef<HTMLInputElement>(null)
  const [newLessonDate, setNewLessonDate] = useState(displayDateInput(nextLessonDate, locale))
  const activeSession = group.attendanceSessions.find((session) => session.date === date)
  const plannedEndDate = sessions.at(-1)?.date
  const upcomingLessons = sessions.filter((session) => session.date >= today).slice(0, 5)
  const currentAttendance = activeSession?.attendance ?? {}
  const markedPresent = Object.values(currentAttendance).filter((status) => status === 'presente').length
  const markedAbsent = Object.values(currentAttendance).filter((status) => status === 'falta').length
  useEffect(() => { setDate(nextLessonDate); setEditingReschedule(false) }, [group.id, nextLessonDate])
  useEffect(() => { setSelectedOtherClassIds([]) }, [group.id, activeSession?.id])
  useEffect(() => { setNewLessonDate(displayDateInput(activeSession?.date ?? date, locale)) }, [activeSession?.id, activeSession?.date, date, locale])
  const parsedNewLessonDate = parseDateInput(newLessonDate, locale)
  const currentDestinationSession = activeSession && parsedNewLessonDate
    ? group.attendanceSessions.find((item) => item.id !== activeSession.id && item.date === parsedNewLessonDate)
    : undefined
  const currentReschedulePreview = activeSession && parsedNewLessonDate
    ? rescheduleLesson(group.attendanceSessions, activeSession.id, parsedNewLessonDate, group.weekdays)
    : undefined
  const currentDestinationBlocked = Boolean(currentDestinationSession && Object.keys(currentDestinationSession.attendance).length)
  const currentSequenceBlocked = Boolean(parsedNewLessonDate && activeSession && parsedNewLessonDate > activeSession.date && !currentDestinationBlocked && !currentReschedulePreview)
  const relatedLessons = activeSession ? otherClasses.flatMap((otherGroup) => {
    const session = otherGroup.attendanceSessions.find((item) => item.date === activeSession.date)
    if (!session) return []
    const destinationSession = parsedNewLessonDate && otherGroup.attendanceSessions.find((item) => item.id !== session.id && item.date === parsedNewLessonDate)
    const blockedReason = Object.keys(session.attendance).length
      ? 'Aula já possui frequência registrada'
      : destinationSession && Object.keys(destinationSession.attendance).length
        ? 'A aula na nova data já possui frequência e não pode ser deslocada.'
        : parsedNewLessonDate && parsedNewLessonDate > activeSession.date && !rescheduleLesson(otherGroup.attendanceSessions, session.id, parsedNewLessonDate, otherGroup.weekdays)
          ? 'Há frequência registrada em uma aula seguinte desta turma.'
        : ''
    return [{ group: otherGroup, session, blockedReason }]
  }) : []
  const movableRelatedLessons = relatedLessons.filter((item) => !item.blockedReason)
  const allRelatedSelected = movableRelatedLessons.length > 0 && movableRelatedLessons.every((item) => selectedOtherClassIds.includes(item.group.id))
  const selectedRelatedClassIds = movableRelatedLessons.filter((item) => selectedOtherClassIds.includes(item.group.id)).map((item) => item.group.id)
  useEffect(() => {
    if (selectOtherClassesRef.current) selectOtherClassesRef.current.indeterminate = selectedRelatedClassIds.length > 0 && selectedRelatedClassIds.length < movableRelatedLessons.length
  }, [selectedRelatedClassIds.length, movableRelatedLessons.length])
  return <section className="attendance-panel">
    <div className="attendance-heading"><div><h2>{t('Calendário e frequência')}</h2><p>{group.weeklyLessons} {t(group.weeklyLessons === 1 ? 'aula semanal' : 'aulas semanais')} · {sessions.length} {t('de')} {group.weeklyLessons * 48} {t('aulas planejadas')}{group.startDate ? ` · ${t('início')} ${new Date(`${group.startDate}T12:00:00`).toLocaleDateString(locale)}` : ''}{plannedEndDate ? ` · ${t('término estimado')} ${new Date(`${plannedEndDate}T12:00:00`).toLocaleDateString(locale)}` : ''}</p></div>{sessions.length ? <label className="field-label">{t('Aula do calendário')}<select value={date} onChange={(event) => setDate(event.target.value)}>{sessions.map((session) => <option key={session.id} value={session.date}>{t('Aula')} {session.lessonNumber ?? '—'} · {new Date(`${session.date}T12:00:00`).toLocaleDateString(locale)}{session.holidayAdjusted ? ` · ${t('ajustada por feriado')}` : ''}</option>)}</select></label> : <label className="field-label">{t('Data da aula')}<input type="date" value={date} max={today} onChange={(event) => setDate(event.target.value)} /></label>}</div>
    <div className="attendance-history"><strong>{t('Próximas aulas')}</strong>{upcomingLessons.length ? upcomingLessons.map((session) => <button key={session.id} className={session.date === date ? 'active' : ''} onClick={() => setDate(session.date)}>{t('Aula')} {session.lessonNumber} · {new Date(`${session.date}T12:00:00`).toLocaleDateString(locale)}</button>) : <span>{t('Nenhuma aula futura planejada.')}</span>}</div>
    {activeSession?.lessonNumber && activeSession.date >= today && !Object.keys(activeSession.attendance).length && <div className="reschedule-row">
      {editingReschedule ? <>
        <label className="field-label">{t('Nova data da aula')}<input type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder={locale === 'pt-BR' ? 'DD/MM/AAAA' : 'MM/DD/YYYY'} value={newLessonDate} onChange={(event) => setNewLessonDate(formatPartialDateInput(event.target.value))} aria-describedby="reschedule-date-format" required /><small id="reschedule-date-format" className="form-description">{t('Informe a data no formato indicado.')}</small></label>
        {currentReschedulePreview && <p className="reschedule-notice" role="status"><strong>{t('A aula selecionada e as próximas serão adiadas seguindo os dias da turma.')}</strong>{currentReschedulePreview.shiftedSessions.length > 0 && <span> {currentReschedulePreview.shiftedSessions.slice(0, 3).map((item) => `${t('Aula')} ${item.lessonNumber}: ${new Date(`${item.date}T12:00:00`).toLocaleDateString(locale)}`).join(' · ')}{currentReschedulePreview.shiftedSessions.length > 3 ? ` · ${t('e as demais aulas seguintes')}` : ''}</span>}</p>}
        {currentDestinationBlocked && <p className="reschedule-notice error" role="alert">{t('A aula que já está nesta data tem frequência registrada e não pode ser deslocada.')}</p>}
        {currentSequenceBlocked && <p className="reschedule-notice error" role="alert">{t('Há frequência registrada em uma das aulas seguintes; o calendário não pode ser deslocado a partir desta aula.')}</p>}
        {relatedLessons.length > 0 && <div className="reschedule-other-classes">
          <p>{t('Selecione as turmas que serão reagendadas para a mesma data.')}</p>
          <label><input ref={selectOtherClassesRef} type="checkbox" checked={allRelatedSelected} disabled={!parsedNewLessonDate || parsedNewLessonDate < today || parsedNewLessonDate <= activeSession.date || movableRelatedLessons.length === 0} onChange={(event) => setSelectedOtherClassIds(event.currentTarget.checked ? movableRelatedLessons.map((item) => item.group.id) : [])} /><span>{t('Adiar também nas outras turmas deste professor')} ({movableRelatedLessons.length})</span></label>
          {relatedLessons.map(({ group: otherGroup, blockedReason }) => <label key={otherGroup.id}><input type="checkbox" checked={selectedOtherClassIds.includes(otherGroup.id) && !blockedReason} disabled={Boolean(blockedReason) || !parsedNewLessonDate || parsedNewLessonDate < today || parsedNewLessonDate <= activeSession.date} onChange={(event) => { const checked = event.currentTarget.checked; setSelectedOtherClassIds((current) => checked ? [...new Set([...current, otherGroup.id])] : current.filter((id) => id !== otherGroup.id)) }} /><span>{otherGroup.name}<br /><small>{blockedReason ? t(blockedReason) : new Date(`${activeSession.date}T12:00:00`).toLocaleDateString(locale)}</small></span></label>)}
        </div>}
        <button className="button button-dark" disabled={!parsedNewLessonDate || parsedNewLessonDate < today || parsedNewLessonDate <= activeSession.date || currentDestinationBlocked || currentSequenceBlocked} onClick={() => { if (!parsedNewLessonDate) return; void onReschedule(activeSession.id, parsedNewLessonDate, selectedRelatedClassIds).then((movedDate) => { if (movedDate) { setDate(movedDate); setEditingReschedule(false); setSelectedOtherClassIds([]) } }) }}>{t('Salvar nova data')}</button>
        <button className="button button-outline" onClick={() => { setEditingReschedule(false); setSelectedOtherClassIds([]) }}>{t('Cancelar')}</button>
      </> : <button className="button button-light" onClick={() => setEditingReschedule(true)}>{t('Alterar data desta aula')}</button>}
    </div>}
    {students.length === 0 ? <div className="empty-state"><Users size={24} /><p>{t('Cadastre alunos para começar a registrar frequência.')}</p></div> : <>
      <div className="attendance-totals" aria-live="polite"><span>{markedPresent} {t('presentes')}</span><span>{markedAbsent} {t('faltas')}</span><span>{students.length - markedPresent - markedAbsent} {t('sem registro')}</span></div>
      {!activeSession && <p className="attendance-empty-date">{t('Não há aula cadastrada nesta data.')}</p>}
      <div className="attendance-student-list">{students.map((student, index) => {
        const status = activeSession?.attendance[student.id] ?? ''
        const endedBeforeLesson = student.enrollmentStatus === 'encerrado' && student.endedAt && activeSession && activeSession.date > student.endedAt
        const disabled = !activeSession || date > today || Boolean(endedBeforeLesson)
        return <div className="attendance-student" key={student.id}><div className="attendance-student-name"><span className={`student-avatar avatar-${index % 4}`}>{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{student.name}</strong><small>{t('Chamada')} {student.callNumber || '—'}{student.enrollmentStatus === 'encerrado' ? ` · ${t('Matrícula encerrada')}` : ''}</small></span></div><div className="attendance-actions" aria-label={`${t('Frequência de')} ${student.name}`}><button type="button" className={status === 'presente' ? 'attendance-choice present selected' : 'attendance-choice present'} aria-pressed={status === 'presente'} aria-label={`${t('Marcar')} ${student.name} ${t('como presente')}`} disabled={disabled} onClick={() => void onSave(date, student.id, status === 'presente' ? '' : 'presente')}><Check size={15} /><span>{t('Presente')}</span></button><button type="button" className={status === 'falta' ? 'attendance-choice absent selected' : 'attendance-choice absent'} aria-pressed={status === 'falta'} aria-label={`${t('Marcar')} ${student.name} ${t('como falta')}`} disabled={disabled} onClick={() => void onSave(date, student.id, status === 'falta' ? '' : 'falta')}><X size={15} /><span>{t('Falta')}</span></button></div><div className="attendance-student-summary"><span>{group.attendanceSessions.filter((session) => session.attendance[student.id] === 'presente').length} {t('presenças')}</span><span>{group.attendanceSessions.filter((session) => session.attendance[student.id] === 'falta').length} {t('faltas')}</span></div></div>
      })}</div>
    </>}
    <p className="attendance-note">{t('O calendário gera 48 aulas por dia semanal selecionado. Feriados nacionais são pulados e a aula correspondente passa para a semana seguinte; pontos facultativos não alteram o calendário. Alterar a data de uma aula futura não muda as datas das próximas aulas.')}</p>
  </section>
}

function StudentRow({ student, index, average, onEdit, onDelete, onProfile }: { student: Student; index: number; average: number | null; onEdit: () => void; onDelete: () => void; onProfile: () => void }) { const { t } = useLocale(); const ended = student.enrollmentStatus === 'encerrado'; return <div className={`student-row ${ended ? 'student-enrollment-ended' : ''}`}><button className="student-row-main" onClick={onProfile}><span className={`student-avatar avatar-${index % 4}`}>{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{student.name}</strong><small>{t('Matrícula')} {student.id.slice(0, 8).toUpperCase()} · {t('Chamada')} {student.callNumber || '—'}{ended ? ` · ${t('Encerrada')}` : ''}</small></span><span className="student-avg">{t('Média geral')} <strong>{averageText(average)}</strong></span></button><div className="student-row-tools"><button onClick={onEdit}><Settings2 size={16} /> {t('Editar')}</button>{!ended && <button onClick={onDelete}><Trash2 size={16} /> {t('Encerrar matrícula')}</button>}</div></div> }

function StudentProfile({ student, group, passingGrade, isManagement, onEdit, onDelete, onSaveEdit }: { student: Student; group: ClassGroup; passingGrade: number; isManagement: boolean; onEdit: () => void; onDelete: () => void; onSaveEdit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  const { t } = useLocale()
  const [editing, setEditing] = useState(false); const average = courseAverage(student, group.modules)
  if (editing) return <form className="form-stack" onSubmit={(event) => { onSaveEdit(event); setEditing(false) }}><Field label="Nome completo" name="name" defaultValue={student.name} uppercase /><Field label="Número de chamada (opcional)" name="callNumber" defaultValue={student.callNumber} /><FormActions onCancel={() => setEditing(false)} save="Salvar alterações" /></form>
  return <div className="profile">
    <div className="profile-summary"><span className="profile-avatar">{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><h3>{student.name}</h3><p>{group.name} · {t('Chamada')} {student.callNumber || '—'}</p><p>{t('Cadastro permanente')}: {student.profileId ?? student.id}</p>{student.enrollmentStatus === 'encerrado' && <p>{t('Matrícula encerrada')}{student.endedAt ? ` · ${new Date(`${student.endedAt}T12:00:00`).toLocaleDateString(getCurrentLocale())}` : ''}</p>}</div><div className="profile-average"><span>{t('MÉDIA GERAL')}</span><strong>{averageText(average)}</strong><small className={`result-badge ${performance(average, passingGrade).toLowerCase().replace('ã', 'a')}`}>{t(performance(average, passingGrade))}</small></div></div>
    <StudentDocuments profileId={student.profileId ?? student.id} isManagement={isManagement} />
    {isManagement && <StudentPortalCredentialManager profileId={student.profileId ?? student.id} />}
    <div className="profile-modules"><h4>{t('Histórico por módulo')}</h4>{group.modules.length === 0 ? <p className="form-description">{t('Esta turma ainda não possui módulos.')}</p> : group.modules.map((module) => { const grade = moduleAverage(module.model, student.scores[module.id]); const scores = student.scores[module.id] ?? emptyScores(); const details = module.model === 'prova-trabalhos' ? [`${t('Prova')}: ${averageText(scores.prova ?? null)}`, ...scores.trabalhos.map((value, i) => `${t('Trab.')} ${i + 1}: ${averageText(value ?? null)}`)] : module.model === 'projeto' ? [`${t('Projeto')}: ${averageText(scores.projeto ?? null)}`] : module.model === 'nota-unica' ? [`${t('Nota')}: ${averageText(scores.notaUnica ?? null)}`] : module.model === 'office' ? [`Word: ${averageText(scores.word ?? null)}`, `Excel: ${averageText(scores.excel ?? null)}`, `PowerPoint: ${averageText(scores.powerpoint ?? null)}`] : [`${t('Teórica')}: ${averageText(scores.teorica ?? null)}`, `${t('Prática')}: ${averageText(scores.pratica ?? null)}`]; return <div className="profile-module" key={module.id}><div><strong>{module.name}</strong><small>{t(modelLabels[module.model])} · {t(module.status === 'concluido' ? 'Concluído' : 'Pendente')}</small><p>{details.join('  /  ')}</p></div><div><strong>{averageText(grade)}</strong><small className={`result-badge ${performance(grade, passingGrade).toLowerCase().replace('ã', 'a')}`}>{t(performance(grade, passingGrade))}</small></div></div> })}</div>
    <div className="profile-actions"><button className="button button-light" onClick={() => { setEditing(true); onEdit() }}><Settings2 size={15} /> {t('Editar aluno')}</button>{student.enrollmentStatus !== 'encerrado' && <button className="button button-outline" onClick={onDelete}><Trash2 size={15} /> {t('Encerrar matrícula')}</button>}</div>
  </div>
}

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) { const { t } = useLocale(); return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className={wide ? 'modal-panel modal-panel-wide' : 'modal-panel'} role="dialog" aria-modal="true" aria-label={t(title)}><div className="modal-head"><h2>{t(title)}</h2><button aria-label={t('Fechar')} onClick={onClose}><X size={19} /></button></div>{children}</section></div> }
function Field({ label, name, placeholder, defaultValue, uppercase = false }: { label: string; name: string; placeholder?: string; defaultValue?: string; uppercase?: boolean }) { const { t, locale } = useLocale(); return <label className="field-label">{t(label)}<input name={name} placeholder={placeholder ? t(placeholder) : undefined} defaultValue={uppercase ? defaultValue?.toLocaleUpperCase(locale) : defaultValue} autoFocus={!defaultValue} onChange={uppercase ? (event) => { event.currentTarget.value = event.currentTarget.value.toLocaleUpperCase(locale) } : undefined} /></label> }
function FormError({ error }: { error: string }) { const { t } = useLocale(); return <div className="form-error">{t(error)}</div> }
function FormActions({ onCancel, save }: { onCancel: () => void; save: string }) { const { t } = useLocale(); return <div className="form-actions"><button className="button button-outline" type="button" onClick={onCancel}>{t('Cancelar')}</button><button className="button button-dark" type="submit">{t(save)}</button></div> }
