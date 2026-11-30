import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen grid place-items-center text-sm text-gray-500">Loading DevSwap…</div>;
  if (user) return <Navigate to={user.role === 'RECRUITER' ? '/recruiter' : '/passport'} replace />;
  return <Outlet />;
}
