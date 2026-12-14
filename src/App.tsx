import { useMemo, useRef, useState, useEffect } from 'react'
import { ArrowLeft, BookOpen, Check, ChevronDown, Download, GraduationCap, LayoutDashboard, LogOut, Pencil, Plus, Search, Settings2, Trash2, Upload, Users, X } from 'lucide-react'
import type { AppData, ClassGroup, Model, Module, Scores, Student } from './types'
import { loadWorkspace, persistWorkspaceDiff } from './services/database'
import { useAuth } from './features/auth/AuthContext'
import { courseAverage, moduleAverage, performance, validScore } from './utils/grades'

const modelLabels: Record<Model, string> = { 'prova-trabalhos': 'Prova + trabalhos', projeto: 'Projeto final', 'teorica-pratica': 'Teórica + prática' }
const uid = () => crypto.randomUUID()
const emptyScores = (): Scores => ({ trabalhos: [] })
const averageText = (n: number | null) => n === null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })

export default function App() {
  const { user, signOut } = useAuth()
  const [data, setData] = useState<AppData>({ classes: [], passingGrade: 7, demo: false, schemaVersion: 2 })
  const dataRef = useRef(data)
  const writeQueue = useRef(Promise.resolve())
  const [loadingData, setLoadingData] = useState(true)
  const [workspaceError, setWorkspaceError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'notas' | 'alunos'>('notas')
  const [modal, setModal] = useState<'class' | 'student' | 'module' | 'settings' | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [sort, setSort] = useState<'name' | 'call'>('name')
  const selected = data.classes.find((group) => group.id === selectedId) ?? null
  const notify = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 2600) }
  useEffect(() => {
    let active = true
    setLoadingData(true)
    loadWorkspace().then((workspace) => { if (active) { dataRef.current = workspace; setData(workspace); setWorkspaceError(false); setError('') } }).catch(() => { if (active) setWorkspaceError(true) }).finally(() => { if (active) setLoadingData(false) })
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
    event.preventDefault(); const form = new FormData(event.currentTarget); const name = String(form.get('name') ?? '').trim(); const course = String(form.get('course') ?? '').trim()
    if (!name || !course) { setError('Preencha o nome da turma e o curso.'); return }
    const saved = editingId ? await update({ ...data, classes: data.classes.map((group) => group.id === editingId ? { ...group, name, course } : group) }) : await update({ ...data, demo: false, classes: [...data.classes, { id: uid(), name, course, students: [], modules: [] }] })
    if (!saved) return
    setModal(null); setEditingId(null); setError(''); notify(editingId ? 'Turma atualizada.' : 'Turma criada.')
  }
  async function saveStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    const form = new FormData(event.currentTarget); const name = String(form.get('name') ?? '').trim(); const callNumber = String(form.get('callNumber') ?? '').trim()
    if (!name) { setError('Informe o nome completo do aluno.'); return }
    const students = editingId ? selected.students.map((student) => student.id === editingId ? { ...student, name, callNumber } : student) : [...selected.students, { id: uid(), name, callNumber, scores: {} }]
    if (!await mutateClass(selected.id, (group) => ({ ...group, students }))) return
    setModal(null); setEditingId(null); setError(''); notify(editingId ? 'Aluno atualizado.' : 'Aluno cadastrado.')
  }
  async function saveModule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return
    const form = new FormData(event.currentTarget); const name = String(form.get('name') ?? '').trim(); const model = String(form.get('model')) as Model; const status = String(form.get('status')) as Module['status']
    if (!name || !['prova-trabalhos', 'projeto', 'teorica-pratica'].includes(model)) { setError('Informe um nome e um modelo válidos.'); return }
    const existing = selected.modules.find((module) => module.id === editingId)
    const module: Module = { id: existing?.id ?? uid(), name, order: existing?.order ?? selected.modules.length + 1, model, status }
    if (!await mutateClass(selected.id, (group) => ({ ...group, modules: editingId ? group.modules.map((item) => item.id === editingId ? module : item) : [...group.modules, module].sort((a, b) => a.order - b.order) }))) return
    setModal(null); setEditingId(null); setError(''); notify(editingId ? 'Módulo atualizado.' : 'Módulo criado.')
  }
  async function saveScores(student: Student, module: Module, scores: Scores): Promise<boolean> {
    const currentClass = dataRef.current.classes.find((group) => group.id === selectedId)
    if (!currentClass?.students.some((item) => item.id === student.id)) return false
    return mutateClass(currentClass.id, (group) => ({ ...group, students: group.students.map((item) => item.id === student.id ? { ...item, scores: { ...item.scores, [module.id]: scores } } : item) }))
  }
  async function removeStudent(student: Student) {
    if (!selected || !window.confirm(`Excluir ${student.name} e todo o seu histórico de notas?`)) return
    if (await mutateClass(selected.id, (group) => ({ ...group, students: group.students.filter((item) => item.id !== student.id) }))) notify('Aluno excluído.')
  }
  async function removeModule(module: Module) {
    if (!selected || !window.confirm(`Excluir o módulo “${module.name}” e todas as notas registradas?`)) return
    if (await mutateClass(selected.id, (group) => ({ ...group, modules: group.modules.filter((item) => item.id !== module.id), students: group.students.map((student) => { const scores = { ...student.scores }; delete scores[module.id]; return { ...student, scores } }) }))) notify('Módulo excluído.')
  }
  async function removeClass(group: ClassGroup) {
    if (!window.confirm(`Excluir “${group.name}”, os alunos e todos os registros?`)) return
    if (!await update({ ...data, classes: data.classes.filter((item) => item.id !== group.id) })) return
    if (selectedId === group.id) setSelectedId(null); notify('Turma excluída.')
  }
  function exportBackup(scope?: ClassGroup) {
    const payload = scope ? { schemaVersion: data.schemaVersion, passingGrade: data.passingGrade, classes: [scope] } : data
    download(`${scope ? safeName(scope.name) : 'backup-ponto'}.json`, JSON.stringify(payload, null, 2), 'application/json')
  }
  function download(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
  }
  function exportCsv(group: ClassGroup) {
    const headers = ['Aluno', 'Chamada', ...group.modules.flatMap((module) => module.model === 'prova-trabalhos' ? [`${module.name} - Prova`, ...[0, 1, 2].map((i) => `${module.name} - Trabalho ${i + 1}`), `${module.name} - Média`] : module.model === 'projeto' ? [`${module.name} - Projeto`, `${module.name} - Média`] : [`${module.name} - Teórica`, `${module.name} - Prática`, `${module.name} - Média`]), 'Média geral']
    const rows = group.students.map((student) => [student.name, student.callNumber ?? '', ...group.modules.flatMap((module) => { const scores = student.scores[module.id] ?? emptyScores(); const fields = module.model === 'prova-trabalhos' ? [scores.prova, ...[0, 1, 2].map((i) => scores.trabalhos[i])] : module.model === 'projeto' ? [scores.projeto] : [scores.teorica, scores.pratica]; return [...fields, moduleAverage(module.model, scores)] }), courseAverage(student, group.modules)])
    const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n')
    download(`${safeName(group.name)}-notas.csv`, csv, 'text/csv;charset=utf-8')
  }
  function restoreBackup(file?: File) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => { try { const parsed: unknown = JSON.parse(String(reader.result)); if (!isAppData(parsed)) throw new Error('invalid'); const incoming = normalizeBackupIds(parsed); const current = dataRef.current; const merged = new Map(current.classes.map((group) => [group.id, group])); incoming.classes.forEach((group) => merged.set(group.id, group)); if (await update({ ...current, classes: [...merged.values()], passingGrade: Number.isFinite(incoming.passingGrade) && incoming.passingGrade >= 0 && incoming.passingGrade <= 10 ? incoming.passingGrade : current.passingGrade, demo: false })) { notify('Backup restaurado. Turmas com o mesmo identificador foram atualizadas.'); setError('') } } catch { setError('O arquivo não é um backup válido do Ponto.') } }
    reader.onerror = () => setError('Não foi possível ler o arquivo selecionado.'); reader.readAsText(file)
  }
  function startEdit(kind: 'class' | 'student' | 'module', id: string) { setEditingId(id); setModal(kind); setError('') }

  if (loadingData) return <div className="auth-screen"><div className="auth-loading">Carregando suas turmas…</div></div>
  if (workspaceError) return <main className="auth-screen"><section className="auth-card"><p className="auth-eyebrow">NÃO FOI POSSÍVEL CONECTAR</p><h1>Seus dados não carregaram.</h1><p className="auth-copy">Verifique sua conexão e tente novamente. Nenhum dado foi alterado.</p><button className="button button-dark auth-submit" onClick={() => window.location.reload()}>Tentar novamente</button></section></main>

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-icon"><GraduationCap size={21} strokeWidth={2.6} /></div><div><strong>ponto<span>.</span></strong><small>PAINEL DO PROFESSOR</small></div></div><div className="side-label">ESPAÇO DE TRABALHO</div><button className={`nav-link ${!selected ? 'active' : ''}`} onClick={() => setSelectedId(null)}><LayoutDashboard size={18} /> Minhas turmas <span className="nav-count">{data.classes.length}</span></button>{selected && <div className="side-current"><div className="side-label">TURMA ABERTA</div><p>{selected.name}</p><span>{selected.course}</span></div>}<div className="sidebar-bottom"><button className="nav-link" onClick={() => { setModal('settings'); setEditingId(null) }}><Settings2 size={18} /> Preferências</button><p>Feito para dar espaço ao que importa: ensinar.</p></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb">Painel <span>/</span> {selected ? selected.name : 'Minhas turmas'}</div><div className="topbar-right"><span className="sync-status">{saving ? 'Salvando…' : 'Salvo'}</span><div className="avatar">{(user.email?.[0] ?? 'P').toUpperCase()}</div><span className="user-email">{user.email}</span><button className="signout-button" onClick={() => void signOut()} aria-label="Sair"><LogOut size={16} /></button></div></header>
    {selected ? <section className="content class-view"><button className="back-button" onClick={() => { setSelectedId(null); setQuery('') }}><ArrowLeft size={16} /> Todas as turmas</button><div className="class-heading"><div><div className="eyebrow">SUA TURMA</div><h1>{selected.name}</h1><p>{selected.course} <span className="dot-sep">·</span> {selected.students.length} {selected.students.length === 1 ? 'aluno' : 'alunos'}</p></div><div className="heading-actions"><button className="button button-outline" onClick={() => exportBackup(selected)}><Download size={16} /> JSON</button><button className="button button-outline" onClick={() => exportCsv(selected)}><Download size={16} /> CSV</button><button className="button button-dark" onClick={() => { setEditingId(null); setError(''); setModal('student') }}><Plus size={17} /> Novo aluno</button></div></div>
      <div className="class-stats"><div className="stat-card"><span>ALUNOS</span><strong>{selected.students.length}</strong><Users size={20} /></div><div className="stat-card"><span>MÓDULOS</span><strong>{selected.modules.length}</strong><BookOpen size={20} /></div><div className="stat-card"><span>MÉDIA DA TURMA</span><strong>{averageText(classAverage(selected))}</strong><span className="stat-unit">/ 10</span></div><div className="stat-card yellow"><span>NOTA MÍNIMA</span><strong>{data.passingGrade.toLocaleString('pt-BR')}</strong><span className="stat-unit">para aprovação</span></div></div>
      <div className="toolbar"><div className="tabs"><button className={tab === 'notas' ? 'tab active' : 'tab'} onClick={() => setTab('notas')}>Lançamento de notas</button><button className={tab === 'alunos' ? 'tab active' : 'tab'} onClick={() => setTab('alunos')}>Alunos <span>{selected.students.length}</span></button></div><div className="toolbar-actions"><label className="search-box"><Search size={16} /><input aria-label="Pesquisar aluno" placeholder="Buscar aluno..." value={query} onChange={(event) => setQuery(event.target.value)} /></label><button className="button button-light" onClick={() => setSort((current) => current === 'name' ? 'call' : 'name')}><ChevronDown size={16} /> {sort === 'name' ? 'A–Z' : 'Chamada'}</button></div></div>
      {tab === 'notas' ? <div className="grade-content">{selected.modules.length === 0 ? <div className="empty-modules"><div className="empty-icon"><BookOpen /></div><h2>Comece criando seu primeiro módulo</h2><p>Organize as avaliações da turma e lance notas em poucos cliques.</p><button className="button button-dark" onClick={() => { setEditingId(null); setError(''); setModal('module') }}><Plus size={17} /> Criar primeiro módulo</button></div> : <>{selected.modules.map((module) => <ModuleTable key={module.id} module={module} students={filteredStudents} passingGrade={data.passingGrade} onSave={(student, scores) => saveScores(student, module, scores)} onToggle={() => mutateClass(selected.id, (group) => ({ ...group, modules: group.modules.map((item) => item.id === module.id ? { ...item, status: item.status === 'concluido' ? 'andamento' : 'concluido' } : item) }))} onEditModule={() => startEdit('module', module.id)} onDelete={() => removeModule(module)} onProfile={(student) => { setEditingId(student.id); setModal('student') }} />)}<button className="add-module" onClick={() => { setEditingId(null); setError(''); setModal('module') }}><Plus size={16} /> Adicionar módulo</button></>}</div> : <div className="student-list">{filteredStudents.length === 0 ? <div className="empty-state"><Users size={24} /><p>{query ? 'Nenhum aluno encontrado.' : 'Ainda não há alunos nesta turma.'}</p></div> : filteredStudents.map((student, index) => <StudentRow key={student.id} student={student} index={index} average={courseAverage(student, selected.modules)} onEdit={() => startEdit('student', student.id)} onDelete={() => removeStudent(student)} onProfile={() => { setEditingId(student.id); setModal('student') }} />)}</div>}
      <footer className="class-footer"><span>As alterações são salvas automaticamente neste navegador.</span><button onClick={() => exportCsv(selected)}><Download size={14} /> Exportar planilha</button></footer>
    </section> : <Dashboard data={data} classAverage={classAverage} onOpen={(id) => { setSelectedId(id); setTab('notas') }} onAdd={() => { setEditingId(null); setError(''); setModal('class') }} onEdit={(id) => startEdit('class', id)} onDelete={removeClass} onRestore={restoreBackup} onExport={() => exportBackup()} />}
    </main>
    {modal && <Modal title={modal === 'class' ? (editingId ? 'Editar turma' : 'Nova turma') : modal === 'student' ? (editingId ? (selected?.students.some((s) => s.id === editingId) ? 'Detalhes do aluno' : 'Novo aluno') : 'Novo aluno') : modal === 'module' ? (editingId ? 'Editar módulo' : 'Novo módulo') : 'Preferências'} onClose={() => { setModal(null); setEditingId(null); setError('') }}>
      {modal === 'class' && <form onSubmit={saveClass} className="form-stack"><Field label="Nome da turma" name="name" placeholder="Ex.: Turma de terça" defaultValue={data.classes.find((g) => g.id === editingId)?.name} /><Field label="Curso" name="course" placeholder="Ex.: Design de interfaces" defaultValue={data.classes.find((g) => g.id === editingId)?.course} /><FormError error={error} /><FormActions onCancel={() => setModal(null)} save={editingId ? 'Salvar alterações' : 'Criar turma'} /></form>}
      {modal === 'student' && selected && (() => { const student = selected.students.find((s) => s.id === editingId); return student ? <StudentProfile student={student} group={selected} passingGrade={data.passingGrade} onEdit={() => { setModal('student'); setEditingId(student.id) }} onSaveEdit={(event) => saveStudent(event)} onDelete={() => { removeStudent(student); setModal(null) }} /> : <form onSubmit={saveStudent} className="form-stack"><Field label="Nome completo" name="name" placeholder="Ex.: Maria Oliveira Santos" /><Field label="Número de chamada (opcional)" name="callNumber" placeholder="Ex.: 12" /><FormError error={error} /><FormActions onCancel={() => setModal(null)} save="Cadastrar aluno" /></form> })()}
      {modal === 'module' && <form onSubmit={saveModule} className="form-stack"><Field label="Nome do módulo" name="name" placeholder="Ex.: Fundamentos" defaultValue={selected?.modules.find((m) => m.id === editingId)?.name} /><label className="field-label">Modelo de avaliação<select name="model" defaultValue={selected?.modules.find((m) => m.id === editingId)?.model ?? 'prova-trabalhos'}>{Object.entries(modelLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label className="field-label">Situação<select name="status" defaultValue={selected?.modules.find((m) => m.id === editingId)?.status ?? 'andamento'}><option value="andamento">Em andamento</option><option value="concluido">Concluído</option></select></label><FormError error={error} /><FormActions onCancel={() => setModal(null)} save={editingId ? 'Salvar alterações' : 'Criar módulo'} /></form>}
      {modal === 'settings' && <form className="form-stack" onSubmit={async (event) => { event.preventDefault(); const grade = Number(new FormData(event.currentTarget).get('passingGrade')); if (!Number.isFinite(grade) || grade < 0 || grade > 10) { setError('A nota deve estar entre 0 e 10.'); return } if (await update({ ...dataRef.current, passingGrade: grade })) { setModal(null); notify('Preferências atualizadas.') } }}><p className="form-description">A nota mínima é usada para classificar os resultados individuais como aprovados.</p><label className="field-label">Nota mínima para aprovação<input name="passingGrade" type="number" min="0" max="10" step="0.1" defaultValue={data.passingGrade} /></label><div className="form-error">{error}</div><FormActions onCancel={() => setModal(null)} save="Salvar preferências" /></form>}
    </Modal>}
    {notice && <div className="toast success"><Check size={16} />{notice}</div>}{error && !modal && <div className="toast error"><X size={16} />{error}</div>}
  </div>
}

function safeName(name: string) { return name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-') }
function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== 'object' || !('classes' in value) || !Array.isArray(value.classes)) return false
  const classes = value.classes as unknown[]; const ids = new Set<string>(); const moduleIds = new Set<string>(); const studentIds = new Set<string>()
  return classes.every((entry) => {
    if (!entry || typeof entry !== 'object' || !('id' in entry) || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) || !('name' in entry) || typeof entry.name !== 'string' || !entry.name.trim() || !('course' in entry) || typeof entry.course !== 'string' || !entry.course.trim() || !('students' in entry) || !Array.isArray(entry.students) || !('modules' in entry) || !Array.isArray(entry.modules)) return false
    ids.add(entry.id)
    const group = entry as ClassGroup
    const currentModuleIds = new Set<string>()
    if (!group.modules.every((module) => {
      if (!module || typeof module.id !== 'string' || !module.id || moduleIds.has(module.id) || typeof module.name !== 'string' || !module.name.trim() || !Number.isInteger(module.order) || !['andamento', 'concluido'].includes(module.status) || !['prova-trabalhos', 'projeto', 'teorica-pratica'].includes(module.model)) return false
      moduleIds.add(module.id); currentModuleIds.add(module.id); return true
    })) return false
    return group.students.every((student) => {
      if (!student || typeof student.id !== 'string' || !student.id || studentIds.has(student.id) || typeof student.name !== 'string' || !student.name.trim() || !student.scores || typeof student.scores !== 'object') return false
      studentIds.add(student.id)
      return Object.entries(student.scores).every(([moduleId, scores]) => {
        if (!currentModuleIds.has(moduleId) || !scores || typeof scores !== 'object' || !Array.isArray(scores.trabalhos) || scores.trabalhos.length > 3) return false
        const values = [scores.prova, scores.projeto, scores.teorica, scores.pratica, ...scores.trabalhos]
        return values.every((score) => score === undefined || (typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 10))
      })
    })
  })
}
function normalizeBackupIds(data: AppData): AppData {
  return { ...data, classes: data.classes.map((group) => {
    const classId = isUuid(group.id) ? group.id : uid()
    const moduleIdMap = new Map(group.modules.map((module) => [module.id, isUuid(module.id) ? module.id : uid()]))
    return {
      ...group,
      id: classId,
      modules: group.modules.map((module) => ({ ...module, id: moduleIdMap.get(module.id)! })),
      students: group.students.map((student) => ({
        ...student,
        id: isUuid(student.id) ? student.id : uid(),
        scores: Object.fromEntries(Object.entries(student.scores).map(([moduleId, scores]) => [moduleIdMap.get(moduleId)!, scores])),
      })),
    }
  }) }
}
function isUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function Dashboard({ data, classAverage, onOpen, onAdd, onEdit, onDelete, onRestore, onExport }: { data: AppData; classAverage: (group: ClassGroup) => number | null; onOpen: (id: string) => void; onAdd: () => void; onEdit: (id: string) => void; onDelete: (group: ClassGroup) => void; onRestore: (file?: File) => void; onExport: () => void }) {
  const totalStudents = data.classes.reduce((sum, group) => sum + group.students.length, 0)
  const grades = data.classes.map(classAverage).filter((grade): grade is number => grade !== null)
  const avg = grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null
  return <section className="content dashboard"><div className="dashboard-top"><div><div className="eyebrow">VISÃO GERAL</div><h1>Minhas turmas<span className="title-period">.</span></h1><p>Um espaço simples para acompanhar cada avanço.</p></div><button className="button button-dark" onClick={onAdd}><Plus size={18} /> Nova turma</button></div><div className="overview-cards"><div className="overview-card"><div className="overview-icon yellow-bg"><BookOpen size={19} /></div><div><span>TURMAS ATIVAS</span><strong>{data.classes.length.toString().padStart(2, '0')}</strong></div><span className="overview-note">neste período</span></div><div className="overview-card"><div className="overview-icon blue-bg"><Users size={19} /></div><div><span>TOTAL DE ALUNOS</span><strong>{totalStudents.toString().padStart(2, '0')}</strong></div><span className="overview-note">em todas as turmas</span></div><div className="overview-card"><div className="overview-icon green-bg"><GraduationCap size={19} /></div><div><span>MÉDIA GERAL</span><strong>{averageText(avg)}</strong></div><span className="overview-note">módulos concluídos</span></div></div><div className="section-heading"><div><h2>Suas turmas <span>{data.classes.length}</span></h2><p>Gerencie seus cursos e acompanhe os resultados.</p></div><div className="backup-actions"><button className="button button-light" onClick={onExport}><Download size={15} /> Backup JSON</button><label className="button button-light file-button"><Upload size={15} /> Restaurar<input type="file" accept="application/json,.json" onChange={(event) => { onRestore(event.target.files?.[0]); event.currentTarget.value = '' }} /></label></div></div>{data.classes.length === 0 ? <div className="empty-dashboard"><div className="empty-icon"><GraduationCap /></div><h2>Seu espaço de ensino começa aqui</h2><p>Crie uma turma para cadastrar alunos, organizar módulos e acompanhar notas em um só lugar.</p><button className="button button-dark" onClick={onAdd}><Plus size={17} /> Criar primeira turma</button></div> : <div className="class-grid">{data.classes.map((group, index) => { const avgClass = classAverage(group); const colors = ['card-yellow', 'card-blue', 'card-pink', 'card-green']; return <article className="class-card" key={group.id}><button className={`class-card-main ${colors[index % colors.length]}`} onClick={() => onOpen(group.id)}><div className="card-topline"><span className="course-label">CURSO</span><span className="card-arrow">↗</span></div><h3>{group.name}</h3><p>{group.course}</p><div className="card-bottom"><span><Users size={15} /> {group.students.length} {group.students.length === 1 ? 'aluno' : 'alunos'}</span><span><strong>{averageText(avgClass)}</strong> média</span></div></button><div className="card-tools"><span className="status-pill"><i /> {group.modules.length ? 'Em andamento' : 'Começar agora'}</span><div><button aria-label="Editar turma" onClick={() => onEdit(group.id)}><Settings2 size={16} /></button><button aria-label="Excluir turma" onClick={() => onDelete(group)}><Trash2 size={16} /></button></div></div></article> })}<button className="class-card add-class-card" onClick={onAdd}><span className="add-class-icon"><Plus size={21} /></span><strong>Adicionar turma</strong><span>Comece uma nova jornada de aprendizado.</span></button></div>}{data.demo && <div className="demo-note"><span>✦</span><p>Esta turma é um exemplo. Você pode editar, excluir ou criar as suas próprias turmas. Ao fazer qualquer alteração, os dados de demonstração saem do modo de exemplo.</p></div>}<div className="dashboard-footer"><span>✳</span> Seu progresso, organizado com cuidado.</div></section>
}

function ModuleTable({ module, students, passingGrade, onSave, onToggle, onEditModule, onDelete, onProfile }: { module: Module; students: Student[]; passingGrade: number; onSave: (student: Student, scores: Scores) => Promise<boolean>; onToggle: () => void; onEditModule: () => void; onDelete: () => void; onProfile: (student: Student) => void }) {
  const keys: { label: string; key: keyof Scores; index?: number }[] = module.model === 'prova-trabalhos' ? [{ label: 'Prova', key: 'prova' }, ...[0, 1, 2].map((index) => ({ label: `Trabalho ${index + 1}`, key: 'trabalhos' as keyof Scores, index }))] : module.model === 'projeto' ? [{ label: 'Projeto final', key: 'projeto' }] : [{ label: 'Teórica', key: 'teorica' }, { label: 'Prática', key: 'pratica' }]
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
      if (raw !== '' && validScore(raw) === undefined) { setDraftError('Use notas entre 0 e 10, com até duas casas decimais.'); return }
      const value = validScore(raw)
      if (item.key === 'trabalhos') nextScores.trabalhos[item.index ?? 0] = value
      else if (item.key === 'prova') nextScores.prova = value
      else if (item.key === 'projeto') nextScores.projeto = value
      else if (item.key === 'teorica') nextScores.teorica = value
      else if (item.key === 'pratica') nextScores.pratica = value
    }
    setSavingStudentId(student.id)
    if (await onSave(student, nextScores)) cancelEdit()
    setSavingStudentId(null)
  }
  return <section className="module-block"><div className="module-head"><div className="module-title"><span className="module-index">{String(module.order).padStart(2, '0')}</span><div><h2>{module.name}</h2><p>{modelLabels[module.model]} <span>·</span> {students.length} alunos</p></div></div><div className="module-tools"><span className={`module-status ${module.status}`}>{module.status === 'concluido' ? 'Concluído' : 'Em andamento'}</span><button title="Alternar situação" onClick={onToggle}><Check size={15} /></button><button title="Editar módulo" onClick={onEditModule}><Settings2 size={15} /></button><button title="Excluir módulo" onClick={onDelete}><Trash2 size={15} /></button></div></div>{students.length === 0 ? <div className="empty-table">Nenhum aluno encontrado para esta pesquisa.</div> : <div className="table-scroll"><table className="grade-table"><thead><tr><th className="student-th">ALUNO</th>{keys.map((item) => <th key={`${item.key}-${item.index ?? ''}`}>{item.label.toUpperCase()}</th>)}<th>MÉDIA</th><th>SITUAÇÃO</th><th>AÇÕES</th></tr></thead><tbody>{students.map((student, index) => { const scores = student.scores[module.id] ?? emptyScores(); const average = moduleAverage(module.model, scores); const result = performance(average, passingGrade); const isEditing = editingStudentId === student.id; const getValue = (key: keyof Scores, i?: number) => key === 'trabalhos' ? scores.trabalhos[i ?? 0] : scores[key] as number | undefined; return <tr key={student.id}><td className="student-cell"><button onClick={() => onProfile(student)}><span className={`student-avatar avatar-${index % 4}`}>{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{student.name}</strong><small>ID: {student.id.slice(0, 8).toUpperCase()} · Chamada {student.callNumber || '—'}</small></span></button></td>{keys.map((item) => <td key={`${item.key}-${item.index ?? ''}`}>{isEditing ? <input className="score-input" type="number" min="0" max="10" step="0.01" inputMode="decimal" aria-label={`${item.label} de ${student.name}`} value={draft[draftKey(item)] ?? ''} onChange={(event) => { setDraft((current) => ({ ...current, [draftKey(item)]: event.target.value })); setDraftError('') }} /> : <span className="score-display">{getValue(item.key, item.index) ?? '—'}</span>}</td>)}<td className="average-cell">{averageText(average)}</td><td><span className={`result-badge ${result.toLowerCase().replace('ã', 'a')}`}>{result}</span></td><td className="grade-row-actions">{isEditing ? <><button type="button" aria-label={`Salvar notas de ${student.name}`} title="Salvar notas" disabled={savingStudentId === student.id} onClick={() => void submitScores(student)}><Check size={15} /></button><button type="button" aria-label={`Cancelar edição das notas de ${student.name}`} title="Cancelar" onClick={cancelEdit}><X size={15} /></button>{draftError && <span className="form-error">{draftError}</span>}</> : <button type="button" aria-label={`Editar notas de ${student.name}`} title="Editar notas" onClick={() => beginEdit(student)}><Pencil size={14} /></button>}</td></tr> })}</tbody></table></div>}<div className="module-foot"><span><span className="required-dot" /> Notas entre 0 e 10. Campos em branco não entram na média.</span><button onClick={() => { if (module.status !== 'concluido') onToggle() }}>{module.status === 'concluido' ? <><Check size={14} /> Módulo concluído</> : <>Marcar como concluído <ChevronDown size={14} /></>}</button></div></section>
}

function StudentRow({ student, index, average, onEdit, onDelete, onProfile }: { student: Student; index: number; average: number | null; onEdit: () => void; onDelete: () => void; onProfile: () => void }) { return <div className="student-row"><button className="student-row-main" onClick={onProfile}><span className={`student-avatar avatar-${index % 4}`}>{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{student.name}</strong><small>ID: {student.id.slice(0, 8).toUpperCase()} · Chamada {student.callNumber || '—'}</small></span><span className="student-avg">Média geral <strong>{averageText(average)}</strong></span></button><div className="student-row-tools"><button onClick={onEdit}><Settings2 size={16} /> Editar</button><button onClick={onDelete}><Trash2 size={16} /> Excluir</button></div></div> }

function StudentProfile({ student, group, passingGrade, onEdit, onDelete, onSaveEdit }: { student: Student; group: ClassGroup; passingGrade: number; onEdit: () => void; onDelete: () => void; onSaveEdit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  const [editing, setEditing] = useState(false); const average = courseAverage(student, group.modules)
  if (editing) return <form className="form-stack" onSubmit={(event) => { onSaveEdit(event); setEditing(false) }}><Field label="Nome completo" name="name" defaultValue={student.name} /><Field label="Número de chamada (opcional)" name="callNumber" defaultValue={student.callNumber} /><FormActions onCancel={() => setEditing(false)} save="Salvar alterações" /></form>
  return <div className="profile"><div className="profile-summary"><span className="profile-avatar">{student.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><div><h3>{student.name}</h3><p>{group.name} · Chamada {student.callNumber || '—'}</p><p>ID automático: {student.id}</p></div><div className="profile-average"><span>MÉDIA GERAL</span><strong>{averageText(average)}</strong><small className={`result-badge ${performance(average, passingGrade).toLowerCase().replace('ã', 'a')}`}>{performance(average, passingGrade)}</small></div></div><div className="profile-modules"><h4>Histórico por módulo</h4>{group.modules.length === 0 ? <p className="form-description">Esta turma ainda não possui módulos.</p> : group.modules.map((module) => { const grade = moduleAverage(module.model, student.scores[module.id]); const scores = student.scores[module.id] ?? emptyScores(); const details = module.model === 'prova-trabalhos' ? [`Prova: ${averageText(scores.prova ?? null)}`, ...scores.trabalhos.map((value, i) => `Trab. ${i + 1}: ${averageText(value ?? null)}`)] : module.model === 'projeto' ? [`Projeto: ${averageText(scores.projeto ?? null)}`] : [`Teórica: ${averageText(scores.teorica ?? null)}`, `Prática: ${averageText(scores.pratica ?? null)}`]; return <div className="profile-module" key={module.id}><div><strong>{module.name}</strong><small>{modelLabels[module.model]} · {module.status === 'concluido' ? 'Concluído' : 'Pendente'}</small><p>{details.join('  /  ')}</p></div><div><strong>{averageText(grade)}</strong><small className={`result-badge ${performance(grade, passingGrade).toLowerCase().replace('ã', 'a')}`}>{performance(grade, passingGrade)}</small></div></div> })}</div><div className="profile-actions"><button className="button button-light" onClick={() => { setEditing(true); onEdit() }}><Settings2 size={15} /> Editar aluno</button><button className="button button-outline" onClick={onDelete}><Trash2 size={15} /> Excluir aluno</button></div></div>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) { return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-panel" role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><h2>{title}</h2><button aria-label="Fechar" onClick={onClose}><X size={19} /></button></div>{children}</section></div> }
function Field({ label, name, placeholder, defaultValue }: { label: string; name: string; placeholder?: string; defaultValue?: string }) { return <label className="field-label">{label}<input name={name} placeholder={placeholder} defaultValue={defaultValue} autoFocus={!defaultValue} /></label> }
function FormError({ error }: { error: string }) { return <div className="form-error">{error}</div> }
function FormActions({ onCancel, save }: { onCancel: () => void; save: string }) { return <div className="form-actions"><button className="button button-outline" type="button" onClick={onCancel}>Cancelar</button><button className="button button-dark" type="submit">{save}</button></div> }
