import { useEffect, useMemo, useState } from 'react'
import { RefreshCw, UsersRound } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import type { CatalogItem } from '../../../types'
import { useLocale } from '../../../contexts/LocaleContext'
import {
  listSchoolStaff,
  setSchoolStaffRole,
  setSchoolStaffStatus,
  setSchoolTeacherAccount,
} from '../services/staffService'
import type { SchoolStaffMember } from '../services/staffService'

type StaffManagementProps = { teachers: CatalogItem[]; currentUserId: string }
type StaffField = 'role' | 'status' | 'teacher'

export default function StaffManagement({ teachers, currentUserId }: StaffManagementProps) {
  const { t } = useLocale()
  const [members, setMembers] = useState<SchoolStaffMember[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingError, setLoadingError] = useState(false)
  const [savingId, setSavingId] = useState('')
  const [feedback, setFeedback] = useState('')
  const [actionError, setActionError] = useState('')

  async function loadMembers() {
    setLoading(true)
    setLoadingError(false)
    try {
      setMembers(await listSchoolStaff())
    } catch {
      setLoadingError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadMembers() }, [])

  const assignedTeacherIds = useMemo(() => new Set(members.flatMap((member) => member.teacher_catalog_id ? [member.teacher_catalog_id] : [])), [members])

  async function updateMember(member: SchoolStaffMember, field: StaffField, value: string) {
    if (savingId) return
    setSavingId(member.user_id)
    setActionError('')
    setFeedback('')
    try {
      if (field === 'role') await setSchoolStaffRole(member.user_id, value as SchoolStaffMember['staff_role'])
      if (field === 'status') await setSchoolStaffStatus(member.user_id, value as SchoolStaffMember['staff_status'])
      if (field === 'teacher') {
        if (value) await setSchoolTeacherAccount(value, member.user_id)
        else if (member.teacher_catalog_id) await setSchoolTeacherAccount(member.teacher_catalog_id, null)
      }
      setFeedback(t('Acesso da equipe atualizado.'))
      if (member.user_id === currentUserId && field !== 'teacher') {
        window.location.reload()
        return
      }
      await loadMembers()
    } catch {
      setActionError(t('Não foi possível salvar. Verifique o papel, o status e os vínculos da equipe.'))
      await loadMembers()
    } finally {
      setSavingId('')
    }
  }

  return <section className="settings-section staff-management">
    <div className="settings-section-heading"><h3>{t('Equipe da escola')}</h3><p>{t('Aprove contas, defina papéis e associe professores às turmas.')}</p></div>
    <div className="staff-management-summary"><UsersRound size={17} /><span>{members.length} {t(members.length === 1 ? 'conta cadastrada' : 'contas cadastradas')}</span><button type="button" className="button button-outline" onClick={() => void loadMembers()} disabled={loading}><RefreshCw size={14} />{t('Atualizar')}</button></div>
    {loading && <p className="form-description staff-state"><LoadingSpinner size="small" /> {t('Carregando contas…')}</p>}
    {loadingError && <div className="staff-state"><p className="form-error" role="alert">{t('Não foi possível carregar a equipe. Verifique a migration de gestão e tente novamente.')}</p><button type="button" className="button button-light" onClick={() => void loadMembers()}>{t('Tentar novamente')}</button></div>}
    {!loading && !loadingError && members.length === 0 && <p className="form-description staff-state">{t('Ainda não há contas cadastradas.')}</p>}
    {feedback && <p className="settings-success" role="status">{feedback}</p>}
    {actionError && <p className="form-error" role="alert">{actionError}</p>}
    <div className="staff-member-list">{members.map((member) => {
      const busy = savingId === member.user_id
      const availableTeachers = teachers.filter((teacher) => !assignedTeacherIds.has(teacher.id) || teacher.id === member.teacher_catalog_id)
      return <article className="staff-member" key={member.user_id}>
        <div className="staff-member-heading"><div><strong>{member.email}</strong>{member.user_id === currentUserId && <span className="staff-self-label">{t('Sua conta')}</span>}</div><span className={`staff-status-badge ${member.staff_status}`}>{t(member.staff_status === 'ativo' ? 'Ativo' : member.staff_status === 'pendente' ? 'Pendente' : 'Bloqueado')}</span></div>
        <div className="staff-member-controls">
          <label className="field-label">{t('Perfil')}<select aria-label={`${t('Perfil de')} ${member.email}`} value={member.staff_role} disabled={busy} onChange={(event) => void updateMember(member, 'role', event.target.value)}><option value="professor">{t('Professor')}</option><option value="gestao">{t('Gestão')}</option></select></label>
          <label className="field-label">{t('Acesso')}<select aria-label={`${t('Acesso de')} ${member.email}`} value={member.staff_status} disabled={busy} onChange={(event) => void updateMember(member, 'status', event.target.value)}><option value="pendente">{t('Pendente')}</option><option value="ativo">{t('Ativo')}</option><option value="bloqueado">{t('Bloqueado')}</option></select></label>
          {member.staff_role === 'professor' && member.staff_status === 'ativo' && <label className="field-label">{t('Professor do catálogo')}<select aria-label={`${t('Vínculo de professor para')} ${member.email}`} value={member.teacher_catalog_id ?? ''} disabled={busy} onChange={(event) => void updateMember(member, 'teacher', event.target.value)}><option value="">{t('Sem vínculo')}</option>{availableTeachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>}
          {busy && <span className="staff-saving"><LoadingSpinner size="small" />{t('Salvando…')}</span>}
        </div>
        {member.staff_role === 'professor' && member.staff_status === 'ativo' && !teachers.length && <p className="form-description">{t('Cadastre o nome do professor em Configurações → Preferências para vincular as turmas.')}</p>}
      </article>
    })}</div>
  </section>
}
