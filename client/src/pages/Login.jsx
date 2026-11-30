import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, UserCheck } from 'lucide-react';
import GoogleAuthButton from '../components/GoogleAuthButton';

export default function Login() {
  const [role, setRole] = useState(new URLSearchParams(window.location.search).get('role') === 'recruiter' ? 'RECRUITER' : '');

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#E5E7EB] p-4 sm:p-6">
      <section className="w-full max-w-md rounded-[2rem] border border-gray-100 bg-white p-8 text-center shadow-wollo sm:p-10">
        <Link to="/" className="mb-7 inline-flex items-center gap-2 font-black text-2xl">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6C3BFF] text-sm text-white shadow-md">DS</span>
          <span className="text-[#0A0A0A]">DevSwap</span>
        </Link>
        <h1 className="text-3xl font-black tracking-tight text-[#0A0A0A]">Welcome back</h1>
        <p className="mt-2 text-sm text-gray-500">Choose your workspace, then continue with Google.</p>
        <div className="mt-7 flex rounded-2xl bg-[#F3F4F6] p-1">
          <button type="button" onClick={() => setRole('STUDENT')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'STUDENT' ? 'bg-[#6C3BFF] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <UserCheck className="h-4 w-4" /> Student
          </button>
          <button type="button" onClick={() => setRole('RECRUITER')} className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold transition ${role === 'RECRUITER' ? 'bg-[#0A0A0A] text-white shadow-sm' : 'text-gray-600 hover:text-black'}`}>
            <Briefcase className="h-4 w-4" /> Recruiter
          </button>
        </div>
        {role ? <div className="mt-5"><GoogleAuthButton key={role} role={role} /></div> : <p className="mt-4 text-xs font-semibold text-gray-500">Select Student or Recruiter to continue.</p>}
        <p className="mt-6 text-xs leading-5 text-gray-500">
          New to DevSwap? <Link to="/register" className="font-bold text-[#6C3BFF] hover:underline">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
