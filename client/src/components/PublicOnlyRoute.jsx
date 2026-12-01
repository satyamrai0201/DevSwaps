import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BrandLogo from './BrandLogo';

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center bg-[var(--surface-page)]"><div className="flex flex-col items-center gap-4"><BrandLogo /><span className="text-sm text-gray-500">Preparing your workspace</span></div></div>;
  if (user) return <Navigate to={user.role === 'RECRUITER' ? '/recruiter' : '/passport'} replace />;
  return <Outlet />;
}
