import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ExternalLink, Link2, Trash2 } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import ConfirmDialog from '../../../components/overlays/ConfirmDialog'
import { useLocale } from '../../../contexts/LocaleContext'
import type { ModuleMaterial } from '../../../types'

type ModuleMaterialsManagerProps = { materials: ModuleMaterial[]; onSave: (materials: ModuleMaterial[]) => Promise<boolean> }

function isGoogleDriveUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && ['drive.google.com', 'docs.google.com'].includes(url.hostname.toLowerCase()) && !url.username && !url.password
  } catch {
    return false
  }
}

export default function ModuleMaterialsManager({ materials: initialMaterials, onSave }: ModuleMaterialsManagerProps) {
  const { t } = useLocale()
  const [materials, setMaterials] = useState(initialMaterials)
  const [pendingRemoval, setPendingRemoval] = useState<ModuleMaterial | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => setMaterials(initialMaterials), [initialMaterials])

  async function addMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const title = String(values.get('title') ?? '').trim()
    const driveUrl = String(values.get('driveUrl') ?? '').trim()
    if (!title || title.length > 120 || !isGoogleDriveUrl(driveUrl) || driveUrl.length > 2048) { setError(t('Informe um título e um link HTTPS válido do Google Drive.')); return }
    if (materials.some((material) => material.driveUrl === driveUrl)) { setError(t('Este link já foi adicionado ao módulo.')); return }
    const next = [...materials, { id: crypto.randomUUID(), title, driveUrl }]
    setBusy(true)
    setError('')
    try {
      if (await onSave(next)) { setMaterials(next); form.reset() }
      else setError(t('Não foi possível salvar o material. Tente novamente.'))
    } catch {
      setError(t('Não foi possível salvar o material. Tente novamente.'))
    } finally {
      setBusy(false)
    }
  }

  async function removeMaterial() {
    if (!pendingRemoval) return
    const next = materials.filter((material) => material.id !== pendingRemoval.id)
    setBusy(true)
    setError('')
    try {
      if (await onSave(next)) setMaterials(next)
      else setError(t('Não foi possível remover o material. Tente novamente.'))
    } catch {
      setError(t('Não foi possível remover o material. Tente novamente.'))
    } finally {
      setBusy(false)
      setPendingRemoval(null)
    }
  }

  return <section className="module-materials-manager">
    <div className="settings-section-heading"><h3>{t('Materiais do módulo')}</h3><p>{t('Adicione links do Google Drive compartilhados com os alunos. O Ponto não altera as permissões de compartilhamento do Drive.')}</p></div>
    <form className="form-stack" onSubmit={(event) => void addMaterial(event)}>
      <label className="field-label">{t('Título do material')}<input name="title" maxLength={120} placeholder={t('Ex.: Apostila do módulo')} required /></label>
      <label className="field-label">{t('Link do Google Drive')}<input name="driveUrl" type="url" inputMode="url" maxLength={2048} placeholder="https://drive.google.com/..." required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-dark" type="submit" disabled={busy}>{busy ? <><LoadingSpinner size="small" />{t('Salvando…')}</> : <><Link2 size={15} />{t('Adicionar link')}</>}</button>
    </form>
    {materials.length === 0 ? <p className="form-description module-materials-empty">{t('Ainda não há materiais neste módulo.')}</p> : <ul className="module-material-list">{materials.map((material) => <li key={material.id}><Link2 size={16} /><span><strong>{material.title}</strong><small>{material.driveUrl}</small></span><a href={material.driveUrl} target="_blank" rel="noopener noreferrer" aria-label={t('Abrir material em nova aba')} title={t('Abrir material em nova aba')}><ExternalLink size={16} /></a><button type="button" disabled={busy} aria-label={t('Remover material')} title={t('Remover material')} onClick={() => setPendingRemoval(material)}><Trash2 size={16} /></button></li>)}</ul>}
    {pendingRemoval && <ConfirmDialog title={t('Remover material?')} description={t('Remover este link do módulo?')} confirmLabel={t('Remover material')} onCancel={() => setPendingRemoval(null)} onConfirm={removeMaterial} />}
  </section>
}
