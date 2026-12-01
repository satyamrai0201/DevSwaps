import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import BrandLogo from './BrandLogo';

export default function ProtectedRoute({ allowedRoles = [] }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--surface-page)] flex flex-col gap-4 items-center justify-center">
        <BrandLogo />
        <div className="w-7 h-7 border-[3px] border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    if (user.role === 'RECRUITER') {
      return <Navigate to="/recruiter" replace />;
    } else {
      return <Navigate to="/passport" replace />;
    }
  }

  return <Outlet />;
}
