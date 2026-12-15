import { supabase } from '../../../lib/supabase'
import type { Module, Scores } from '../../../types'

export type StudentPortalModule = Module & { scores: Scores }
export type StudentPortalEnrollment = { className: string; course: string; status: 'ativo' | 'encerrado'; endedAt: string | null; modules: StudentPortalModule[] }
export type StudentPortalData = { studentName: string; enrollments: StudentPortalEnrollment[] }

function client() {
  if (!supabase) throw new Error('Supabase não foi configurado.')
  return supabase
}

async function invoke<T>(body: Record<string, string>): Promise<T> {
  const { data, error } = await client().functions.invoke('student-portal', { body })
  if (error) {
    const context = 'context' in error ? error.context : null
    if (context instanceof Response) {
      const responseBody: unknown = await context.clone().json().catch(() => null)
      if (responseBody && typeof responseBody === 'object' && 'error' in responseBody && typeof responseBody.error === 'string') {
        throw new Error(responseBody.error.slice(0, 240))
      }
    }
    throw new Error('Não foi possível conectar ao serviço do portal. Tente novamente.')
  }
  if (!data || typeof data !== 'object') throw new Error('Resposta inválida.')
  if (typeof data.error === 'string') throw new Error(data.error)
  return data as T
}

export async function consultStudentPortal(code: string, pin: string) {
  const result = await invoke<{ data: StudentPortalData }>({ action: 'consult', code: code.trim().toUpperCase(), pin })
  return result.data
}

export async function issueStudentPortalCredential(studentProfileId: string) {
  return invoke<{ code: string; pin: string }>({ action: 'issue', studentProfileId })
}

export async function revokeStudentPortalCredential(studentProfileId: string) {
  await invoke<{ ok: true }>({ action: 'revoke', studentProfileId })
}
