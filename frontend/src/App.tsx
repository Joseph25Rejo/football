import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { LoadingState } from './components/States'

const AIAssistantPage = lazy(() => import('./pages/AIAssistantPage').then((module) => ({ default: module.AIAssistantPage })))
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })))
const PlayersPage = lazy(() => import('./pages/PlayersPage').then((module) => ({ default: module.PlayersPage })))
const PlayerProfilePage = lazy(() => import('./pages/PlayerProfilePage').then((module) => ({ default: module.PlayerProfilePage })))
const PlayerComparisonPage = lazy(() => import('./pages/PlayerComparisonPage').then((module) => ({ default: module.PlayerComparisonPage })))
const TeamsPage = lazy(() => import('./pages/TeamsPage').then((module) => ({ default: module.TeamsPage })))
const TeamProfilePage = lazy(() => import('./pages/TeamProfilePage').then((module) => ({ default: module.TeamProfilePage })))
const MatchesPage = lazy(() => import('./pages/MatchesPage').then((module) => ({ default: module.MatchesPage })))
const MatchDetailPage = lazy(() => import('./pages/MatchDetailPage').then((module) => ({ default: module.MatchDetailPage })))
const ScoutingWorkspacePage = lazy(() => import('./pages/ScoutingWorkspacePage').then((module) => ({ default: module.ScoutingWorkspacePage })))

function NotFoundPage() {
  return (
    <section className="not-found">
      <h1>Page not found</h1>
      <p>This route is not part of the scouting workspace.</p>
      <Link className="button button-primary" to="/">Return to overview</Link>
    </section>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Suspense fallback={<LoadingState />}><AIAssistantPage /></Suspense>} />
          <Route path="overview" element={<Suspense fallback={<LoadingState />}><OverviewPage /></Suspense>} />
          <Route path="players" element={<Suspense fallback={<LoadingState />}><PlayersPage /></Suspense>} />
          <Route path="players/:playerId" element={<Suspense fallback={<LoadingState />}><PlayerProfilePage /></Suspense>} />
          <Route path="compare" element={<Suspense fallback={<LoadingState />}><PlayerComparisonPage /></Suspense>} />
          <Route path="teams" element={<Suspense fallback={<LoadingState />}><TeamsPage /></Suspense>} />
          <Route path="teams/:teamId" element={<Suspense fallback={<LoadingState />}><TeamProfilePage /></Suspense>} />
          <Route path="matches" element={<Suspense fallback={<LoadingState />}><MatchesPage /></Suspense>} />
          <Route path="matches/:matchId" element={<Suspense fallback={<LoadingState />}><MatchDetailPage /></Suspense>} />
          <Route path="workspace" element={<Suspense fallback={<LoadingState />}><ScoutingWorkspacePage /></Suspense>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
