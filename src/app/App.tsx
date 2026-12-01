import { Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryProvider } from './QueryProvider'
import { NotFoundPage } from './NotFoundPage'
import { AuthProvider, RequireAuth, RequireGuest } from './auth'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { HomePage } from '@/features/home/HomePage'

// Routing is React Router in declarative mode; data loading stays in TanStack Query (ADR-0015).
// Every page needs a signed-in user except sign-in, sign-up and "not found" (P1-05).
export function App() {
  return (
    <QueryProvider>
      <AuthProvider>
        {/* Translation namespaces load lazily; Suspense waits for them (ADR-0010, ADR-0015). */}
        <Suspense fallback={null}>
          <BrowserRouter>
            <Routes>
              <Route element={<RequireGuest />}>
                <Route path="/sign-in" element={<SignInPage />} />
                <Route path="/sign-up" element={<SignUpPage />} />
              </Route>
              <Route element={<RequireAuth />}>
                <Route path="/" element={<HomePage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </Suspense>
      </AuthProvider>
    </QueryProvider>
  )
}
