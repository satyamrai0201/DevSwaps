import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, UserCheck } from 'lucide-react';
import GoogleAuthButton from '../components/GoogleAuthButton';
import BrandLogo from '../components/BrandLogo';

export default function Login() {
  const [role, setRole] = useState(new URLSearchParams(window.location.search).get('role') === 'recruiter' ? 'RECRUITER' : '');

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--surface-page)] p-4 sm:p-6">
      <section className="w-full max-w-md rounded-[2rem] border border-gray-100 bg-white p-8 text-center shadow-wollo sm:p-10">
        <BrandLogo className="mb-7 justify-center" />
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-ink)]">Welcome back</h1>
        <p className="mt-2 text-sm text-gray-500">Sign in to continue to your DevSwap workspace.</p>
        <div className="mt-7 flex rounded-2xl bg-[var(--surface-muted)] p-1">
          <button type="button" onClick={() => setRole('STUDENT')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'STUDENT' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <UserCheck className="h-4 w-4" /> Student
          </button>
          <button type="button" onClick={() => setRole('RECRUITER')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'RECRUITER' ? 'bg-[var(--surface-inverse)] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <Briefcase className="h-4 w-4" /> Recruiter
          </button>
        </div>
        {role ? <div className="mt-5"><GoogleAuthButton key={role} role={role} /></div> : <p className="mt-4 text-xs font-semibold text-gray-500">Select Student or Recruiter to continue.</p>}
        <p className="mt-6 text-xs leading-5 text-gray-500">
          New to DevSwap? <Link to="/register" className="font-bold text-[var(--brand-ink)] hover:underline">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
