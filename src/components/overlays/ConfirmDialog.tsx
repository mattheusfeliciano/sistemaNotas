import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import LoadingSpinner from '../feedback/LoadingSpinner'
import { useLocale } from '../../contexts/LocaleContext'

type ConfirmDialogProps = {
  title: string
  description: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => Promise<void>
}

export default function ConfirmDialog({ title, description, confirmLabel, onCancel, onConfirm }: ConfirmDialogProps) {
  const { t } = useLocale()
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onCancel()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onCancel, submitting])

  async function confirm() {
    if (submitting) return
    setSubmitting(true)
    try {
      await onConfirm()
      onCancel()
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="modal-backdrop confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onCancel() }}>
    <section className="modal-panel confirm-panel" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description">
      <div className="confirm-heading"><span className="confirm-icon"><AlertTriangle size={19} /></span><div><h2 id="confirm-title">{t(title)}</h2><p id="confirm-description">{t(description)}</p></div></div>
      <div className="form-actions confirm-actions"><button className="button button-outline" type="button" disabled={submitting} onClick={onCancel}>{t('Cancelar')}</button><button className="button button-dark" type="button" disabled={submitting} onClick={() => void confirm()}>{submitting ? <><LoadingSpinner size="small" />{t('Excluindo…')}</> : t(confirmLabel)}</button></div>
    </section>
  </div>
}
