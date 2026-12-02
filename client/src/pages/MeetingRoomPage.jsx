import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Code2, Download, FileText, LoaderCircle, MessageCircle, PhoneOff, Send, Video } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

const Editor = lazy(() => import('@monaco-editor/react'));
const TABS = [{ id: 'chat', label: 'Chat', icon: MessageCircle }, { id: 'notes', label: 'Notes', icon: FileText }, { id: 'code', label: 'Code', icon: Code2 }];
const LANGUAGES = [['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'], ['java', 'Java'], ['cpp', 'C++'], ['c', 'C'], ['go', 'Go'], ['sql', 'SQL'], ['plaintext', 'Plain text']];
const pad = value => String(value).padStart(2, '0');
const formatTime = value => value?.date && value?.time ? `${new Date(`${value.date}T12:00:00`).toLocaleDateString([], { dateStyle: 'medium' })} · ${value.time} ${value.timezone || ''}` : 'Time to be confirmed';

export default function MeetingRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { socket } = useSocket();
  const mountRef = useRef(null);
  const jitsiRef = useRef(null);
  const editorRef = useRef(null);
  const codeSaveRef = useRef(null);
  const sharedNotesSaveRef = useRef(null);
  const privateNotesSaveRef = useRef(null);
  const [meeting, setMeeting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('chat');
  const [started, setStarted] = useState(false);
  const [joined, setJoined] = useState(false);
  const [ending, setEnding] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clockNow, setClockNow] = useState(Date.now());
  const [chat, setChat] = useState([]);
  const [draft, setDraft] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [sharedNotes, setSharedNotes] = useState('');
  const [notesStatus, setNotesStatus] = useState('');
  const [code, setCode] = useState({ language: 'javascript', code: '' });
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState(null);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState({ clarity: 5, helpfulness: 5, punctuality: 5, comment: '' });
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');

  const isRecruiter = user?.role === 'RECRUITER';
  const isStudentSession = meeting?.type === 'session' && user?.role === 'STUDENT';
  const sendCollab = payload => socket?.emit('meeting:collab', { ...payload, meetingId: meeting?.id, meetingType: meeting?.type });
  const postCall = meeting?.status === 'completed' || meeting?.status === 'cancelled';
  const canJoin = !meeting?.startsAt || (clockNow >= meeting.startsAt - 10 * 60 * 1000 && clockNow < meeting.expiresAt);
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data } = await api.get(`/meetings/${id}`);
      setMeeting(data); setChat(data.chat || []); setPrivateNotes(data.personalNotes || '');
      setSharedNotes(data.sharedNotes || ''); setCode(data.code || { language: 'javascript', code: '' });
    } catch (e) { setError(e.response?.data?.message || 'Could not open this meeting.'); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { const timer = setInterval(() => setClockNow(Date.now()), 15000); return () => clearInterval(timer); }, []);

  useEffect(() => {
    if (!meeting || !socket) return;
    const identity = { meetingId: meeting.id, meetingType: meeting.type };
    socket.emit('join:meeting', identity);
    const message = item => setChat(current => current.some(row => row.id === item.id) ? current : [...current, item].slice(-100));
    const notes = item => { if (typeof item.sharedNotes === 'string') setSharedNotes(item.sharedNotes); };
    const codeState = item => { if (item.code) setCode(item.code); };
    const collab = item => {
      if (item?.kind === 'shared-notes' && typeof item.value === 'string') setSharedNotes(item.value);
      if (item?.kind === 'code' && item.value && typeof item.value.code === 'string') {
        setCode(item.value); if (editorRef.current && editorRef.current.getValue() !== item.value.code) editorRef.current.setValue(item.value.code);
      }
    };
    const ended = () => { setMeeting(current => current ? { ...current, status: 'completed' } : current); jitsiRef.current?.dispose(); setStarted(false); };
    socket.on('meeting:message', message); socket.on('meeting:shared-notes', notes);
    socket.on('meeting:code-state', codeState); socket.on('meeting:collab', collab); socket.on('meeting:ended', ended);
    return () => {
      socket.emit('leave:meeting', identity); socket.off('meeting:message', message);
      socket.off('meeting:shared-notes', notes); socket.off('meeting:code-state', codeState);
      socket.off('meeting:collab', collab); socket.off('meeting:ended', ended);
    };
  }, [meeting?.id, meeting?.type, socket]);

  useEffect(() => {
    if (!joined) return undefined;
    const start = Date.now() - elapsed * 1000;
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [joined]);

  const join = async () => {
    if (!meeting?.jitsiRoom || started || !canJoin) return;
    setStarted(true); setError('');
    try {
      const host = 'meet.jit.si';
      if (!window.JitsiMeetExternalAPI) {
        await new Promise((resolve, reject) => {
          const existing = document.querySelector('script[data-jitsi-api]');
          if (existing) { existing.addEventListener('load', resolve, { once: true }); existing.addEventListener('error', reject, { once: true }); return; }
          const script = document.createElement('script'); script.src = `https://${host}/external_api.js`; script.async = true; script.dataset.jitsiApi = 'true';
          script.onload = resolve; script.onerror = () => reject(new Error('Video service could not load. Check your connection and try again.')); document.head.appendChild(script);
        });
      }
      if (!mountRef.current || !window.JitsiMeetExternalAPI) throw new Error('Video service is unavailable. Try again in a moment.');
      jitsiRef.current?.dispose();
      const call = new window.JitsiMeetExternalAPI(host, {
        roomName: meeting.jitsiRoom, parentNode: mountRef.current, width: '100%', height: '100%',
        userInfo: { displayName: meeting.self.name }, lang: 'en',
        configOverwrite: { prejoinPageEnabled: false, startWithAudioMuted: true, startWithVideoMuted: true, disableDeepLinking: true, enableWelcomePage: false },
        interfaceConfigOverwrite: { TOOLBAR_BUTTONS: ['microphone', 'camera', 'desktop', 'chat', 'raisehand', 'tileview', 'hangup', 'settings', 'fullscreen'], SHOW_JITSI_WATERMARK: false, SHOW_BRAND_WATERMARK: false, SHOW_POWERED_BY: false }
      });
      jitsiRef.current = call;
      call.addListener('videoConferenceJoined', () => { setJoined(true); setError(''); });
      call.addListener('videoConferenceLeft', () => { setJoined(false); setStarted(false); });
      call.addListener('readyToClose', () => { setJoined(false); setStarted(false); });
      call.addListener('errorOccurred', event => setError(event?.message || 'The video call could not connect. Try rejoining.'));
    } catch (e) { setError(e.message || 'Could not start the in-site video call.'); setStarted(false); }
  };

  const leave = async endForEveryone => {
    if (ending) return;
    setEnding(true); setError('');
    try {
      const { data } = await api.post(`/meetings/${meeting.id}/leave`, { endForEveryone });
      if (data.reputation?.[user?._id]) updateUser({ reputation: data.reputation[user._id], badges: data.reputation[user._id].badges || user.badges });
      if (data.completed) { setMeeting(current => ({ ...current, status: 'completed' })); }
      else if (!endForEveryone) navigate(data.redirect || (meeting.type === 'interview' ? '/interviews' : '/sessions'));
      jitsiRef.current?.dispose(); setStarted(false); setJoined(false);
    } catch (e) { setError(e.response?.data?.message || 'Could not leave this meeting.'); }
    finally { setEnding(false); }
  };

  useEffect(() => () => { clearTimeout(codeSaveRef.current); clearTimeout(sharedNotesSaveRef.current); clearTimeout(privateNotesSaveRef.current); jitsiRef.current?.dispose(); }, []);

  const sendMessage = async event => {
    event.preventDefault(); const body = draft.trim(); if (!body) return;
    try { const { data } = await api.post(`/meetings/${meeting.id}/messages`, { body }); setChat(current => current.some(row => row.id === data.message.id) ? current : [...current, data.message]); setDraft(''); }
    catch (e) { setError(e.response?.data?.message || 'Message could not be sent.'); }
  };
  const saveNotes = value => {
    setSharedNotes(value); setNotesStatus('Saving…'); sendCollab({ kind: 'shared-notes', value });
    clearTimeout(sharedNotesSaveRef.current);
    sharedNotesSaveRef.current = setTimeout(async () => {
      try { await api.put(`/meetings/${meeting.id}/state`, { sharedNotes: value }); setNotesStatus('Saved for both of you'); }
      catch { setNotesStatus('Could not save. Check your connection.'); }
    }, 600);
  };
  const savePrivateNotes = value => {
    setPrivateNotes(value); setNotesStatus('Saving privately…'); clearTimeout(privateNotesSaveRef.current);
    privateNotesSaveRef.current = setTimeout(async () => {
      try { await api.put(`/meetings/${meeting.id}/notes`, { content: value }); setNotesStatus('Saved privately'); }
      catch { setNotesStatus('Could not save. Check your connection.'); }
    }, 600);
  };
  const changeCode = value => {
    const next = { ...code, code: value }; setCode(next); sendCollab({ kind: 'code', value: next });
    clearTimeout(codeSaveRef.current);
    codeSaveRef.current = setTimeout(() => api.put(`/meetings/${meeting.id}/state`, { code: next }).catch(() => setError('Code could not be saved. Check your connection.')), 600);
  };
  const runCode = async () => {
    if (!code.code.trim() || running) return;
    setRunning(true); setOutput({ status: 'Running…', stdout: '', stderr: '' });
    try { const { data } = await api.post(`/meetings/${meeting.id}/run`, { ...code, stdin }); setOutput(data); }
    catch (e) { setOutput({ status: 'Could not run', stderr: e.response?.data?.message || 'The code runner is unavailable.' }); }
    finally { setRunning(false); }
  };
  const submitFeedback = async event => {
    event.preventDefault(); setFeedbackError('');
    try { await api.post('/ratings', { sessionId: meeting.id, rateeId: meeting.peer.id, ...feedback }); setFeedbackSaved(true); }
    catch (e) { setFeedbackError(e.response?.data?.message || 'Could not save feedback.'); }
  };
  const exportNotes = () => {
    const file = new Blob([`# ${meeting.title}\n\n## Shared notes\n\n${sharedNotes}\n\n## Private notes\n\n${privateNotes}\n`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(file); const link = document.createElement('a'); link.href = url; link.download = `devswap-meeting-${meeting.id}.md`; link.click(); URL.revokeObjectURL(url);
  };

  if (loading) return <div className="grid min-h-screen place-items-center bg-[var(--surface-page)]"><LoaderCircle className="h-6 w-6 animate-spin text-[var(--brand-primary)]"/></div>;
  if (!meeting) return <main className="grid min-h-screen place-items-center bg-[var(--surface-page)] p-6 text-center"><div><h1 className="text-xl font-bold">Meeting unavailable</h1><p className="mt-2 text-sm text-gray-500">{error}</p><Link className="mt-5 inline-flex rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-white" to={isRecruiter ? '/interviews' : '/sessions'}>Back to your meetings</Link></div></main>;
  const mmss = `${pad(Math.floor(elapsed / 60))}:${pad(elapsed % 60)}`;

  return <main className="flex min-h-screen flex-col bg-[#10131b] text-white">
    <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3"><Link to={meeting.type === 'interview' ? '/interviews' : '/sessions'} aria-label="Back" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/5 hover:bg-white/10"><ArrowLeft className="h-4 w-4"/></Link><div className="min-w-0"><h1 className="truncate text-sm font-semibold sm:text-base">{meeting.title}</h1><p className="truncate text-xs text-white/55">With {meeting.peer.name} · {formatTime(meeting.schedule)}</p></div><span className="rounded-full bg-white/10 px-2.5 py-1 text-xs tabular-nums text-white/75">{mmss}</span></div>
      <div className="flex items-center gap-2"><button onClick={exportNotes} className="hidden items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium hover:bg-white/5 sm:flex"><Download className="h-4 w-4"/>Export notes</button>{(meeting.type === 'session' || isRecruiter) && !postCall && <button onClick={() => leave(true)} disabled={ending} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold hover:bg-rose-500 disabled:opacity-60">{ending ? 'Ending…' : 'End for everyone'}</button>}</div>
    </header>
    {error && <div role="alert" className="mx-4 mt-3 rounded-lg border border-rose-400/30 bg-rose-950/60 px-3 py-2 text-sm text-rose-100 sm:mx-6">{error}</div>}

    {postCall ? <section className="mx-auto my-8 w-full max-w-3xl rounded-2xl border border-white/10 bg-white/[.04] p-5 sm:p-8"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-500/15 text-violet-200"><Video className="h-5 w-5"/></span><div><p className="text-xs text-white/50">{meeting.type === 'interview' ? 'Interview' : 'Peer session'}</p><h2 className="text-xl font-semibold">{meeting.status === 'completed' ? 'Meeting complete' : 'You left the meeting'}</h2></div></div><p className="mt-4 text-sm text-white/60">{elapsed ? `You spent ${Math.floor(elapsed / 60)} minutes together.` : 'Your notes are saved with this meeting.'} Session completion updates peer reputation.</p>{isStudentSession && meeting.status === 'completed' && !feedbackSaved && <form onSubmit={submitFeedback} className="mt-6 space-y-4"><h3 className="font-semibold">Rate your peer</h3>{[['clarity','Teaching clarity'],['helpfulness','Helpfulness'],['punctuality','Punctuality']].map(([key,label])=><label key={key} className="flex items-center justify-between gap-4 text-sm text-white/75">{label}<select value={feedback[key]} onChange={e=>setFeedback(current=>({...current,[key]:Number(e.target.value)}))} className="rounded-lg border border-white/10 bg-[#1c202b] px-3 py-2">{[5,4,3,2,1].map(value=><option key={value} value={value}>{value} / 5</option>)}</select></label>)}<textarea value={feedback.comment} onChange={e=>setFeedback(current=>({...current,comment:e.target.value}))} maxLength={1000} placeholder="Optional feedback" className="min-h-20 w-full rounded-lg border border-white/10 bg-[#1c202b] p-3 text-sm"/>{feedbackError&&<p role="alert" className="text-sm text-rose-300">{feedbackError}</p>}<button className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold">Submit rating</button></form>}{feedbackSaved&&<p className="mt-5 text-sm text-emerald-300">Rating saved. Thanks for helping build peer reputation.</p>}<Link className="mt-6 inline-flex rounded-lg bg-white/10 px-4 py-2.5 text-sm" to={meeting.type==='interview'?'/interviews':'/sessions'}>Back to {meeting.type==='interview'?'interviews':'sessions'}</Link></section> : <div className="grid flex-1 gap-3 p-3 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_360px] lg:p-4">
      <section className="relative min-h-[58vh] overflow-hidden rounded-2xl border border-white/10 bg-black lg:min-h-[calc(100vh-112px)]">{!started && <div className="absolute inset-0 z-10 grid place-items-center bg-[#11131a] p-6 text-center"><div className="max-w-sm"><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-violet-200"><Video className="h-7 w-7"/></span><h2 className="mt-4 text-xl font-semibold">Ready when you are</h2><p className="mt-2 text-sm text-white/55">Join the private call with {meeting.peer.name}. Camera and microphone permissions are handled by the video call.</p><button disabled={!canJoin} onClick={join} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"><Video className="h-4 w-4"/>{canJoin?'Join meeting':'Opens 10 minutes before the scheduled time'}</button><p className="mt-3 text-xs text-white/40">Video call is embedded here. No Calendar access needed.</p></div></div>}<div ref={mountRef} className="absolute inset-0"/></section>
      <aside className="flex min-h-[380px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#171a23] lg:max-h-[calc(100vh-112px)]"><nav className="flex h-12 shrink-0 items-center gap-1 border-b border-white/10 px-2">{TABS.map(({id:key,label,icon:Icon})=><button key={key} onClick={()=>setTab(key)} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${tab===key?'bg-white/10 text-white':'text-white/55 hover:bg-white/5'}`}><Icon className="h-4 w-4"/>{label}</button>)}{joined&&<button onClick={()=>leave(false)} disabled={ending} title="Leave call" className="ml-auto grid h-8 w-8 place-items-center rounded-lg bg-rose-600 hover:bg-rose-500"><PhoneOff className="h-4 w-4"/></button>}</nav>
        {tab==='chat'&&<><div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">{chat.length?chat.map(item=><article key={item.id} className="rounded-xl bg-white/[.04] p-3"><div className="flex justify-between gap-2"><strong className="text-xs">{item.user_name}</strong><time className="text-[10px] text-white/35">{new Date(item.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</time></div><p className="mt-1 whitespace-pre-wrap break-words text-sm text-white/75">{item.body}</p></article>):<p className="py-10 text-center text-sm text-white/40">Messages for this meeting appear here.</p>}</div><form onSubmit={sendMessage} className="flex gap-2 border-t border-white/10 p-3"><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={2000} placeholder="Message your peer…" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#10131b] px-3 py-2.5 text-sm outline-none focus:border-violet-400"/><button disabled={!draft.trim()} aria-label="Send" className="grid h-10 w-10 place-items-center rounded-lg bg-violet-600 disabled:opacity-50"><Send className="h-4 w-4"/></button></form></>}
        {tab==='notes'&&<div className="flex min-h-0 flex-1 flex-col gap-3 p-3"><label className="flex min-h-0 flex-1 flex-col gap-2 text-xs font-medium text-white/60">Shared notes<textarea value={sharedNotes} onChange={e=>saveNotes(e.target.value)} maxLength={20000} placeholder="Write notes together…" className="min-h-32 flex-1 resize-none rounded-xl border border-white/10 bg-[#10131b] p-3 text-sm font-normal text-white outline-none focus:border-violet-400"/></label><label className="flex min-h-0 flex-1 flex-col gap-2 text-xs font-medium text-white/60">Private notes<textarea value={privateNotes} onChange={e=>savePrivateNotes(e.target.value)} maxLength={20000} placeholder="Only you can see these notes…" className="min-h-24 flex-1 resize-none rounded-xl border border-white/10 bg-[#10131b] p-3 text-sm font-normal text-white outline-none focus:border-violet-400"/></label><p role="status" className="min-h-4 text-xs text-white/40">{notesStatus}</p></div>}
        {tab==='code'&&<div className="flex min-h-0 flex-1 flex-col"><div className="flex items-center gap-2 border-b border-white/10 p-2"><select value={code.language} onChange={e=>{const next={...code,language:e.target.value};setCode(next);sendCollab({kind:'code',value:next});api.put(`/meetings/${meeting.id}/state`,{code:next}).catch(()=>setError('Code could not be saved.'));}} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#10131b] px-2 py-2 text-xs">{LANGUAGES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select><button disabled={running||code.language==='plaintext'} onClick={runCode} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold disabled:opacity-50">{running?'Running…':'Run'}</button></div><div className="min-h-[230px] flex-1"><Suspense fallback={<div className="p-4 text-xs text-white/50">Loading editor…</div>}><Editor height="100%" language={code.language} theme="vs-dark" value={code.code} onMount={editor=>{editorRef.current=editor;}} onChange={value=>changeCode(value||'')} options={{fontSize:13,minimap:{enabled:false},scrollBeyondLastLine:false,wordWrap:'on',automaticLayout:true,padding:{top:12}}}/></Suspense></div><textarea value={stdin} onChange={e=>setStdin(e.target.value)} placeholder="Input (optional)" className="h-16 resize-none border-t border-white/10 bg-[#10131b] p-3 text-xs outline-none"/><div aria-live="polite" className="max-h-28 overflow-auto border-t border-white/10 p-3 font-mono text-xs text-emerald-200">{output?`${output.status}\n${output.stdout||''}${output.stderr?`\n${output.stderr}`:''}`:'Run output will appear here.'}</div></div>}
      </aside>
    </div>}
  </main>;
}
