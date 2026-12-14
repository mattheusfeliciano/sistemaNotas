import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'

type AuthContextValue = { user: User; signOut: () => Promise<void> }
const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider = AuthContext.Provider

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth precisa ser usado dentro de AuthProvider.')
  return context
}
