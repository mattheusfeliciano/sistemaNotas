import { supabase } from '../../../lib/supabase'

export type SchoolStaffMember = {
  user_id: string
  email: string
  staff_role: 'gestao' | 'professor'
  staff_status: 'pendente' | 'ativo' | 'bloqueado'
  teacher_catalog_id: string | null
  teacher_name: string | null
}

function client() {
  if (!supabase) throw new Error('Supabase não foi configurado.')
  return supabase
}

export async function listSchoolStaff(): Promise<SchoolStaffMember[]> {
  const { data, error } = await client().rpc('list_school_staff')
  if (error) throw error
  return data as SchoolStaffMember[]
}

export async function setSchoolStaffRole(userId: string, role: SchoolStaffMember['staff_role']) {
  const { error } = await client().rpc('set_school_staff_role', { target_user_id: userId, new_role: role })
  if (error) throw error
}

export async function setSchoolStaffStatus(userId: string, status: SchoolStaffMember['staff_status']) {
  const { error } = await client().rpc('set_school_staff_status', { target_user_id: userId, new_status: status })
  if (error) throw error
}

export async function setSchoolTeacherAccount(teacherId: string, userId: string | null) {
  const { error } = await client().rpc('set_school_teacher_account', { target_teacher_id: teacherId, target_user_id: userId })
  if (error) throw error
}
