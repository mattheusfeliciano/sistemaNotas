import { supabase } from '../../../lib/supabase'

export async function updateCurrentPassword(currentPassword: string, newPassword: string): Promise<void> {
  if (!supabase) throw new Error('auth-not-configured')
  const { error } = await supabase.auth.updateUser({ password: newPassword, current_password: currentPassword })
  if (error) throw error
}
