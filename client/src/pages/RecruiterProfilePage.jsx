import React, { useEffect, useState } from 'react';
import { Building2, Save, UserRound } from 'lucide-react';
import Navbar from '../components/Navbar';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function RecruiterProfilePage() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', company: user?.company || '', bio: user?.bio || '' });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => setForm({ name: user?.name || '', company: user?.company || '', bio: user?.bio || '' }), [user]);
  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const save = async (event) => {
    event.preventDefault(); setSaving(true); setNotice('');
    try {
      const { data } = await api.put('/users/me', form);
      updateUser(data.user);
      setNotice('Your recruiter profile is saved.');
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not save your profile.');
    } finally { setSaving(false); }
  };
  return <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-5"><main className="mx-auto max-w-5xl min-h-[90vh] rounded-[2rem] bg-white shadow-wollo overflow-hidden"><Navbar /><div className="max-w-3xl mx-auto p-6 sm:p-12">
    <p className="text-sm font-bold text-[var(--brand-ink)]">Recruiter workspace</p><h1 className="mt-2 text-3xl sm:text-4xl font-black">Your hiring profile</h1><p className="mt-2 text-sm text-gray-500">Give candidates a clear picture of who is reaching out.</p>
    <form onSubmit={save} className="mt-8 rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-5 sm:p-8 space-y-5">
      <label className="block text-sm font-bold text-gray-700">Your name<div className="mt-2 relative"><UserRound className="absolute left-3 top-3.5 w-4 h-4 text-gray-400"/><input required maxLength={100} value={form.name} onChange={update('name')} className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-10 pr-3 text-sm"/></div></label>
      <label className="block text-sm font-bold text-gray-700">Company or organization<div className="mt-2 relative"><Building2 className="absolute left-3 top-3.5 w-4 h-4 text-gray-400"/><input maxLength={160} value={form.company} onChange={update('company')} placeholder="Company name" className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-10 pr-3 text-sm"/></div></label>
      <label className="block text-sm font-bold text-gray-700">About your team<textarea maxLength={1000} rows={5} value={form.bio} onChange={update('bio')} placeholder="What roles do you hire for? What should candidates know about your team?" className="mt-2 w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/><span className="mt-1 block text-right text-xs font-normal text-gray-400">{form.bio.length}/1000</span></label>
      <div className="flex items-center justify-between gap-4"><p role="status" className="text-sm text-gray-600">{notice}</p><button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><Save className="w-4 h-4"/>{saving ? 'Saving…' : 'Save profile'}</button></div>
    </form>
  </div></main></div>;
}
