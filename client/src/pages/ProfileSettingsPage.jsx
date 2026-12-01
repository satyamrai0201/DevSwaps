import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const ROLE_OPTIONS = ['Software Engineer','Frontend Engineer','Backend Engineer','Full Stack Engineer','Mobile Engineer','Data Engineer','Machine Learning Engineer','Product Designer','DevOps Engineer'];
export default function ProfileSettingsPage() {
  const { user, updateUser } = useAuth();
  const [form,setForm] = useState({ name:'', bio:'', college:'', gradYear:'', company:'', handles:{github:'',leetcode:'',codeforces:''}, targetRoles:[], availability:[], timezone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
  const [rolesText,setRolesText] = useState('');
  const [saving,setSaving] = useState(false);
  const [notice,setNotice] = useState('');
  useEffect(() => {
    const next = { name:user?.name||'', bio:user?.bio||'', college:user?.college||'', gradYear:user?.gradYear||'', company:user?.company||'', handles:{github:user?.handles?.github||'',leetcode:user?.handles?.leetcode||'',codeforces:user?.handles?.codeforces||''}, targetRoles:user?.targetRoles||[], availability:user?.availability||[], timezone:user?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC' };
    setForm(next); setRolesText(next.targetRoles.join(', '));
  },[user]);
  const field = key => event => setForm(current => ({...current,[key]:event.target.value}));
  const setHandle = key => event => setForm(current => ({...current,handles:{...current.handles,[key]:event.target.value}}));
  const toggleDay = day => setForm(current => ({...current,availability:current.availability.some(slot=>slot.day===day)?current.availability.filter(slot=>slot.day!==day):[...current.availability,{day,start:'18:00',end:'21:00'}]}));
  const updateSlot = (day,key,value) => setForm(current => ({...current,availability:current.availability.map(slot=>slot.day===day?{...slot,[key]:value}:slot)}));
  const save = async event => {
    event.preventDefault(); setSaving(true); setNotice('');
    try {
      const {data}=await api.put('/users/me',{...form,gradYear:form.gradYear?Number(form.gradYear):null,targetRoles:rolesText.split(',').map(x=>x.trim()).filter(Boolean)});
      updateUser(data.user); setNotice('Your profile settings are saved.');
    } catch(error) { setNotice(error.response?.data?.message||'Could not save your settings.'); }
    finally { setSaving(false); }
  };
  return <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-5"><main className="min-h-[90vh] mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-white shadow-wollo"><Navbar/><div className="mx-auto max-w-3xl p-6 sm:p-12"><p className="text-xs font-extrabold uppercase tracking-widest text-[var(--brand-ink)]">Account</p><h1 className="mt-2 text-3xl sm:text-4xl font-black">Profile & settings</h1><p className="mt-2 text-sm text-gray-500">Keep your learning profile and availability up to date.</p>
  <form onSubmit={save} className="mt-8 space-y-7">
    <section className="rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-5 sm:p-7"><h2 className="text-lg font-black">Profile details</h2><p className="mt-1 text-xs text-gray-500">Your Google email is used for account access.</p><div className="mt-5 grid gap-4 sm:grid-cols-2">
      <label className="text-xs font-bold text-gray-600">Name<input required maxLength={100} value={form.name} onChange={field('name')} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label>
      <label className="text-xs font-bold text-gray-600">Email<input disabled value={user?.email||''} className="mt-1 block w-full rounded-xl border border-gray-200 bg-gray-100 p-3 text-sm"/></label>
      {user?.role==='STUDENT'?<><label className="text-xs font-bold text-gray-600">College or university<input maxLength={160} value={form.college} onChange={field('college')} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label><label className="text-xs font-bold text-gray-600">Graduation year<input type="number" min="2000" max="2100" value={form.gradYear} onChange={field('gradYear')} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label></>:<label className="text-xs font-bold text-gray-600">Company<input maxLength={160} value={form.company} onChange={field('company')} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label>}
      <label className="text-xs font-bold text-gray-600 sm:col-span-2">About you<textarea maxLength={1000} rows={4} value={form.bio} onChange={field('bio')} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label>
    </div></section>
    {user?.role==='STUDENT'&&<>
      <section className="rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-5 sm:p-7"><h2 className="text-lg font-black">Coding profiles</h2><p className="mt-1 text-xs text-gray-500">Add usernames or public profile links to refresh your Skill Passport.</p><div className="mt-5 grid gap-4 sm:grid-cols-3">{[['github','GitHub'],['leetcode','LeetCode'],['codeforces','Codeforces']].map(([key,label])=><label key={key} className="text-xs font-bold text-gray-600">{label}<input value={form.handles[key]} onChange={setHandle(key)} placeholder="Username or profile URL" className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-xs font-normal"/></label>)}</div></section>
      <section className="rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-5 sm:p-7"><h2 className="text-lg font-black">Your week</h2><p className="mt-1 text-xs text-gray-500">Share when you’re open to peer sessions. Your local time zone is used for scheduling.</p><label className="mt-4 block text-xs font-bold text-gray-600">Time zone<input value={form.timezone} onChange={field('timezone')} placeholder="Asia/Kolkata" className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label><div className="mt-4 space-y-2">{DAYS.map(day=>{const slot=form.availability.find(item=>item.day===day);return <div key={day} className="flex items-center gap-3 rounded-xl bg-white p-3"><input type="checkbox" checked={Boolean(slot)} onChange={()=>toggleDay(day)} aria-label={`Available ${day}`} className="h-4 w-4 accent-[var(--brand-primary)]"/><span className="w-24 text-sm font-bold">{day}</span>{slot&&<><input aria-label={`${day} start time`} type="time" value={slot.start} onChange={e=>updateSlot(day,'start',e.target.value)} className="rounded-lg border p-2 text-sm"/><span className="text-xs text-gray-400">to</span><input aria-label={`${day} end time`} type="time" value={slot.end} onChange={e=>updateSlot(day,'end',e.target.value)} className="rounded-lg border p-2 text-sm"/></>}</div>})}</div></section>
      <section className="rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-5 sm:p-7"><h2 className="text-lg font-black">Roles you’re exploring</h2><p className="mt-1 text-xs text-gray-500">Choose the work you’re interested in so recruiters can find a better fit.</p><div className="mt-4 flex flex-wrap gap-2">{ROLE_OPTIONS.map(role=>{const selected=rolesText.split(',').map(value=>value.trim()).includes(role);return <button key={role} type="button" aria-pressed={selected} onClick={()=>{const roles=rolesText.split(',').map(value=>value.trim()).filter(Boolean);setRolesText(selected?roles.filter(value=>value!==role).join(', '):[...roles,role].join(', '));}} className={`rounded-full border px-3 py-2 text-xs font-bold transition ${selected?'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white':'border-gray-200 bg-white text-gray-600 hover:border-purple-300'}`}>{role}</button>;})}</div><label className="mt-4 block text-xs font-bold text-gray-600">Other interests<input value={rolesText.split(',').filter(role=>!ROLE_OPTIONS.includes(role.trim())).map(role=>role.trim()).join(', ')} onChange={e=>setRolesText([...rolesText.split(',').map(role=>role.trim()).filter(role=>ROLE_OPTIONS.includes(role)),...e.target.value.split(',').map(role=>role.trim()).filter(Boolean)].join(', '))} placeholder="Add another role" className="mt-1 block w-full rounded-xl border border-gray-200 bg-white p-3 text-sm"/></label></section>
    </>}
    <div className="flex flex-wrap items-center justify-between gap-4"><p role="status" className="text-sm text-gray-600">{notice}</p><button disabled={saving} className="rounded-xl bg-[var(--brand-primary)] px-6 py-3 text-sm font-bold text-white disabled:opacity-50">{saving?'Saving…':'Save settings'}</button></div>
  </form></div></main></div>;
}
