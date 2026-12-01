import React, { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import api from '../services/api';
import { createGoogleMeetEvent } from '../services/googleMeet';
import { isMeetJoinOpen } from '../services/sessionLinks';
import { useAuth } from '../context/AuthContext';
import { CalendarDays, Video, BriefcaseBusiness } from 'lucide-react';

function when(value) {
  if (!value?.date || !value?.time) return 'Time not set';
  return `${value.day || ''} ${value.date} · ${value.time} (${value.timezone || 'UTC'})`;
}

export default function InterviewsPage() {
  const { user } = useAuth();
  const recruiter = user?.role === 'RECRUITER';
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const { data } = await api.get(recruiter ? '/recruiter/interviews' : '/interviews/mine');
      setInterviews(data.interviews || []);
      setError('');
    } catch (e) { setError(e.response?.data?.message || 'Could not load interviews.'); }
    finally { setLoading(false); }
  }, [recruiter]);
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);

  const respond = async (item, action) => {
    setBusy(item.id);
    setNotice('');
    let event = {};
    let calendarFallback = '';
    if (action === 'accept') {
      try {
        event = await createGoogleMeetEvent({ title: `DevSwap interview with ${item.recruiter?.company || item.recruiter?.name || 'recruiter'}`, description: item.message || 'Interview scheduled through DevSwap.', proposedTime: item.proposed_time, attendeeEmail: item.recruiter?.email });
      } catch (e) { calendarFallback = `Calendar could not create a Meet link (${e.message}). Your response was still sent; contact the recruiter to arrange the call.`; }
    }
    try {
      const { data } = await api.put(`/interviews/${item.id}/respond`, { action, ...event });
      setNotice([data.message || 'Response sent.', calendarFallback].filter(Boolean).join(' '));
      await load();
    } catch (e) { setError(e.response?.data?.message || 'Could not update this invitation.'); }
    finally { setBusy(''); }
  };

  return <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-5"><main className="mx-auto min-h-[90vh] max-w-[1440px] overflow-hidden rounded-4xl bg-white pb-16 shadow-wollo">
    <Navbar />
    <section className="px-5 py-8 sm:px-10">
      <div className="mb-7"><span className="rounded-full bg-violet-100 px-3 py-1.5 text-xs font-bold text-violet-800">Recruiting</span><h1 className="mt-3 text-3xl font-black text-gray-950">Interview invitations</h1><p className="mt-1 text-sm text-gray-600">{recruiter ? 'Track student responses and join confirmed interviews.' : 'Review invitations from recruiters and confirm a time that works.'}</p></div>
      {notice && <div role="status" className="mb-4 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">{notice}</div>}
      {error && <div role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}<button className="ml-2 font-bold underline" onClick={load}>Retry</button></div>}
      {loading ? <div className="py-20 text-center text-sm text-gray-500">Loading invitations…</div> : interviews.length === 0 ? <div className="rounded-3xl border border-gray-200 bg-gray-50 px-6 py-16 text-center"><BriefcaseBusiness className="mx-auto mb-3 h-8 w-8 text-gray-400"/><h2 className="font-bold text-gray-800">No interview invitations yet</h2><p className="mt-1 text-sm text-gray-500">{recruiter ? 'Open a candidate passport and send an interview invitation to start a conversation.' : 'Recruiter invitations will appear here.'}</p></div> : <div className="grid gap-4 lg:grid-cols-2">{interviews.map(item => {
        const person = recruiter ? item.student : item.recruiter;
        return <article key={item.id} className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><img src={person?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(person?.name || 'DevSwap')}`} alt="" className="h-12 w-12 rounded-2xl bg-gray-100"/><div><h2 className="font-extrabold text-gray-900">{person?.name || (recruiter ? 'Student' : 'Recruiter')}</h2><p className="text-xs text-gray-500">{recruiter ? person?.college : person?.company || 'Recruiter'}</p></div></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${item.status === 'accepted' ? 'bg-emerald-100 text-emerald-800' : item.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>{item.status}</span></div>
          <p className="mt-4 flex items-center gap-2 text-sm text-gray-700"><CalendarDays className="h-4 w-4 text-violet-600"/>{when(item.proposed_time)}</p>
          {item.message && <p className="mt-3 rounded-xl bg-gray-50 p-3 text-sm text-gray-600">{item.message}</p>}
          <div className="mt-4 flex flex-wrap gap-2">{!recruiter && item.status === 'pending' && <><button disabled={busy === item.id} onClick={() => respond(item, 'accept')} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy === item.id ? 'Confirming…' : 'Accept & create Meet'}</button><button disabled={busy === item.id} onClick={() => respond(item, 'decline')} className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700">Decline</button></>}{item.meet_url && isMeetJoinOpen(item.proposed_time) && <a href={item.meet_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white"><Video className="h-4 w-4"/>Join Google Meet</a>}{item.meet_url && !isMeetJoinOpen(item.proposed_time) && <span className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800">Meet opens 10 minutes before</span>}</div>
        </article>;
      })}</div>}
    </section>
  </main></div>;
}
