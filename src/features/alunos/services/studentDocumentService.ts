import { supabase } from '../../../lib/supabase'
import type { StudentDocument } from '../../../types'

const bucket = 'student-documents'
const maxFileSize = 10 * 1024 * 1024

function client() {
  if (!supabase) throw new Error('Supabase não foi configurado.')
  return supabase
}

function mapDocument(row: { id: string; student_profile_id: string; title: string; document_type: 'certificado' | 'documento'; file_name: string; file_path: string; file_size: number; created_at: string }): StudentDocument {
  return { id: row.id, studentProfileId: row.student_profile_id, title: row.title, documentType: row.document_type, fileName: row.file_name, filePath: row.file_path, fileSize: row.file_size, createdAt: row.created_at }
}

export async function listStudentDocuments(profileId: string): Promise<StudentDocument[]> {
  const { data, error } = await client().from('student_documents').select('id, student_profile_id, title, document_type, file_name, file_path, file_size, created_at').eq('student_profile_id', profileId).order('created_at', { ascending: false })
  if (error) throw error
  return data.map(mapDocument)
}

export async function uploadStudentDocument(profileId: string, title: string, documentType: StudentDocument['documentType'], file: File) {
  const normalizedTitle = title.trim()
  if (!normalizedTitle || normalizedTitle.length > 120) throw new Error('invalid-title')
  if (!['certificado', 'documento'].includes(documentType)) throw new Error('invalid-document-type')
  if (file.type !== 'application/pdf' || file.size < 1 || file.size > maxFileSize || file.name.length > 160) throw new Error('invalid-file')
  const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
  if (signature !== '%PDF-') throw new Error('invalid-pdf')

  const path = profileId + '/' + crypto.randomUUID() + '.pdf'
  const storage = client().storage.from(bucket)
  const { error: uploadError } = await storage.upload(path, file, { contentType: 'application/pdf', upsert: false })
  if (uploadError) throw uploadError

  const { error: insertError } = await client().from('student_documents').insert({
    student_profile_id: profileId,
    title: normalizedTitle,
    document_type: documentType,
    file_name: file.name,
    file_path: path,
    file_size: file.size,
  })
  if (insertError) {
    await storage.remove([path])
    throw insertError
  }
}

export async function createStudentDocumentDownload(document: StudentDocument): Promise<string> {
  const { data, error } = await client().storage.from(bucket).createSignedUrl(document.filePath, 60, { download: document.fileName })
  if (error) throw error
  return data.signedUrl
}

export async function deleteStudentDocument(document: StudentDocument) {
  const { error: rowError } = await client().from('student_documents').delete().eq('id', document.id)
  if (rowError) throw rowError
  const { error: fileError } = await client().storage.from(bucket).remove([document.filePath])
  if (fileError) throw fileError
}
