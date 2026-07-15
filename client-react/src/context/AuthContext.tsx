import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { checkBalance, login as apiLogin } from '../api/banking'
import { ApiError } from '../api/client'

type AuthStatus = 'loading' | 'authed' | 'guest'

interface AuthState {
  status: AuthStatus
  customerName: string | null
  /** Latest known balance (also refreshed by the dashboard / after transfers). */
  balance: number | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  /** Re-checks the session against the backend (used on app load + after 401). */
  refresh: () => Promise<void>
  setBalance: (n: number) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [customerName, setCustomerName] = useState<string | null>(null)
  const [balance, setBalanceState] = useState<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      const info = await checkBalance()
      setCustomerName(info.customerName)
      setBalanceState(info.balance)
      setStatus('authed')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStatus('guest')
        setCustomerName(null)
        setBalanceState(null)
      } else {
        // Network/other error: treat as guest so the app doesn't hang on loading.
        setStatus('guest')
      }
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(
    async (email: string, password: string) => {
      const name = await apiLogin(email, password)
      setCustomerName(name)
      setStatus('authed')
      // Pull balance right after login so the dashboard has it immediately.
      try {
        const info = await checkBalance()
        setBalanceState(info.balance)
      } catch {
        /* dashboard will retry */
      }
    },
    [],
  )

  const logout = useCallback(() => {
    // JWT cookie is HTTP-only; clearing client-side is best-effort. There's no
    // /logout endpoint, so we just drop local state and let the cookie expire.
    document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;'
    setStatus('guest')
    setCustomerName(null)
    setBalanceState(null)
  }, [])

  const setBalance = useCallback((n: number) => setBalanceState(n), [])

  const value = useMemo<AuthState>(
    () => ({ status, customerName, balance, login, logout, refresh, setBalance }),
    [status, customerName, balance, login, logout, refresh, setBalance],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
