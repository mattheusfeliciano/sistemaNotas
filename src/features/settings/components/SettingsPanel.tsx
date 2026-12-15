import { useState } from 'react'
import type { FormEvent } from 'react'
import { Globe2, LockKeyhole, SlidersHorizontal, Trash2, UsersRound } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import type { CatalogItem } from '../../../types'
import { useLocale } from '../../../contexts/LocaleContext'
import { updateCurrentPassword } from '../../auth/services/authService'
import StaffManagement from '../../management/components/StaffManagement'

type CatalogKind = 'courses' | 'teachers'

type SettingsPanelProps = {
  email: string
  passingGrade: number
  courses: CatalogItem[]
  teachers: CatalogItem[]
  error: string
  isManagement: boolean
  currentUserId: string
  onSavePassingGrade: (grade: number) => Promise<boolean>
  onAddCatalog: (kind: CatalogKind, name: string) => Promise<void>
  onRemoveCatalog: (kind: CatalogKind, id: string) => Promise<void>
  onClose: () => void
}

type Section = 'language' | 'security' | 'preferences' | 'team'

export default function SettingsPanel({ email, passingGrade, courses, teachers, error, isManagement, currentUserId, onSavePassingGrade, onAddCatalog, onRemoveCatalog, onClose }: SettingsPanelProps) {
  const { locale, setLocale, t } = useLocale()
  const [section, setSection] = useState<Section>(isManagement ? 'team' : 'language')
  const [passwordError, setPasswordError] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [savingGrade, setSavingGrade] = useState(false)

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const currentPassword = String(form.get('currentPassword') ?? '')
    const newPassword = String(form.get('newPassword') ?? '')
    const confirmation = String(form.get('confirmPassword') ?? '')
    setPasswordError('')
    setPasswordMessage('')
    if (newPassword.length < 8 || newPassword.length > 128) { setPasswordError(t('A nova senha deve ter entre 8 e 128 caracteres.')); return }
    if (newPassword !== confirmation) { setPasswordError(t('A confirmação não corresponde à nova senha.')); return }
    if (currentPassword === newPassword) { setPasswordError(t('A nova senha deve ser diferente da senha atual.')); return }

    setChangingPassword(true)
    try {
      await updateCurrentPassword(currentPassword, newPassword)
      formElement.reset()
      setPasswordMessage(t('Senha alterada com sucesso.'))
    } catch {
      setPasswordError(t('Não foi possível alterar a senha. Confira a senha atual e tente novamente.'))
    } finally {
      setChangingPassword(false)
    }
  }

  async function saveGrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const grade = Number(new FormData(event.currentTarget).get('passingGrade'))
    if (!Number.isFinite(grade) || grade < 0 || grade > 10) return
    setSavingGrade(true)
    try { await onSavePassingGrade(grade) } finally { setSavingGrade(false) }
  }

  function addCatalogForm(kind: CatalogKind, title: string, placeholder: string) {
    return <form className="catalog-add" onSubmit={(event) => {
      event.preventDefault()
      const form = event.currentTarget
      const input = form.elements.namedItem('catalogName') as HTMLInputElement
      void onAddCatalog(kind, input.value)
      form.reset()
    }}><label className="field-label">{t(title)}<input name="catalogName" maxLength={160} placeholder={t(placeholder)} required /></label><button className="button button-light" type="submit">{t('Adicionar')}</button></form>
  }

  function catalogList(items: CatalogItem[], kind: CatalogKind) {
    return <div className="catalog-list">{items.map((item) => <div key={item.id}><span>{item.name}</span>{(kind === 'courses' || isManagement) && <button type="button" aria-label={`${t(kind === 'courses' ? 'Excluir curso' : 'Excluir professor')} ${item.name}`} onClick={() => void onRemoveCatalog(kind, item.id)}><Trash2 size={14} /></button>}</div>)}{items.length === 0 && <p className="form-description">{t(kind === 'courses' ? 'Nenhum curso cadastrado.' : 'Nenhum professor cadastrado.')}</p>}</div>
  }

  return <div className="settings-layout">
    <nav className="settings-nav" aria-label={t('Seções de configurações')}>
      <button type="button" className={section === 'language' ? 'active' : ''} onClick={() => setSection('language')}><Globe2 size={17} />{t('Idioma e região')}</button>
      <button type="button" className={section === 'security' ? 'active' : ''} onClick={() => setSection('security')}><LockKeyhole size={17} />{t('Segurança da conta')}</button>
      <button type="button" className={section === 'preferences' ? 'active' : ''} onClick={() => setSection('preferences')}><SlidersHorizontal size={17} />{t('Preferências')}</button>
      {isManagement && <button type="button" className={section === 'team' ? 'active' : ''} onClick={() => setSection('team')}><UsersRound size={17} />{t('Equipe da escola')}</button>}
    </nav>

    <div className="settings-content">
      {section === 'language' && <section className="settings-section"><div className="settings-section-heading"><h3>{t('Idioma e região')}</h3><p>{t('Escolha o idioma e os formatos usados na interface.')}</p></div><div className="language-options">
        <button type="button" className={locale === 'pt-BR' ? 'language-option active' : 'language-option'} aria-pressed={locale === 'pt-BR'} onClick={() => setLocale('pt-BR')}><span className="language-option-flag" aria-hidden="true">🇧🇷</span><span><strong>Português (Brasil)</strong><small>{t('Data DD/MM/AAAA · 24 horas · vírgula decimal')}</small></span><span className="language-option-code">PT-BR</span></button>
        <button type="button" className={locale === 'en-US' ? 'language-option active' : 'language-option'} aria-pressed={locale === 'en-US'} onClick={() => setLocale('en-US')}><span className="language-option-flag" aria-hidden="true">🇺🇸</span><span><strong>English (United States)</strong><small>{t('Date MM/DD/YYYY · 12-hour time · decimal point')}</small></span><span className="language-option-code">EN-US</span></button>
      </div><p className="settings-inline-note" role="status">{t('A preferência de idioma fica salva neste navegador.')}</p></section>}

      {section === 'security' && <section className="settings-section"><div className="settings-section-heading"><h3>{t('Segurança da conta')}</h3><p>{t('Gerencie o acesso da sua conta.')}</p></div><label className="field-label">{t('E-mail da conta')}<input value={email} readOnly /></label><form className="password-form" onSubmit={(event) => void changePassword(event)}><h4>{t('Alterar senha')}</h4><p className="form-description">{t('Informe sua senha atual e escolha uma nova senha com pelo menos 8 caracteres.')}</p><label className="field-label">{t('Senha atual')}<input name="currentPassword" type="password" autoComplete="current-password" minLength={1} maxLength={128} required /></label><label className="field-label">{t('Nova senha')}<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label><label className="field-label">{t('Confirmar nova senha')}<input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>{passwordError && <p className="form-error" role="alert">{passwordError}</p>}{passwordMessage && <p className="settings-success" role="status">{passwordMessage}</p>}<button className="button button-dark" type="submit" disabled={changingPassword}>{changingPassword ? <><LoadingSpinner size="small" />{t('Alterando senha…')}</> : t('Atualizar senha')}</button></form></section>}

      {section === 'preferences' && <section className="settings-section"><div className="settings-section-heading"><h3>{t('Preferências')}</h3><p>{t('A nota mínima é usada para classificar os resultados individuais como aprovados.')}</p></div><form className="form-stack settings-grade-form" onSubmit={(event) => void saveGrade(event)}><label className="field-label">{t('Nota mínima para aprovação')}<input name="passingGrade" type="number" min="0" max="10" step="0.1" defaultValue={passingGrade} /></label><button className="button button-dark" type="submit" disabled={savingGrade}>{savingGrade ? <><LoadingSpinner size="small" />{t('Salvando…')}</> : t('Salvar preferências')}</button></form><div className="settings-catalog-grid"><section className="catalog-section"><h3>{t('Cursos')}</h3>{addCatalogForm('courses', 'Adicionar curso', 'Ex.: Design de interfaces')}{catalogList(courses, 'courses')}</section><section className="catalog-section"><h3>{t('Professores')}</h3>{isManagement ? addCatalogForm('teachers', 'Adicionar professor', 'Nome do professor') : <p className="form-description">{t('Somente a gestão pode cadastrar ou remover professores.')}</p>}{catalogList(teachers, 'teachers')}</section></div>{error && <p className="form-error" role="alert">{t(error)}</p>}</section>}

      {section === 'team' && isManagement && <StaffManagement teachers={teachers} currentUserId={currentUserId} />}

      <div className="settings-footer"><button type="button" className="button button-outline" onClick={onClose}>{t('Fechar')}</button></div>
    </div>
  </div>
}
