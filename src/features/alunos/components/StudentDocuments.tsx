import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Download, FileText, Trash2, Upload } from 'lucide-react'
import LoadingSpinner from '../../../components/feedback/LoadingSpinner'
import ConfirmDialog from '../../../components/overlays/ConfirmDialog'
import { useLocale } from '../../../contexts/LocaleContext'
import type { StudentDocument } from '../../../types'
import { createStudentDocumentDownload, deleteStudentDocument, listStudentDocuments, uploadStudentDocument } from '../services/studentDocumentService'

type StudentDocumentsProps = { profileId: string; isManagement: boolean }

export default function StudentDocuments({ profileId, isManagement }: StudentDocumentsProps) {
  const { t, locale } = useLocale()
  const [documents, setDocuments] = useState<StudentDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<StudentDocument | null>(null)

  async function loadDocuments() {
    setLoading(true)
    try {
      setDocuments(await listStudentDocuments(profileId))
      setError('')
    } catch {
      setError(t('Não foi possível carregar os documentos deste aluno.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadDocuments() }, [profileId])

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const title = String(form.get('title') ?? '')
    const documentType = String(form.get('documentType') ?? '') as StudentDocument['documentType']
    const selectedFile = form.get('file')
    if (!(selectedFile instanceof File) || !selectedFile.size) { setError(t('Selecione um arquivo PDF.')); return }
    setBusy(true)
    setError('')
    try {
      await uploadStudentDocument(profileId, title, documentType, selectedFile)
      formElement.reset()
      await loadDocuments()
    } catch {
      setError(t('Não foi possível enviar o documento. Confira o PDF e tente novamente.'))
    } finally {
      setBusy(false)
    }
  }

  async function download(document: StudentDocument) {
    setError('')
    try {
      const url = await createStudentDocumentDownload(document)
      const link = window.document.createElement('a')
      link.href = url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
    } catch {
      setError(t('Não foi possível gerar um link seguro para o documento.'))
    }
  }

  async function removeDocument() {
    if (!pendingDelete) return
    setBusy(true)
    setError('')
    try {
      await deleteStudentDocument(pendingDelete)
      setDocuments((current) => current.filter((document) => document.id !== pendingDelete.id))
    } catch {
      setError(t('Não foi possível remover o documento. Tente novamente.'))
    } finally {
      setBusy(false)
      setPendingDelete(null)
    }
  }

  return <section className="student-documents">
    <div className="student-documents-heading"><div><h4>{t('Documentos e certificados')}</h4><p>{t('Arquivos privados em PDF, disponíveis somente para a equipe autorizada.')}</p></div></div>
    {isManagement && <form className="student-document-form" onSubmit={(event) => void upload(event)}>
      <label className="field-label">{t('Título do documento')}<input name="title" maxLength={120} placeholder={t('Ex.: Certificado de conclusão')} required /></label>
      <label className="field-label">{t('Tipo de documento')}<select name="documentType" defaultValue="certificado"><option value="certificado">{t('Certificado')}</option><option value="documento">{t('Documento')}</option></select></label>
      <label className="field-label">{t('Arquivo PDF')}<input name="file" type="file" accept="application/pdf,.pdf" required /></label>
      <p className="form-description">{t('PDF de até 10 MB. Os arquivos ficam privados no armazenamento da escola.')}</p>
      <button className="button button-dark" type="submit" disabled={busy}>{busy ? <><LoadingSpinner size="small" />{t('Enviando…')}</> : <><Upload size={15} />{t('Enviar documento')}</>}</button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading ? <p className="form-description student-documents-state"><LoadingSpinner size="small" /> {t('Carregando documentos…')}</p>
      : documents.length === 0 ? <p className="form-description student-documents-state">{t('Nenhum documento cadastrado.')}</p>
      : <ul className="student-document-list">{documents.map((document) => <li key={document.id}><FileText size={17} /><span><strong>{document.title}</strong><small>{t(document.documentType === 'certificado' ? 'Certificado' : 'Documento')} · {document.fileName} · {new Date(document.createdAt).toLocaleDateString(locale)}</small></span><button type="button" aria-label={t('Baixar documento')} title={t('Baixar documento')} onClick={() => void download(document)}><Download size={16} /></button>{isManagement && <button type="button" aria-label={t('Excluir documento')} title={t('Excluir documento')} disabled={busy} onClick={() => setPendingDelete(document)}><Trash2 size={16} /></button>}</li>)}</ul>}
    {pendingDelete && <ConfirmDialog title="Excluir documento?" description={t('Excluir este arquivo privado do cadastro do aluno?')} confirmLabel="Excluir documento" onCancel={() => setPendingDelete(null)} onConfirm={removeDocument} />}
  </section>
}
