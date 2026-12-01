import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, UserCheck } from 'lucide-react';
import GoogleAuthButton from '../components/GoogleAuthButton';
import BrandLogo from '../components/BrandLogo';

export default function Register() {
  const [role, setRole] = useState(new URLSearchParams(window.location.search).get('role') === 'recruiter' ? 'RECRUITER' : 'STUDENT');

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--surface-page)] p-4 sm:p-6">
      <section className="w-full max-w-lg rounded-[2rem] border border-gray-100 bg-white p-8 text-center shadow-wollo sm:p-10">
        <BrandLogo className="mb-6 justify-center" />
        <h1 className="text-3xl font-extrabold tracking-tight text-[var(--color-ink)]">Create your account</h1>
        <p className="mt-2 text-sm text-gray-500">Choose your workspace, then continue with Google.</p>
        <div className="mt-7 flex rounded-2xl bg-[var(--surface-muted)] p-1">
          <button type="button" onClick={() => setRole('STUDENT')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'STUDENT' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <UserCheck className="h-4 w-4" /> Student
          </button>
          <button type="button" onClick={() => setRole('RECRUITER')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'RECRUITER' ? 'bg-[var(--surface-inverse)] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <Briefcase className="h-4 w-4" /> Recruiter
          </button>
        </div>
        <div className="mt-5"><GoogleAuthButton role={role} /></div>
        <p className="mt-6 text-xs leading-5 text-gray-500">
          Continue with your Google account. Already registered?{' '}
          <Link to="/login" className="font-bold text-[var(--brand-ink)] hover:underline">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
