import { Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryProvider } from './QueryProvider'
import { NotFoundPage } from './NotFoundPage'
import { ComingSoonPage } from './ComingSoonPage'
import { AuthProvider, RequireAuth, RequireGuest } from './auth'
import { AppLayout } from './layout/AppLayout'
import { MENU_ITEMS } from './layout/menu'
import { SignInPage } from '@/features/auth/SignInPage'
import { SignUpPage } from '@/features/auth/SignUpPage'
import { CoursesPage } from '@/features/courses/CoursesPage'
import { HomePage } from '@/features/home/HomePage'

// Routing is React Router in declarative mode; data loading stays in TanStack Query (ADR-0015).
// Every page needs a signed-in user except sign-in, sign-up and "not found" (P1-05).
// Signed-in pages share the app layout: left menu and timer strip (P1-06).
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
                <Route element={<AppLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/courses" element={<CoursesPage />} />
                  {MENU_ITEMS.filter((item) => item.comingSoon).map((item) => (
                    <Route
                      key={item.key}
                      path={item.path}
                      element={<ComingSoonPage item={item.key} />}
                    />
                  ))}
                </Route>
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </Suspense>
      </AuthProvider>
    </QueryProvider>
  )
}
