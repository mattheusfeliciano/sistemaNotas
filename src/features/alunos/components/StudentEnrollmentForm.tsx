import { useState } from 'react'
import type { FormEvent } from 'react'
import type { CatalogItem } from '../../../types'
import { useLocale } from '../../../contexts/LocaleContext'

type StudentEnrollmentFormProps = {
  profiles: CatalogItem[]
  error: string
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export default function StudentEnrollmentForm({ profiles, error, onCancel, onSubmit }: StudentEnrollmentFormProps) {
  const { t, locale } = useLocale()
  const [profileId, setProfileId] = useState('')
  const selectedProfile = profiles.find((profile) => profile.id === profileId)

  return <form onSubmit={onSubmit} className="form-stack">
    <label className="field-label">{t('Cadastro permanente')}<select name="studentProfileId" value={profileId} onChange={(event) => setProfileId(event.target.value)}><option value="">{t('Cadastrar novo aluno')}</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label>
    {selectedProfile
      ? <><label className="field-label">{t('Nome completo')}<input value={selectedProfile.name} readOnly /><input type="hidden" name="name" value={selectedProfile.name} /></label></>
      : <label className="field-label">{t('Nome completo')}<input name="name" placeholder={t('Ex.: Maria Oliveira Santos')} autoFocus required maxLength={160} onChange={(event) => { event.currentTarget.value = event.currentTarget.value.toLocaleUpperCase(locale) }} /></label>}
    <label className="field-label">{t('Número de chamada (opcional)')}<input name="callNumber" placeholder={t('Ex.: 12')} maxLength={32} /></label>
    {error && <p className="form-error" role="alert">{t(error)}</p>}
    <div className="form-actions"><button className="button button-outline" type="button" onClick={onCancel}>{t('Cancelar')}</button><button className="button button-dark" type="submit">{t('Cadastrar aluno')}</button></div>
  </form>
}
