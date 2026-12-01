import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Daily from '@daily-co/daily-js';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness';
import { MonacoBinding } from 'y-monaco';
import {
  ArrowLeft, Code2, Download, FileText, LoaderCircle, Maximize2, MessageCircle,
  Mic, MicOff, MonitorUp, Network, PhoneOff, Send, Sparkles, Users, Video,
  VideoOff, X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';

const TABS = [
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'notes', label: 'Notes', icon: FileText },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'people', label: 'People', icon: Users }
];
const LANGUAGES = [
  ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['python', 'Python'],
  ['java', 'Java'], ['cpp', 'C++'], ['c', 'C'], ['go', 'Go'], ['sql', 'SQL'], ['plaintext', 'Plain text']
];
const STARTER_CODE = `function solve(input) {\n  // Talk through your approach, then implement it together.\n  return input;\n}\n\nconsole.log(solve('DevSwap'));\n`;
const REMOTE_YJS_ORIGIN = Symbol('daily-yjs-remote');
const Editor = React.lazy(() => import('@monaco-editor/react'));

function toBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function sendYjsBytes(call, type, bytes) {
  if (!call || !bytes?.length) return;
  const encoded = toBase64(bytes);
  const stream = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const chunkSize = 900;
  const total = Math.ceil(encoded.length / chunkSize);
  for (let index = 0; index < total; index += 1) {
    call.sendAppMessage({ kind: 'yjs-chunk', type, stream, index, total, data: encoded.slice(index * chunkSize, (index + 1) * chunkSize) }, '*');
  }
}

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'DS';
}

function prettyTime(value) {
  if (!value?.date || !value?.time) return 'Time to be confirmed';
  return `${value.day || ''} ${value.date} · ${value.time} ${value.timezone || ''}`.trim();
}

function trackOf(participant, name) {
  const source = participant?.tracks?.[name];
  if (source?.state === 'off' || source?.state === 'blocked' || source?.state === 'loading') return null;
  return source?.persistentTrack || source?.track || (name === 'video' ? participant?.videoTrack : participant?.audioTrack) || null;
}

function MediaElement({ track, audio = false, muted = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    node.srcObject = track ? new MediaStream([track]) : null;
    if (track) node.play?.().catch(() => {});
    return () => { node.srcObject = null; };
  }, [track]);
  return audio
    ? <audio ref={ref} autoPlay playsInline muted={muted} className="sr-only" />
    : <video ref={ref} autoPlay playsInline muted={muted} className="h-full w-full bg-neutral-950 object-cover" />;
}

function VideoTile({ participant, spotlight = false, activeSpeaker = false }) {
  const videoTrack = trackOf(participant, 'video');
  const screenTrack = trackOf(participant, 'screenVideo');
  const showScreen = Boolean(screenTrack && screenTrack.readyState === 'live');
  const track = showScreen ? screenTrack : videoTrack;
  const local = Boolean(participant.local);
  const name = participant.user_name || (local ? 'You' : 'Peer');
  const muted = !participant.audio || !trackOf(participant, 'audio');
  return <div className={`relative min-h-0 overflow-hidden rounded-2xl border bg-[var(--editor-panel)] transition-shadow ${activeSpeaker ? 'border-emerald-300 shadow-[0_0_0_2px_rgba(52,211,153,.35)]' : 'border-white/10'} ${spotlight ? 'h-full w-full' : 'h-36 min-w-[190px] flex-1 md:h-44'}`}>
    {track ? <MediaElement key={`${participant.session_id}-${showScreen ? 'screen' : 'camera'}`} track={track} muted={local || showScreen} /> : <div className="absolute inset-0 grid place-items-center bg-[var(--editor-surface)]"><div className="grid h-20 w-20 place-items-center rounded-full bg-[var(--brand-primary)] text-2xl font-semibold text-white shadow-xl">{initials(name)}</div></div>}
    {!local && trackOf(participant, 'audio') && <MediaElement track={trackOf(participant, 'audio')} audio />}
    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/75 to-transparent p-3 pt-9">
      <span className="truncate text-sm font-medium text-white">{name}{local ? ' (you)' : ''}{showScreen ? ' · sharing screen' : ''}</span>
      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-black/40 px-2 py-1 text-[11px] text-white"><MicOff className="h-3.5 w-3.5" />{muted ? 'Muted' : 'Live'}</span>
    </div>
    {participant.networkQualityState && local && <div className="absolute right-3 top-3 rounded-full bg-black/45 p-2 text-white" title={`Connection ${participant.networkQualityState}`}><Network className={`h-4 w-4 ${participant.networkQualityState === 'bad' ? 'text-rose-300' : participant.networkQualityState === 'warning' ? 'text-amber-300' : 'text-emerald-300'}`} /></div>}
  </div>;
}

function MeetingRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const { socket } = useSocket();
  const callRef = useRef(null);
  const providerRef = useRef(null);
  const pendingYjsChunksRef = useRef(new Map());
  const bindingRef = useRef(null);
  const editorRef = useRef(null);
  const ydocRef = useRef(null);
  const codeTimerRef = useRef(null);
  const yjsUpdateTimerRef = useRef(null);
  const pendingYjsUpdatesRef = useRef([]);
  const notesTimerRef = useRef(null);
  const sharedNotesTimerRef = useRef(null);
  const eventHandlersRef = useRef([]);
  const [meeting, setMeeting] = useState(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [participants, setParticipants] = useState([]);
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [duplicateTab, setDuplicateTab] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [deviceError, setDeviceError] = useState('');
  const [devices, setDevices] = useState({ audioinput: [], videoinput: [], audiooutput: [] });
  const [selectedMic, setSelectedMic] = useState('');
  const [selectedCamera, setSelectedCamera] = useState('');
  const [selectedSpeaker, setSelectedSpeaker] = useState('');
  const [activeTab, setActiveTab] = useState('chat');
  const [panelOpen, setPanelOpen] = useState(false);
  const [chat, setChat] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sharedNotes, setSharedNotes] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [notesDirty, setNotesDirty] = useState(false);
  const [sharedDirty, setSharedDirty] = useState(false);
  const [notesStatus, setNotesStatus] = useState('');
  const [codeState, setCodeState] = useState({ language: 'javascript', code: '' });
  const [prompt, setPrompt] = useState('');
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState(null);
  const [running, setRunning] = useState(false);
  const [fontSize, setFontSize] = useState(14);
  const [focusMode, setFocusMode] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [quality, setQuality] = useState('unknown');
  const [activeSpeakerId, setActiveSpeakerId] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [callEnded, setCallEnded] = useState(false);
  const [endForEveryone, setEndForEveryone] = useState(false);
  const [feedback, setFeedback] = useState({ clarity: 5, helpfulness: 5, punctuality: 5, comment: '' });
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');

  const localParticipant = participants.find(participant => participant.local);
  const remoteParticipants = participants.filter(participant => !participant.local);
  const screenSharer = participants.find(participant => trackOf(participant, 'screenVideo')?.readyState === 'live');
  const isStudentSession = meeting?.type === 'session' && user?.role === 'STUDENT';
  const isRecruiter = user?.role === 'RECRUITER';

  const refreshMeeting = useCallback(async () => {
    setPageLoading(true);
    setPageError('');
    try {
      const { data } = await api.get(`/meetings/${id}`);
      setMeeting(data);
      setChat(data.chat || []);
      setSharedNotes(data.sharedNotes || '');
      setPersonalNotes(data.personalNotes || '');
      setCodeState({ language: data.code?.language || 'javascript', code: data.code?.code || '' });
      setPrompt(data.prompt || '');
    } catch (error) {
      setPageError(error.response?.data?.message || 'Could not open this meeting.');
    } finally { setPageLoading(false); }
  }, [id]);

  useEffect(() => { refreshMeeting(); }, [refreshMeeting]);

  useEffect(() => {
    if (!meeting?.id || !user?._id) return undefined;
    const key = `devswap-meeting-tab:${user._id}:${meeting.id}`;
    const owner = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const read = () => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
    const write = value => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Continue if browser storage is unavailable. */ } };
    const current = read();
    if (current?.owner && current.owner !== owner && current.expires > Date.now()) setDuplicateTab(true);
    else write({ owner, expires: Date.now() + 15000 });
    const heartbeat = setInterval(() => {
      const active = read();
      if (active?.owner && active.owner !== owner && active.expires > Date.now()) setDuplicateTab(true);
      else {
        setDuplicateTab(false);
        write({ owner, expires: Date.now() + 15000 });
      }
    }, 5000);
    const onStorage = event => {
      if (event.key !== key) return;
      const active = read();
      setDuplicateTab(Boolean(active?.owner && active.owner !== owner && active.expires > Date.now()));
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('storage', onStorage);
      if (read()?.owner === owner) { try { localStorage.removeItem(key); } catch { /* No persistent lock to clear. */ } }
    };
  }, [meeting?.id, user?._id]);

  const syncParticipants = useCallback(() => {
    const call = callRef.current;
    if (!call) return;
    setParticipants(Object.values(call.participants() || {}));
    const local = call.participants()?.local;
    if (local?.networkQualityState) setQuality(local.networkQualityState);
  }, []);

  useEffect(() => {
    const call = Daily.createCallObject({ audioSource: false, videoSource: false, subscribeToTracksAutomatically: true });
    callRef.current = call;
    const update = () => syncParticipants();
    const onJoined = () => {
      setJoined(true);
      setJoining(false);
      syncParticipants();
      if (ydocRef.current) call.sendAppMessage({ kind: 'yjs-sync-request', stateVector: toBase64(Y.encodeStateVector(ydocRef.current)) }, '*');
    };
    const onLeft = () => {
      setJoined(false);
      syncParticipants();
      api.get(`/meetings/${id}`).then(({ data }) => {
        if (data.status === 'completed') {
          setMeeting(current => current ? { ...current, status: 'completed' } : current);
          setCallEnded(true);
        }
      }).catch(() => {});
    };
    const onAppMessage = event => {
      const data = event?.data;
      if (!data || typeof data !== 'object') return;
      if (data.kind === 'chat' && data.message) setChat(current => current.some(item => item.id === data.message.id) ? current : [...current, data.message].slice(-100));
      if (data.kind === 'shared-notes' && typeof data.value === 'string') setSharedNotes(data.value);
      if (data.kind === 'language' && LANGUAGES.some(([key]) => key === data.value)) setCodeState(current => ({ ...current, language: data.value }));
      if (data.kind === 'prompt' && typeof data.value === 'string') setPrompt(data.value);
      if (data.kind === 'yjs-sync-request' && ydocRef.current && typeof data.stateVector === 'string') {
        try { sendYjsBytes(call, 'update', Y.encodeStateAsUpdate(ydocRef.current, fromBase64(data.stateVector))); } catch { /* Ignore malformed peer payloads. */ }
      }
      if (data.kind === 'yjs-chunk' && typeof data.stream === 'string' && ['update', 'awareness'].includes(data.type)
        && Number.isInteger(data.index) && Number.isInteger(data.total) && data.total > 0 && data.total <= 512
        && data.index >= 0 && data.index < data.total && typeof data.data === 'string' && data.data.length <= 900) {
        const chunks = pendingYjsChunksRef.current;
        let stream = chunks.get(data.stream);
        if (!stream) { stream = { type: data.type, parts: new Array(data.total), received: 0, createdAt: Date.now() }; chunks.set(data.stream, stream); }
        if (stream.parts.length === data.total && stream.type === data.type && stream.parts[data.index] === undefined) {
          stream.parts[data.index] = data.data;
          stream.received += 1;
        }
        if (stream.received === data.total) {
          chunks.delete(data.stream);
          try {
            const bytes = fromBase64(stream.parts.join(''));
            if (stream.type === 'update' && ydocRef.current) Y.applyUpdate(ydocRef.current, bytes, REMOTE_YJS_ORIGIN);
            if (stream.type === 'awareness' && providerRef.current?.awareness) applyAwarenessUpdate(providerRef.current.awareness, bytes, REMOTE_YJS_ORIGIN);
          } catch { /* Ignore an incomplete or invalid update; the next sync request repairs it. */ }
        }
        for (const [key, value] of chunks) if (Date.now() - value.createdAt > 30000) chunks.delete(key);
      }
    };
    const onError = event => {
      const message = event?.errorMsg || event?.error?.msg || 'The call had a connection issue. Check your camera, microphone, or network and try again.';
      setDeviceError(message);
      setJoining(false);
    };
    const handlers = [
      ['participant-joined', update], ['participant-updated', update], ['participant-left', update],
      ['track-started', update], ['track-stopped', update], ['joined-meeting', onJoined], ['left-meeting', onLeft],
      ['network-quality-change', update], ['active-speaker-change', event => setActiveSpeakerId(event.activeSpeaker?.peerId || '')], ['local-screen-share-started', () => setSharing(true)],
      ['local-screen-share-stopped', () => setSharing(false)], ['local-screen-share-canceled', () => setSharing(false)],
      ['app-message', onAppMessage], ['error', onError], ['nonfatal-error', onError]
    ];
    handlers.forEach(([name, handler]) => call.on(name, handler));
    eventHandlersRef.current = handlers;
    return () => {
      clearTimeout(yjsUpdateTimerRef.current);
      handlers.forEach(([name, handler]) => call.off(name, handler));
      call.leave().catch(() => {});
      call.destroy();
      bindingRef.current?.destroy?.();
      bindingRef.current = null;
      providerRef.current?.destroy?.();
      providerRef.current = null;
      ydocRef.current?.destroy?.();
      ydocRef.current = null;
      callRef.current = null;
    };
  }, [syncParticipants]);

  useEffect(() => {
    if (!meeting || !socket) return undefined;
    const identity = { meetingId: meeting.id, meetingType: meeting.type };
    socket.emit('join:meeting', identity);
    const handleMessage = message => setChat(current => current.some(item => item.id === message.id) ? current : [...current, message].slice(-100));
    const handleNotes = event => { if (typeof event.sharedNotes === 'string') setSharedNotes(event.sharedNotes); };
    const handlePrompt = event => { if (typeof event.prompt === 'string') setPrompt(event.prompt); };
    const handleEnded = () => {
      setMeeting(current => current ? { ...current, status: 'completed' } : current);
      callRef.current?.leave().catch(() => {});
      setCallEnded(true);
    };
    socket.on('meeting:message', handleMessage);
    socket.on('meeting:shared-notes', handleNotes);
    socket.on('meeting:prompt', handlePrompt);
    socket.on('meeting:ended', handleEnded);
    return () => {
      socket.emit('leave:meeting', identity);
      socket.off('meeting:message', handleMessage);
      socket.off('meeting:shared-notes', handleNotes);
      socket.off('meeting:ended', handleEnded);
    };
  }, [meeting?.id, meeting?.type, socket]);

  useEffect(() => {
    if (!meeting?.id || meeting.status !== 'accepted' || !joined) return undefined;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [joined, meeting?.id, meeting?.status]);

  useEffect(() => {
    if (!notesDirty || !meeting) return undefined;
    setNotesStatus('Saving…');
    clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(async () => {
      try {
        await api.put(`/meetings/${meeting.id}/notes`, { content: personalNotes });
        setNotesDirty(false);
        setNotesStatus('Saved privately');
      } catch { setNotesStatus('Could not save. Check your connection.'); }
    }, 650);
    return () => clearTimeout(notesTimerRef.current);
  }, [personalNotes, notesDirty, meeting?.id]);

  useEffect(() => {
    if (!sharedDirty || !meeting) return undefined;
    clearTimeout(sharedNotesTimerRef.current);
    sharedNotesTimerRef.current = setTimeout(async () => {
      try {
        await api.put(`/meetings/${meeting.id}/state`, { sharedNotes });
        callRef.current?.sendAppMessage({ kind: 'shared-notes', value: sharedNotes }, '*');
        setSharedDirty(false);
        setNotesStatus('Shared notes saved');
      } catch { setNotesStatus('Could not save shared notes.'); }
    }, 650);
    return () => clearTimeout(sharedNotesTimerRef.current);
  }, [sharedNotes, sharedDirty, meeting?.id]);

  useEffect(() => {
    if (!meeting || !codeState || !joined) return undefined;
    clearTimeout(codeTimerRef.current);
    codeTimerRef.current = setTimeout(async () => {
      const code = editorRef.current?.getValue?.() ?? codeState.code;
      try { await api.put(`/meetings/${meeting.id}/state`, { code: { ...codeState, code } }); }
      catch { setOutput(current => current || { stderr: 'Changes are currently offline; reconnect to save the code snapshot.', status: 'Not saved' }); }
    }, 900);
    return () => clearTimeout(codeTimerRef.current);
  }, [codeState, meeting?.id, joined]);

  const prepareMedia = async () => {
    const call = callRef.current;
    if (!call) return;
    setDeviceError('');
    try {
      await call.startCamera();
      const result = await call.enumerateDevices();
      const list = result?.devices || [];
      setDevices({
        audioinput: list.filter(device => device.kind === 'audioinput'),
        videoinput: list.filter(device => device.kind === 'videoinput'),
        audiooutput: list.filter(device => device.kind === 'audiooutput')
      });
      const local = call.participants()?.local;
      setCameraOn(Boolean(local?.video));
      setMicOn(Boolean(local?.audio));
      setPreviewReady(true);
      syncParticipants();
    } catch (error) {
      const denied = error?.type === 'permissions' || /permission|denied/i.test(error?.message || '');
      setCameraOn(false);
      setMicOn(false);
      setDeviceError(denied
        ? 'Camera or microphone access is blocked. Allow access in your browser’s site settings, then retry.'
        : error?.message || 'No camera or microphone was found. You can still join with both switched off.');
      setPreviewReady(true);
    }
  };

  const changeDevice = async (kind, value) => {
    if (!callRef.current) return;
    if (kind === 'audiooutput') {
      setSelectedSpeaker(value);
      try { await callRef.current.setOutputDeviceAsync({ outputDeviceId: value }); }
      catch (error) { setDeviceError(error?.message || 'Could not select that speaker.'); }
      return;
    }
    if (kind === 'audioinput') setSelectedMic(value);
    if (kind === 'videoinput') setSelectedCamera(value);
    try {
      await callRef.current.setInputDevicesAsync({
        ...(kind === 'audioinput' ? { audioDeviceId: value } : { audioDeviceId: selectedMic || undefined }),
        ...(kind === 'videoinput' ? { videoDeviceId: value } : { videoDeviceId: selectedCamera || undefined })
      });
      syncParticipants();
    } catch (error) { setDeviceError(error?.message || 'Could not select that device.'); }
  };

  const joinCall = async () => {
    if (!meeting || !callRef.current || joining) return;
    setJoining(true);
    setDeviceError('');
    try {
      if (cameraOn && !previewReady) await prepareMedia();
      const { data } = await api.post(`/meetings/${meeting.id}/token`);
      const local = callRef.current.participants()?.local;
      const audioEnabled = Boolean(local?.audio ?? micOn);
      const videoEnabled = Boolean(local?.video ?? cameraOn);
      await callRef.current.join({
        url: data.roomUrl,
        token: data.token,
        userName: meeting.self.name,
        startAudioOff: !audioEnabled,
        startVideoOff: !videoEnabled
      });
      setJoined(true);
      syncParticipants();
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Could not join this meeting.';
      setDeviceError(message);
      setJoining(false);
    }
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    callRef.current?.setLocalAudio(next);
  };
  const toggleCamera = () => {
    const next = !cameraOn;
    setCameraOn(next);
    callRef.current?.setLocalVideo(next);
  };
  const startScreenShare = async () => {
    if (!Daily.supportedBrowser()?.supportsScreenShare) {
      setDeviceError('Screen sharing is not supported in this browser. Try the latest Chrome, Edge, or Firefox.');
      return;
    }
    try { await callRef.current?.startScreenShare(); }
    catch (error) { setDeviceError(error?.message || 'Screen sharing was blocked. Check browser permissions.'); }
  };

  const sendChat = async event => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !meeting || sending) return;
    setSending(true);
    try {
      const { data } = await api.post(`/meetings/${meeting.id}/messages`, { body });
      const message = data.message;
      setChat(current => current.some(item => item.id === message.id) ? current : [...current, message].slice(-100));
      callRef.current?.sendAppMessage({ kind: 'chat', message }, '*');
      setDraft('');
    } catch (error) { setPageError(error.response?.data?.message || 'Message could not be sent.'); }
    finally { setSending(false); }
  };

  const sendPrompt = async value => {
    setPrompt(value);
    try {
      await api.put(`/meetings/${meeting.id}/state`, { prompt: value });
      callRef.current?.sendAppMessage({ kind: 'prompt', value }, '*');
    } catch { setPageError('Could not save the interview prompt.'); }
  };

  const handleEditorMount = (editor, monaco) => {
    editorRef.current = editor;
    if (!meeting?.collaborationId || providerRef.current) return;
    try {
      const doc = new Y.Doc();
      ydocRef.current = doc;
      const awareness = new Awareness(doc);
      const provider = { awareness, destroy: () => awareness.destroy() };
      providerRef.current = provider;
      const hue = [...meeting.self.name].reduce((value, char) => (value * 33 + char.charCodeAt(0)) % 360, 0);
      awareness.setLocalStateField('user', { name: meeting.self.name, color: `hsl(${hue} 78% 58%)`, colorLight: `hsl(${hue} 85% 90%)` });
      const sharedText = doc.getText('monaco');
      const onDocUpdate = (update, origin) => {
        if (origin === REMOTE_YJS_ORIGIN) return;
        pendingYjsUpdatesRef.current.push(update);
        clearTimeout(yjsUpdateTimerRef.current);
        yjsUpdateTimerRef.current = setTimeout(() => {
          const updates = pendingYjsUpdatesRef.current.splice(0);
          if (updates.length) sendYjsBytes(callRef.current, 'update', Y.mergeUpdates(updates));
        }, 35);
      };
      const onAwarenessUpdate = ({ added, updated, removed }, origin) => {
        if (origin !== REMOTE_YJS_ORIGIN) sendYjsBytes(callRef.current, 'awareness', encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed]));
      };
      doc.on('update', onDocUpdate);
      awareness.on('update', onAwarenessUpdate);
      const seedCode = codeState.code || STARTER_CODE;
      if (meeting.self.id.localeCompare(meeting.peer.id) < 0 && sharedText.length === 0) sharedText.insert(0, seedCode);
      const requestSync = () => callRef.current?.sendAppMessage({ kind: 'yjs-sync-request', stateVector: toBase64(Y.encodeStateVector(doc)) }, '*');
      requestSync();
      const syncTimer = setTimeout(requestSync, 1000);
      provider.destroy = () => {
        clearTimeout(syncTimer);
        doc.off('update', onDocUpdate);
        awareness.off('update', onAwarenessUpdate);
        awareness.destroy();
      };
      const model = editor.getModel();
      if (model) bindingRef.current = new MonacoBinding(sharedText, model, new Set([editor]), awareness);
      editor.focus();
    } catch (error) {
      setPageError(`Live code sync could not start: ${error.message}`);
    }
  };

  const runCode = async () => {
    if (!meeting || running) return;
    const code = editorRef.current?.getValue?.() || codeState.code;
    setRunning(true);
    setOutput({ status: 'Running…', stdout: '', stderr: '' });
    try {
      const { data } = await api.post(`/meetings/${meeting.id}/run`, { code, language: codeState.language, stdin });
      setOutput(data);
    } catch (error) {
      setOutput({ status: 'Could not run', stderr: error.response?.data?.message || 'The code runner is unavailable.' });
    } finally { setRunning(false); }
  };

  const leaveCall = async (endForAll = false) => {
    if (endForAll && !window.confirm(meeting.type === 'session' ? 'End this session for both peers?' : 'End this interview for both participants?')) return;
    setEndForEveryone(endForAll);
    try {
      const { data } = await api.post(`/meetings/${meeting.id}/leave`, { endForEveryone: endForAll });
      if (data.reputation?.[user._id]) updateUser({ reputation: data.reputation[user._id], badges: data.reputation[user._id].badges || user.badges });
      if (data.completed) setMeeting(current => ({ ...current, status: 'completed' }));
      await callRef.current?.leave();
      setCallEnded(true);
      setJoined(false);
    } catch (error) {
      setPageError(error.response?.data?.message || 'Could not leave the call.');
      setEndForEveryone(false);
    }
  };

  useEffect(() => {
    const onKeyDown = event => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target?.isContentEditable) return;
      if (event.key.toLowerCase() === 'm' && joined) toggleMic();
      if (event.key.toLowerCase() === 'v' && joined) toggleCamera();
      if (event.key === 'Escape' && focusMode) setFocusMode(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [joined, micOn, cameraOn, focusMode]);

  const handleFeedback = async event => {
    event.preventDefault();
    setFeedbackError('');
    try {
      await api.post('/ratings', { sessionId: meeting.id, rateeId: meeting.peer.id, ...feedback });
      setFeedbackSaved(true);
    } catch (error) { setFeedbackError(error.response?.data?.message || 'Could not save feedback.'); }
  };

  const downloadNotes = () => {
    const text = `# ${meeting?.title || 'DevSwap meeting'}\n\n${prettyTime(meeting?.schedule)}\n\n## Private notes\n\n${personalNotes}\n\n## Shared notes\n\n${sharedNotes}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `devswap-meeting-${meeting.id}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const openTab = tab => {
    setActiveTab(tab);
    setPanelOpen(current => current && activeTab === tab ? false : true);
  };

  if (pageLoading) return <div className="grid min-h-screen place-items-center bg-[var(--surface-page)] text-[var(--color-ink)]"><LoaderCircle className="h-6 w-6 animate-spin text-[var(--brand-primary)]" /></div>;
  if (pageError && !meeting) return <div className="grid min-h-screen place-items-center bg-[var(--surface-page)] p-6 text-[var(--color-ink)]"><div className="max-w-md text-center"><h1 className="text-xl font-bold">Meeting unavailable</h1><p className="mt-2 text-sm text-gray-500">{pageError}</p><Link className="mt-5 inline-flex rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white" to={isRecruiter ? '/interviews' : '/sessions'}>Back to your sessions</Link></div></div>;
  if (!meeting) return null;

  const postCall = callEnded || meeting.status === 'completed' || meeting.status === 'cancelled';
  const peerParticipant = remoteParticipants[0];
  const videoParticipants = screenSharer ? [screenSharer, ...participants.filter(person => person.session_id !== screenSharer.session_id)] : participants;
  const mmss = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;

  if (postCall) return <main className="min-h-screen bg-[var(--surface-page)] px-5 py-12 text-[var(--color-ink)] sm:px-8">
    <div className="mx-auto max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-wollo sm:p-10">
      <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--brand-primary)] text-sm font-bold text-white">DS</div><div><p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary)]">DevSwap meeting</p><h1 className="text-2xl font-bold">{meeting.status === 'completed' ? 'Meeting complete' : 'You left the meeting'}</h1></div></div>
      <p className="mt-5 text-lg font-semibold">{meeting.title}</p><p className="mt-1 text-sm text-gray-500">{prettyTime(meeting.schedule)} · {mmss}</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2"><section className="rounded-2xl bg-[var(--surface-muted)] p-4"><h2 className="text-sm font-semibold">Your private notes</h2><p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{personalNotes || 'No private notes saved.'}</p></section><section className="rounded-2xl bg-[var(--surface-muted)] p-4"><h2 className="text-sm font-semibold">Shared notes</h2><p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">{sharedNotes || 'No shared notes saved.'}</p></section></div>
      {isStudentSession && meeting.status === 'completed' && !feedbackSaved && <form onSubmit={handleFeedback} className="mt-6 space-y-4 rounded-2xl border border-[var(--border-subtle)] p-4"><div><h2 className="font-semibold">Share feedback about {meeting.peer.name}</h2><p className="mt-1 text-sm text-gray-500">Your rating helps keep peer sessions useful and updates their Skill Passport reputation.</p></div>{[['clarity', 'Teaching clarity'], ['helpfulness', 'Helpfulness'], ['punctuality', 'Punctuality']].map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><select value={feedback[key]} onChange={event => setFeedback(current => ({ ...current, [key]: Number(event.target.value) }))} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm">{[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></label>)}<textarea value={feedback.comment} onChange={event => setFeedback(current => ({ ...current, comment: event.target.value }))} maxLength={1000} placeholder="Optional note for your peer" className="min-h-20 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-sm" />{feedbackError && <p role="alert" className="text-sm text-rose-600">{feedbackError}</p>}<button className="rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white">Submit feedback</button></form>}
      {feedbackSaved && <p role="status" className="mt-6 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Feedback saved to the peer’s reputation.</p>}
      <div className="mt-7 flex flex-wrap gap-3"><button onClick={downloadNotes} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold"><Download className="h-4 w-4"/>Export notes</button><Link to={meeting.type === 'interview' ? '/interviews' : '/sessions'} className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft className="h-4 w-4"/>Back to {meeting.type === 'interview' ? 'interviews' : 'sessions'}</Link></div>
    </div>
  </main>;

  if (meeting.status !== 'accepted') return <div className="grid min-h-screen place-items-center bg-[var(--surface-page)] p-6 text-[var(--color-ink)]"><div className="max-w-md text-center"><h1 className="text-xl font-bold">This meeting is not active</h1><p className="mt-2 text-sm text-gray-500">It may be waiting for a response or have been cancelled.</p><Link className="mt-5 inline-flex rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-white" to={meeting.type === 'interview' ? '/interviews' : '/sessions'}>Return</Link></div></div>;

  const sharedEditor = <div className="flex h-full min-h-0 flex-col bg-[var(--editor-base)]">
    {meeting.type === 'interview' && <div className="border-b border-white/10 px-4 py-3">{isRecruiter ? <textarea value={prompt} onChange={event => sendPrompt(event.target.value)} placeholder="Interview question or coding prompt…" className="min-h-14 w-full resize-y bg-transparent text-sm text-white placeholder:text-white/40 focus:outline-none" /> : <div><p className="text-[11px] font-semibold uppercase tracking-wide text-white/50">Interview prompt</p><p className="mt-1 whitespace-pre-wrap text-sm text-white">{prompt || 'The interviewer has not added a prompt yet.'}</p></div>}</div>}
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3">
      <div className="flex items-center gap-2"><Code2 className="h-4 w-4 text-violet-300"/><select value={codeState.language} onChange={event => { const language = event.target.value; setCodeState(current => ({ ...current, language })); callRef.current?.sendAppMessage({ kind: 'language', value: language }, '*'); }} className="rounded-lg border border-white/10 bg-[var(--editor-surface)] px-2.5 py-1.5 text-xs text-white">{LANGUAGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button title="Decrease editor text" onClick={() => setFontSize(size => Math.max(11, size - 1))} className="rounded px-2 text-white/70 hover:bg-white/10">A−</button><button title="Increase editor text" onClick={() => setFontSize(size => Math.min(20, size + 1))} className="rounded px-2 text-white/70 hover:bg-white/10">A+</button></div>
      <button disabled={running || codeState.language === 'plaintext'} onClick={runCode} className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"><Sparkles className="h-3.5 w-3.5"/>{running ? 'Running…' : 'Run'}</button>
    </div>
    <div className="min-h-0 flex-1"><React.Suspense fallback={<div className="grid h-full place-items-center text-sm text-white/50">Loading editor…</div>}><Editor height="100%" language={codeState.language} theme="vs-dark" options={{ fontSize, minimap: { enabled: false }, scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true, padding: { top: 12 }, glyphMargin: true }} onMount={handleEditorMount} onChange={value => setCodeState(current => ({ ...current, code: value || '' }))} /></React.Suspense></div>
    <div className="grid h-28 shrink-0 grid-cols-2 gap-2 border-t border-white/10 p-2"><label className="flex min-h-0 flex-col gap-1 text-[11px] text-white/50">Input<textarea value={stdin} onChange={event => setStdin(event.target.value)} placeholder="stdin" className="min-h-0 flex-1 resize-none rounded-lg bg-[var(--editor-surface)] p-2 font-mono text-xs text-white placeholder:text-white/30" /></label><div className="flex min-h-0 flex-col gap-1 text-[11px] text-white/50"><div className="flex justify-between"><span>Output · {output?.status || 'Ready'}</span>{output?.runtime && <span>{output.runtime}s</span>}</div><pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-lg bg-[var(--editor-panel)] p-2 font-mono text-xs text-emerald-300">{output ? `${output.stdout || ''}${output.stderr ? `\n${output.stderr}` : ''}` : 'Run code to see the result.'}</pre></div></div>
  </div>;

  const activePanel = <>
    {activeTab === 'chat' && <div className="flex h-full min-h-0 flex-col"><div className="flex-1 space-y-3 overflow-y-auto p-4">{chat.map(message => <article key={message.id} className={`max-w-[90%] rounded-2xl p-3 text-sm ${message.user_id === user._id ? 'ml-auto bg-[var(--brand-primary)] text-white' : 'bg-[var(--surface-muted)] text-[var(--color-ink)]'}`}><p className="mb-1 text-[11px] font-semibold opacity-70">{message.user_name}</p><p className="whitespace-pre-wrap break-words">{message.body}</p><time className="mt-1 block text-right text-[10px] opacity-60">{new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></article>)}{chat.length === 0 && <p className="py-10 text-center text-sm text-gray-500">Messages for this meeting will appear here.</p>}</div><form onSubmit={sendChat} className="flex gap-2 border-t border-[var(--border-subtle)] p-3"><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} placeholder="Message your peer…" className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--color-ink)]"/><button disabled={sending || !draft.trim()} aria-label="Send message" className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--brand-primary)] text-white disabled:opacity-50"><Send className="h-4 w-4"/></button></form></div>}
    {activeTab === 'notes' && <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-4"><div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-[var(--color-ink)]">Private notes</h3><span className="text-[11px] text-gray-500">{notesStatus || 'Only you can see these'}</span></div><textarea value={personalNotes} onChange={event => { setPersonalNotes(event.target.value); setNotesDirty(true); }} placeholder={'# Today\n\nKey ideas, examples, and follow-ups…'} className="min-h-48 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-sm text-[var(--color-ink)]" /></div><div><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold text-[var(--color-ink)]">Shared notes</h3><span className="text-[11px] text-gray-500">Visible to both participants</span></div><textarea value={sharedNotes} onChange={event => { setSharedNotes(event.target.value); setSharedDirty(true); }} placeholder="Decisions and next steps…" className="min-h-36 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-sm text-[var(--color-ink)]" /></div><button onClick={downloadNotes} className="inline-flex w-fit items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)]"><Download className="h-3.5 w-3.5"/>Export Markdown</button></div>}
    {activeTab === 'code' && sharedEditor}
    {activeTab === 'people' && <div className="space-y-3 p-4"><PersonRow person={meeting.self} local /><PersonRow person={meeting.peer} participant={peerParticipant} /><div className="mt-4 rounded-xl bg-[var(--surface-muted)] p-3 text-xs text-gray-500">{quality === 'good' ? 'Your connection is good.' : quality === 'warning' ? 'Your network may be unstable.' : quality === 'bad' ? 'Poor connection. Try moving closer to your router.' : 'Connection quality is being checked.'}</div></div>}
  </>;

  return <main className="relative flex h-[100dvh] flex-col overflow-hidden bg-[var(--editor-base)] font-sans text-white">
    <header className="z-10 flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[var(--editor-panel)] px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3"><Link to={meeting.type === 'interview' ? '/interviews' : '/sessions'} aria-label="Back" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white/70 hover:bg-white/10"><ArrowLeft className="h-4 w-4"/></Link><div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--brand-primary)] text-xs font-bold">DS</div><div className="min-w-0"><h1 className="truncate text-sm font-semibold">{meeting.type === 'interview' ? 'Interview' : 'Peer session'} · {meeting.title}</h1><p className="hidden text-[11px] text-white/50 sm:block">{meeting.peer.name}{meeting.peer.college ? ` · ${meeting.peer.college}` : meeting.peer.company ? ` · ${meeting.peer.company}` : ''}</p></div></div>
      <div className="flex shrink-0 items-center gap-2 text-xs text-white/65"><span className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 sm:inline-flex ${joined ? 'bg-emerald-500/10 text-emerald-300' : 'bg-white/5'}`}><span className={`h-1.5 w-1.5 rounded-full ${joined ? 'bg-emerald-400' : 'bg-white/40'}`}/>{joined ? 'Live' : prettyTime(meeting.schedule)}</span>{joined && <span className="font-mono text-white">{mmss}</span>}</div>
      <div className="flex items-center gap-2">{meeting.type === 'interview' && isRecruiter && joined && <button onClick={() => leaveCall(true)} className="hidden rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold sm:block">End interview</button>}<div className="hidden items-center gap-1 rounded-full bg-white/5 px-2 py-1 text-[11px] text-white/60 md:flex"><Network className="h-3.5 w-3.5"/>{quality}</div></div>
    </header>

    {pageError && <div role="alert" className="z-20 mx-3 mt-2 flex items-center justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-950/60 px-3 py-2 text-xs text-rose-100 sm:mx-5"><span>{pageError}</span><button onClick={() => setPageError('')} aria-label="Dismiss"><X className="h-4 w-4"/></button></div>}
    {deviceError && <div role="status" className="z-20 mx-3 mt-2 flex items-start justify-between gap-3 rounded-xl border border-amber-300/25 bg-amber-950/50 px-3 py-2 text-xs text-amber-100 sm:mx-5"><span>{deviceError}</span><button onClick={() => setDeviceError('')} aria-label="Dismiss"><X className="h-4 w-4"/></button></div>}

    {!joined ? <section className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-4 sm:p-8">
      <div className="grid w-full max-w-5xl gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,.7fr)]">
        <div className="relative min-h-[260px] overflow-hidden rounded-3xl border border-white/10 bg-[var(--editor-panel)] sm:min-h-[380px]">{previewReady && localParticipant && trackOf(localParticipant, 'video') ? <VideoTile participant={localParticipant} spotlight /> : <div className="absolute inset-0 grid place-items-center"><div className="text-center"><div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[var(--brand-primary)] text-3xl font-semibold">{initials(meeting.self.name)}</div><p className="mt-4 text-sm text-white/65">{previewReady ? 'Camera preview unavailable' : 'Set up your camera and microphone'}</p></div></div>}<div className="absolute bottom-3 left-3 rounded-full bg-black/50 px-3 py-1 text-xs text-white">{meeting.self.name} · you</div></div>
        <div className="flex flex-col justify-center rounded-3xl border border-white/10 bg-[var(--editor-panel)] p-5 sm:p-7"><div className="mb-5"><p className="text-xs font-semibold uppercase tracking-wide text-violet-300">Ready to join?</p><h2 className="mt-2 text-2xl font-semibold">{meeting.title}</h2><p className="mt-2 text-sm text-white/55">{meeting.peer.name} · {prettyTime(meeting.schedule)}</p></div>
          <button onClick={previewReady ? toggleMic : prepareMedia} className={`mb-2 flex items-center justify-between rounded-xl px-4 py-3 text-sm ${micOn ? 'bg-white/5' : 'bg-rose-500/15 text-rose-200'}`}><span className="flex items-center gap-3">{micOn ? <Mic className="h-4 w-4"/> : <MicOff className="h-4 w-4"/>}Microphone</span><span>{micOn ? 'On' : 'Off'}</span></button>
          {devices.audioinput.length > 0 && <select aria-label="Microphone device" value={selectedMic} onChange={event => changeDevice('audioinput', event.target.value)} className="mb-2 rounded-lg border border-white/10 bg-[var(--editor-surface)] px-3 py-2 text-xs text-white"><option value="">Default microphone</option>{devices.audioinput.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}</select>}
          <button onClick={previewReady ? toggleCamera : prepareMedia} className={`mb-2 flex items-center justify-between rounded-xl px-4 py-3 text-sm ${cameraOn ? 'bg-white/5' : 'bg-rose-500/15 text-rose-200'}`}><span className="flex items-center gap-3">{cameraOn ? <Video className="h-4 w-4"/> : <VideoOff className="h-4 w-4"/>}Camera</span><span>{cameraOn ? 'On' : 'Off'}</span></button>
          {devices.videoinput.length > 0 && <select aria-label="Camera device" value={selectedCamera} onChange={event => changeDevice('videoinput', event.target.value)} className="mb-2 rounded-lg border border-white/10 bg-[var(--editor-surface)] px-3 py-2 text-xs text-white"><option value="">Default camera</option>{devices.videoinput.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Camera ${index + 1}`}</option>)}</select>}
          {devices.audiooutput.length > 0 && <select aria-label="Speaker device" value={selectedSpeaker} onChange={event => changeDevice('audiooutput', event.target.value)} className="mb-4 rounded-lg border border-white/10 bg-[var(--editor-surface)] px-3 py-2 text-xs text-white"><option value="">Default speaker</option>{devices.audiooutput.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Speaker ${index + 1}`}</option>)}</select>}
          {!previewReady && <button onClick={prepareMedia} className="mb-3 rounded-xl border border-white/10 px-4 py-3 text-sm font-medium hover:bg-white/5">Enable camera preview</button>}
          {duplicateTab && <p role="status" className="mb-2 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-100">This meeting is already open in another tab. Return there to join.</p>}
          <button disabled={duplicateTab || joining || (meeting.expiresAt && meeting.expiresAt < Date.now())} onClick={joinCall} className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{joining ? <><LoaderCircle className="h-4 w-4 animate-spin"/>Joining…</> : 'Join session'}</button>
          <p className="mt-3 flex items-center justify-center gap-1 text-center text-[11px] text-white/40"><ShieldCheck className="h-3.5 w-3.5"/>Private room for you and {meeting.peer.name}</p>
        </div>
      </div>
    </section> : <>
      <section className={`relative flex min-h-0 flex-1 gap-0 overflow-hidden ${panelOpen && !focusMode ? 'md:pr-[380px]' : ''}`}>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-5">
          {focusMode && <div className="mb-3 flex h-28 shrink-0 gap-2 overflow-x-auto">{participants.map(participant => <VideoTile key={participant.session_id} participant={participant} activeSpeaker={participant.session_id === activeSpeakerId}/>)}</div>}
          {focusMode ? sharedEditor : <div className="flex min-h-0 flex-1 flex-col gap-3">{screenSharer ? <><div className="min-h-0 flex-1"><VideoTile participant={screenSharer} spotlight/></div><div className="flex h-28 shrink-0 gap-2 overflow-x-auto">{participants.filter(participant => participant.session_id !== screenSharer.session_id).map(participant => <VideoTile key={participant.session_id} participant activeSpeaker={participant.session_id === activeSpeakerId}/>)}</div></> : <div className="flex min-h-0 flex-1 flex-wrap items-center justify-center gap-3">{videoParticipants.map((participant, index) => <VideoTile key={participant.session_id} participant spotlight={participants.length === 1} activeSpeaker={participant.session_id === activeSpeakerId}/>)}</div>}<div className="flex h-12 shrink-0 items-center justify-between gap-3 px-1 text-xs text-white/50"><span className="truncate">{screenSharer ? `${screenSharer.user_name} is presenting` : joined ? `In this meeting · ${participants.length}` : 'Waiting for the other participant to join'}</span>{sharing && <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/>You are sharing <button onClick={() => callRef.current?.stopScreenShare()} className="ml-1 underline">Stop</button></span>}</div></div>}
        </div>
        {panelOpen && !focusMode && <aside className="fixed inset-x-2 bottom-[76px] z-30 flex h-[52dvh] min-h-64 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl md:absolute md:inset-y-3 md:right-3 md:bottom-3 md:w-[360px] md:rounded-2xl">
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3"><div className="flex gap-1">{TABS.map(({ id: tab, label, icon: Icon }) => <button key={tab} onClick={() => setActiveTab(tab)} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium ${activeTab === tab ? 'bg-[var(--surface-muted)] text-[var(--color-ink)]' : 'text-gray-500 hover:bg-[var(--surface-muted)]'}`}><Icon className="h-3.5 w-3.5"/>{label}</button>)}</div><button onClick={() => setPanelOpen(false)} aria-label="Close panel" className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-[var(--surface-muted)]"><X className="h-4 w-4"/></button></div>
          <div className="min-h-0 flex-1">{activePanel}</div>
        </aside>}
      </section>
      <footer className="z-20 flex h-[68px] shrink-0 items-center justify-between border-t border-white/10 bg-[var(--editor-panel)] px-3 sm:px-6">
        <div className="hidden min-w-0 items-center gap-2 sm:flex"><div className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-xs font-semibold">{initials(meeting.self.name)}</div><div className="min-w-0"><p className="truncate text-xs font-semibold">{meeting.self.name}</p><p className="text-[10px] text-white/45">{meeting.type === 'interview' ? (isRecruiter ? 'Interviewer' : 'Candidate') : 'Peer'}</p></div></div>
        <div className="mx-auto flex items-center gap-2 sm:gap-3">
          <button onClick={toggleMic} title="Toggle microphone (M)" aria-label="Toggle microphone" className={`grid h-11 w-11 place-items-center rounded-full ${micOn ? 'bg-white/10 hover:bg-white/15' : 'bg-rose-600 hover:bg-rose-500'}`}>{micOn ? <Mic className="h-5 w-5"/> : <MicOff className="h-5 w-5"/>}</button>
          <button onClick={toggleCamera} title="Toggle camera (V)" aria-label="Toggle camera" className={`grid h-11 w-11 place-items-center rounded-full ${cameraOn ? 'bg-white/10 hover:bg-white/15' : 'bg-rose-600 hover:bg-rose-500'}`}>{cameraOn ? <Video className="h-5 w-5"/> : <VideoOff className="h-5 w-5"/>}</button>
          <button onClick={sharing ? () => callRef.current?.stopScreenShare() : startScreenShare} title="Share screen" aria-label={sharing ? 'Stop screen sharing' : 'Share screen'} className={`hidden h-11 w-11 place-items-center rounded-full sm:grid ${sharing ? 'bg-emerald-600' : 'bg-white/10 hover:bg-white/15'}`}><MonitorUp className="h-5 w-5"/></button>
          <button onClick={() => openTab('chat')} title="Open chat" aria-label="Open chat" className={`grid h-11 w-11 place-items-center rounded-full ${panelOpen && activeTab === 'chat' ? 'bg-[var(--brand-primary)]' : 'bg-white/10 hover:bg-white/15'}`}><MessageCircle className="h-5 w-5"/></button>
          <button onClick={() => openTab('notes')} title="Open notes" aria-label="Open notes" className={`hidden h-11 w-11 place-items-center rounded-full sm:grid ${panelOpen && activeTab === 'notes' ? 'bg-[var(--brand-primary)]' : 'bg-white/10 hover:bg-white/15'}`}><FileText className="h-5 w-5"/></button>
          <button onClick={() => { openTab('code'); setFocusMode(false); }} title="Open shared code" aria-label="Open code" className={`hidden h-11 w-11 place-items-center rounded-full sm:grid ${panelOpen && activeTab === 'code' ? 'bg-[var(--brand-primary)]' : 'bg-white/10 hover:bg-white/15'}`}><Code2 className="h-5 w-5"/></button>
          <button onClick={() => openTab('people')} title="Participants" aria-label="Participants" className={`hidden h-11 w-11 place-items-center rounded-full md:grid ${panelOpen && activeTab === 'people' ? 'bg-[var(--brand-primary)]' : 'bg-white/10 hover:bg-white/15'}`}><Users className="h-5 w-5"/></button>
          <button onClick={() => setFocusMode(value => !value)} title={focusMode ? 'Exit code focus' : 'Focus on code'} aria-label="Toggle code focus" className={`hidden h-11 w-11 place-items-center rounded-full lg:grid ${focusMode ? 'bg-[var(--brand-primary)]' : 'bg-white/10 hover:bg-white/15'}`}><Maximize2 className="h-5 w-5"/></button>
          <button onClick={() => leaveCall(false)} title="Leave call" aria-label="Leave call" className="grid h-11 w-14 place-items-center rounded-full bg-rose-600 hover:bg-rose-500"><PhoneOff className="h-5 w-5"/></button>
        </div>
        <div className="flex min-w-0 justify-end">{meeting.type === 'session' || isRecruiter ? <button onClick={() => leaveCall(true)} title="End meeting for everyone" className="hidden rounded-lg border border-rose-400/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/10 md:block">End for all</button> : <span className="hidden text-xs text-white/40 md:inline">Interview host can end the room</span>}</div>
      </footer>
    </>}
  </main>;
}

function PersonRow({ person, local = false, participant }) {
  const muted = participant ? !participant.audio : false;
  const camera = participant ? Boolean(trackOf(participant, 'video')) : false;
  return <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] p-3 text-[var(--color-ink)]"><div className="grid h-10 w-10 place-items-center rounded-full bg-[var(--brand-primary)] text-xs font-semibold text-white">{initials(person?.name)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{person?.name || 'Participant'}{local ? ' (you)' : ''}</p><p className="text-xs text-gray-500">{person?.role || 'Participant'}</p></div>{participant && <span className="flex gap-2 text-gray-500">{muted ? <MicOff className="h-4 w-4"/> : <Mic className="h-4 w-4"/>}{camera ? <Video className="h-4 w-4"/> : <VideoOff className="h-4 w-4"/>}</span>}</div>;
}

export default MeetingRoomPage;
