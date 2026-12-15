import { useState } from 'react'
import { Copy, KeyRound, ShieldOff } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import ConfirmDialog from '../../../components/overlays/ConfirmDialog'
import { useLocale } from '../../../contexts/LocaleContext'
import { issueStudentPortalCredential, revokeStudentPortalCredential } from '../services/studentPortalService'

type StudentPortalCredentialManagerProps = { profileId: string }
type PendingAction = 'issue' | 'revoke' | null
const formatAccessCode = (code: string) => code.match(/.{1,5}/g)?.join('-') ?? code

export default function StudentPortalCredentialManager({ profileId }: StudentPortalCredentialManagerProps) {
  const { t } = useLocale()
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [credential, setCredential] = useState<{ code: string; pin: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function runAction() {
    if (!pendingAction) return
    setBusy(true)
    setError('')
    setCredential(null)
    try {
      if (pendingAction === 'issue') setCredential(await issueStudentPortalCredential(profileId))
      else await revokeStudentPortalCredential(profileId)
    } catch (caughtError) {
      setError(caughtError instanceof Error ? t(caughtError.message) : t('Não foi possível atualizar o acesso do aluno. Confira as migrations e tente novamente.'))
    } finally {
      setBusy(false)
      setPendingAction(null)
    }
  }

  async function copyCredential() {
    if (!credential) return
    try {
      await navigator.clipboard.writeText(`${t('Código')}: ${formatAccessCode(credential.code)}\n${t('PIN')}: ${credential.pin}`)
      setCopied(true)
    } catch {
      setError(t('Não foi possível copiar. Anote os dados exibidos com segurança.'))
    }
  }

  return <section className="student-portal-credentials">
    <div><h4>{t('Acesso do aluno')}</h4><p>{t('Gere um código e PIN para a consulta privada de notas e materiais.')}</p></div>
    <div className="student-portal-actions"><button className="button button-light" type="button" disabled={busy} onClick={() => { setCredential(null); setCopied(false); setPendingAction('issue') }}><KeyRound size={15} />{t('Gerar ou trocar código')}</button><button className="button button-outline" type="button" disabled={busy} onClick={() => setPendingAction('revoke')}><ShieldOff size={15} />{t('Revogar acesso')}</button></div>
    {busy && <p className="form-description"><LoadingSpinner size="small" /> {t('Salvando…')}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {credential && <div className="student-portal-secret" role="status"><strong>{t('Anote e entregue estes dados ao aluno. Eles só aparecem agora.')}</strong><p>{t('Código')}: <code>{formatAccessCode(credential.code)}</code></p><p>{t('PIN')}: <code>{credential.pin}</code></p><button className="button button-light" type="button" onClick={() => void copyCredential()}><Copy size={15} />{t(copied ? 'Copiado' : 'Copiar código e PIN')}</button></div>}
    {pendingAction && <ConfirmDialog title={t(pendingAction === 'issue' ? 'Gerar novo acesso?' : 'Revogar acesso?')} description={t(pendingAction === 'issue' ? 'Um novo código substituirá imediatamente o anterior. O novo PIN será exibido uma única vez.' : 'O aluno deixará de conseguir consultar notas e materiais até que a gestão gere outro código.')} confirmLabel={t(pendingAction === 'issue' ? 'Gerar código' : 'Revogar acesso')} onCancel={() => setPendingAction(null)} onConfirm={runAction} />}
  </section>
}
