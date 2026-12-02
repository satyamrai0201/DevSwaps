import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './components/ProtectedRoute';
import PublicOnlyRoute from './components/PublicOnlyRoute';
import { ThemeProvider } from './context/ThemeContext';
import BrandLogo from './components/BrandLogo';

// Pages
const LandingPage = lazy(() => import('./pages/LandingPage'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const SkillPassportPage = lazy(() => import('./pages/SkillPassportPage'));
const PublicPassportPage = lazy(() => import('./pages/PublicPassportPage'));
const FindMatchPage = lazy(() => import('./pages/FindMatchPage'));
const SessionsPage = lazy(() => import('./pages/SessionsPage'));
const MeetingRoomPage = lazy(() => import('./pages/MeetingRoomPage'));
const RecruiterSearchPage = lazy(() => import('./pages/RecruiterSearchPage'));
const HiringPipelinePage = lazy(() => import('./pages/HiringPipelinePage'));
const RecruiterProfilePage = lazy(() => import('./pages/RecruiterProfilePage'));
const ProfileSettingsPage = lazy(() => import('./pages/ProfileSettingsPage'));
const StudentProjectsPage = lazy(() => import('./pages/StudentProjectsPage'));
const RecruiterProjectsPage = lazy(() => import('./pages/RecruiterProjectsPage'));
const InterviewsPage = lazy(() => import('./pages/InterviewsPage'));
const OpportunitiesPage = lazy(() => import('./pages/OpportunitiesPage'));

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider><AuthProvider>
        <SocketProvider>
          <Suspense fallback={<div className="min-h-screen grid place-items-center bg-[var(--surface-page)]"><div className="flex flex-col items-center gap-4"><BrandLogo /><span className="text-sm text-gray-500">Preparing your workspace</span></div></div>}>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>
            <Route path="/passport/:identifier" element={<PublicPassportPage />} />

            {/* Student Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['STUDENT']} />}>
              <Route path="/passport" element={<SkillPassportPage />} />
              <Route path="/matches" element={<FindMatchPage />} />
              <Route path="/sessions" element={<SessionsPage />} />
              <Route path="/session/:id" element={<MeetingRoomPage />} />
              <Route path="/projects" element={<StudentProjectsPage />} />
              <Route path="/opportunities" element={<OpportunitiesPage />} />
            </Route>

            {/* Interview invitations are shared by both account roles. */}
            <Route element={<ProtectedRoute allowedRoles={['STUDENT', 'RECRUITER']} />}>
              <Route path="/interviews" element={<InterviewsPage />} />
              <Route path="/meeting/:id" element={<MeetingRoomPage />} />
            </Route>

            {/* Recruiter Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['RECRUITER']} />}>
              <Route path="/recruiter" element={<RecruiterSearchPage />} />
              <Route path="/recruiter/pipeline" element={<HiringPipelinePage />} />
              <Route path="/recruiter/shortlists" element={<Navigate to="/recruiter/pipeline" replace />} />
              <Route path="/recruiter/profile" element={<RecruiterProfilePage />} />
              <Route path="/recruiter/projects" element={<RecruiterProjectsPage />} />
            </Route>

            <Route element={<ProtectedRoute />}><Route path="/settings" element={<ProfileSettingsPage />} /></Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </SocketProvider>
      </AuthProvider></ThemeProvider>
    </BrowserRouter>
  );
}
