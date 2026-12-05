import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryProvider } from './QueryProvider'
import { NotFoundPage } from './NotFoundPage'
import { ComingSoonPage } from './ComingSoonPage'
import { AuthProvider, RequireAuth, RequireGuest } from './auth'
import { AppLayout } from './layout/AppLayout'
import { InviteLinkRoute } from './InviteLinkRoute'
import { MENU_ITEMS } from './layout/menu'
import { TimerCard } from '@/features/timer/TimerCard'

// Pages are loaded when first opened, so the first download stays small (P1-14: no chunk
// over Vite's 500 kB hint). The layout, the timer strip and the timer card stay in the main
// chunk: they are on every signed-in page.
const SignInPage = lazy(() =>
  import('@/features/auth/SignInPage').then((m) => ({ default: m.SignInPage })),
)
const SignUpPage = lazy(() =>
  import('@/features/auth/SignUpPage').then((m) => ({ default: m.SignUpPage })),
)
const HomePage = lazy(() =>
  import('@/features/home/HomePage').then((m) => ({ default: m.HomePage })),
)
// Home's "My rooms" card (P3-09, task 062): loaded with Home, under the same Suspense.
const MyRoomsCard = lazy(() =>
  import('@/features/rooms/MyRoomsCard').then((m) => ({ default: m.MyRoomsCard })),
)
const CoursesPage = lazy(() =>
  import('@/features/courses/CoursesPage').then((m) => ({ default: m.CoursesPage })),
)
const StatisticsPage = lazy(() =>
  import('@/features/statistics/StatisticsPage').then((m) => ({ default: m.StatisticsPage })),
)
const RoomsPage = lazy(() =>
  import('@/features/rooms/RoomsPage').then((m) => ({ default: m.RoomsPage })),
)
const RoomPage = lazy(() =>
  import('@/features/rooms/RoomPage').then((m) => ({ default: m.RoomPage })),
)
const InvitePage = lazy(() =>
  import('@/features/rooms/InvitePage').then((m) => ({ default: m.InvitePage })),
)
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)

// Routing is React Router in declarative mode; data loading stays in TanStack Query (ADR-0015).
// Every page needs a signed-in user except sign-in, sign-up and "not found" (P1-05), and
// /invite/<token>, which only moves the token out of the address bar (task 055, K12).
// Signed-in pages share the app layout: left menu and timer strip (P1-06).
export function App() {
  return (
    <QueryProvider>
      <AuthProvider>
        {/* Translation namespaces load lazily; Suspense waits for them (ADR-0010, ADR-0015). */}
        <Suspense fallback={null}>
          <BrowserRouter>
            <Routes>
              <Route path="/invite/:token" element={<InviteLinkRoute />} />
              <Route element={<RequireGuest />}>
                <Route path="/sign-in" element={<SignInPage />} />
                <Route path="/sign-up" element={<SignUpPage />} />
              </Route>
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  {/* Features do not import each other (ADR-0029), so Home gets the timer card here. */}
                  <Route path="/" element={<HomePage timerCard={<TimerCard />} roomsCard={<MyRoomsCard />} />} />
                  <Route path="/courses" element={<CoursesPage />} />
                  <Route path="/statistics" element={<StatisticsPage />} />
                  <Route path="/rooms" element={<RoomsPage />} />
                  <Route path="/rooms/:roomId" element={<RoomPage />} />
                  <Route path="/invite" element={<InvitePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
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
