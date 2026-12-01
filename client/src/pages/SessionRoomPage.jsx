import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import {
  Video,
  CalendarDays,
  Code2,
  ListTodo,
  FileText,
  Clock,
  Play,
  Pause,
  RotateCcw,
  Star,
  CheckCircle2,
  X,
  ShieldCheck,
  ChevronRight,
  Maximize2,
  PlayCircle
} from 'lucide-react';
import { getCalendarUrl, isMeetJoinOpen } from '../services/sessionLinks';
import { createGoogleMeetEvent } from '../services/googleMeet';

const STARTER_CODE = {
  javascript: `// DevSwap Live Collaborative Session\n// Topic: Two Pointers / Dynamic Programming\n\nfunction maxSubArray(nums) {\n  let maxSum = nums[0];\n  let currentSum = nums[0];\n  \n  for (let i = 1; i < nums.length; i++) {\n    currentSum = Math.max(nums[i], currentSum + nums[i]);\n    maxSum = Math.max(maxSum, currentSum);\n  }\n  \n  return maxSum;\n}\n\nconsole.log("Max Subarray Sum:", maxSubArray([-2,1,-3,4,-1,2,1,-5,4]));\n`,
  python: `# DevSwap Live Collaborative Session\n# Topic: Two Pointers / Dynamic Programming\n\ndef max_sub_array(nums):\n    max_sum = nums[0]\n    current_sum = nums[0]\n    \n    for num in nums[1:]:\n        current_sum = max(num, current_sum + num)\n        max_sum = max(max_sum, current_sum)\n        \n    return max_sum\n\nprint("Max Subarray Sum:", max_sub_array([-2,1,-3,4,-1,2,1,-5,4]))\n`,
  java: `// DevSwap Live Collaborative Session\npublic class Solution {\n    public static int maxSubArray(int[] nums) {\n        int maxSum = nums[0];\n        int currentSum = nums[0];\n        for (int i = 1; i < nums.length; i++) {\n            currentSum = Math.max(nums[i], currentSum + nums[i]);\n            maxSum = Math.max(maxSum, currentSum);\n        }\n        return maxSum;\n    }\n    public static void main(String[] args) {\n        System.out.println("Result: " + maxSubArray(new int[]{-2,1,-3,4,-1,2,1,-5,4}));\n    }\n}\n`,
  cpp: `// DevSwap Live Collaborative Session\n#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint maxSubArray(vector<int>& nums) {\n    int maxSum = nums[0];\n    int currentSum = nums[0];\n    for (size_t i = 1; i < nums.size(); i++) {\n        currentSum = max(nums[i], currentSum + nums[i]);\n        maxSum = max(maxSum, currentSum);\n    }\n    return maxSum;\n}\n\nint main() {\n    vector<int> nums = {-2,1,-3,4,-1,2,1,-5,4};\n    cout << "Max Subarray: " << maxSubArray(nums) << endl;\n    return 0;\n}\n`
};

function runJavaScriptInSandbox(code) {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none;border:0';
    frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; frame-src 'none'"><script>
      const stringify = value => {
        if (typeof value === 'string') return value;
        try { return JSON.stringify(value, (_, item) => typeof item === 'bigint' ? String(item) : item); }
        catch { return String(value); }
      };
      window.addEventListener('message', event => {
        if (event.data?.type !== 'run') return;
        const id = event.data.id;
        const send = (type, value) => parent.postMessage({ devswapRunId: id, type, value }, '*');
        const safeConsole = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map(level => [level, (...args) => send('output', args.map(stringify).join(' '))]));
        try {
          (new Function('console', event.data.code))(safeConsole);
          send('done');
        } catch (error) {
          send('error', error?.stack || error?.message || String(error));
        }
      });
    <\/script>`;

    const runId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const output = [];
    let settled = false;
    const onMessage = (event) => {
      if (event.source !== frame.contentWindow || event.data?.devswapRunId !== runId) return;
      if (event.data.type === 'output') output.push(event.data.value);
      if (event.data.type === 'error') finish(`Runtime Error: ${event.data.value}`);
      if (event.data.type === 'done') finish(output.join('\n') || 'Execution finished (no output).');
    };
    const finish = (result) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(timeout);
      frame.remove();
      resolve(result);
    };
    const timeout = setTimeout(() => finish('Execution stopped after 2 seconds.'), 2000);
    window.addEventListener('message', onMessage);
    frame.onload = () => frame.contentWindow.postMessage({ type: 'run', id: runId, code }, '*');
    document.body.appendChild(frame);
  });
}

export default function SessionRoomPage() {
  const { id: sessionId } = useParams();
  const { user, token, updateUser } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [meetBusy, setMeetBusy] = useState(false);
  const [meetMessage, setMeetMessage] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [checklist, setChecklist] = useState([]);
  const [newCheckItem, setNewCheckItem] = useState('');
  const [sharedNotes, setSharedNotes] = useState('');
  const [consoleOutput, setConsoleOutput] = useState('');
  const [activeTab, setActiveTab] = useState('code'); // for mobile/tablet responsive switcher

  // Timer state (45 mins = 2700s default)
  const [timeLeft, setTimeLeft] = useState(2700);
  const [timerRunning, setTimerRunning] = useState(false);

  // Rating Modal state
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [clarity, setClarity] = useState(5);
  const [helpfulness, setHelpfulness] = useState(5);
  const [punctuality, setPunctuality] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

  // Monaco and Yjs refs
  const editorRef = useRef(null);
  const ydocRef = useRef(null);
  const providerRef = useRef(null);
  const bindingRef = useRef(null);

  // Load session data
  useEffect(() => {
    async function loadSession() {
      try {
        const res = await api.get(`/sessions/${sessionId}`);
        setSession(res.data);
        setChecklist(res.data.checklist || [
          { text: 'Review algorithmic concepts & constraints', completed: false },
          { text: 'Live code walkthrough & dry run', completed: false },
          { text: 'Time and space complexity analysis', completed: false },
          { text: 'Reciprocal debrief and feedback', completed: false }
        ]);
        setSharedNotes(res.data.sharedNotes || '');
      } catch (err) {
        setSessionError(err.response?.data?.message || 'Could not open this session.');
      } finally {
        setLoading(false);
      }
    }
    loadSession();
  }, [sessionId]);

  // Sockets are best-effort on serverless deployments; refresh durable room state too.
  useEffect(() => {
    if (!session || session.status !== 'accepted') return undefined;
    const refresh = async () => {
      try {
        const { data } = await api.get(`/sessions/${sessionId}`);
        setSession(current => ({ ...current, meetUrl: data.meetUrl || current.meetUrl }));
        if (data.checklist) setChecklist(data.checklist);
        if (data.sharedNotes !== undefined) setSharedNotes(data.sharedNotes);
      } catch { /* Existing room state remains usable during a brief network outage. */ }
    };
    const timer = setInterval(refresh, 15000);
    return () => clearInterval(timer);
  }, [sessionId, session?.status]);

  // Socket room joining and listeners
  useEffect(() => {
    if (!socket || !session?.roomId) return;

    socket.emit('join:room', { roomId: session.roomId, user: { _id: user._id, name: user.name } });

    socket.on('room:updated', (data) => {
      if (data.checklist) setChecklist(data.checklist);
      if (data.sharedNotes !== undefined) setSharedNotes(data.sharedNotes);
    });

    socket.on('session:ended', () => {
      setShowRatingModal(true);
    });

    return () => {
      socket.emit('leave:room', { roomId: session.roomId, user: { _id: user._id, name: user.name } });
      socket.off('room:updated');
      socket.off('session:ended');
    };
  }, [socket, session?.roomId]);

  // Countdown timer effect
  useEffect(() => {
    let interval = null;
    if (timerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && timerRunning) {
      setTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [timerRunning, timeLeft]);

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Setup Monaco & Yjs real-time collaborative binding
  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;

    if (!session?.roomId) return;

    try {
      const ydoc = new Y.Doc();
      ydocRef.current = ydoc;

      // Connect to local Yjs WebSocket endpoint
      const apiOrigin = import.meta.env.VITE_API_URL
        ? new URL(import.meta.env.VITE_API_URL).origin
        : window.location.origin;
      const wsUrl = `${apiOrigin.replace(/^http/, 'ws')}/yjs`;
      const provider = new WebsocketProvider(wsUrl, session.roomId, ydoc, { params: { token } });
      providerRef.current = provider;

      const yText = ydoc.getText('monaco');
      if (yText.toString().length === 0) {
        yText.insert(0, STARTER_CODE[language] || STARTER_CODE.javascript);
      }

      const monacoBinding = new MonacoBinding(
        yText,
        editor.getModel(),
        new Set([editor]),
        provider.awareness
      );
      bindingRef.current = monacoBinding;
    } catch (e) {
      console.warn('Yjs websocket direct binding notice:', e.message);
      // Fallback local edit buffer
      editor.setValue(STARTER_CODE[language] || STARTER_CODE.javascript);
    }
  };

  // Change Language
  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
    if (editorRef.current) {
      editorRef.current.setValue(STARTER_CODE[newLang] || '// Write code here\n');
    }
  };

  // Run JavaScript in a short-lived opaque-origin iframe with network access blocked.
  const handleRunCode = async () => {
    if (!editorRef.current) return;
    if (language !== 'javascript') {
      setConsoleOutput(`Running ${language} is not configured. The shared editor remains available.`);
      return;
    }
    const code = editorRef.current.getValue();
    setConsoleOutput('Running JavaScript in an isolated sandbox…');
    setConsoleOutput(await runJavaScriptInSandbox(code));
  };

  // Checklist updates
  const toggleChecklist = async (index) => {
    const updated = checklist.map((item, idx) => (
      idx === index ? { ...item, completed: !item.completed } : item
    ));
    setChecklist(updated);
    try {
      await api.put(`/sessions/${sessionId}/room-state`, { checklist: updated });
    } catch (err) {
      console.error(err);
    }
  };

  const addChecklistItem = async (e) => {
    e.preventDefault();
    if (!newCheckItem.trim()) return;
    const updated = [...checklist, { text: newCheckItem.trim(), completed: false }];
    setChecklist(updated);
    setNewCheckItem('');
    try {
      await api.put(`/sessions/${sessionId}/room-state`, { checklist: updated });
    } catch (err) {
      console.error(err);
    }
  };

  // Shared Notes update
  const handleNotesChange = async (val) => {
    setSharedNotes(val);
    try {
      await api.put(`/sessions/${sessionId}/room-state`, { sharedNotes: val });
    } catch (err) {
      console.error(err);
    }
  };

  // Complete session & trigger rating modal
  const handleEndSession = async () => {
    if (!window.confirm('Are you ready to end this peer session and submit ratings?')) return;
    try {
      const { data } = await api.post(`/sessions/${sessionId}/complete`);
      if (data.reputation?.[user._id]) {
        updateUser({ reputation: data.reputation[user._id], badges: data.reputation[user._id].badges || user.badges });
      }
      setShowRatingModal(true);
    } catch (err) {
      alert('Failed to end session');
    }
  };

  // Submit Rating
  const handleSubmitRating = async (e) => {
    e.preventDefault();
    if (!session) return;
    setSubmittingRating(true);

    const peer = session.fromUser._id === user._id ? session.toUser : session.fromUser;

    try {
      await api.post('/ratings', {
        sessionId: session._id,
        rateeId: peer._id,
        clarity,
        helpfulness,
        punctuality,
        comment: ratingComment
      });

      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 }
      });

      setTimeout(() => {
        navigate('/sessions');
      }, 1500);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit rating');
      setSubmittingRating(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--surface-inverse)] text-white flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[var(--surface-inverse)] text-white grid place-items-center p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-black">Session unavailable</h1>
          <p className="text-sm text-gray-400 mt-2">{sessionError || 'This session could not be found.'}</p>
          <button onClick={() => navigate('/sessions')} className="mt-5 px-5 py-3 rounded-xl bg-[var(--brand-primary)] text-sm font-bold">Back to sessions</button>
        </div>
      </div>
    );
  }

  if (session.status !== 'accepted') {
    return (
      <div className="min-h-screen bg-[var(--surface-inverse)] text-white grid place-items-center p-6">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-black">This session has ended</h1>
          <p className="text-sm text-gray-400 mt-2">The live room is available only while a session is active.</p>
          <button onClick={() => navigate('/sessions')} className="mt-5 px-5 py-3 rounded-xl bg-[var(--brand-primary)] text-sm font-bold">Back to sessions</button>
        </div>
      </div>
    );
  }

  const peer = session.fromUser._id === user._id ? session.toUser : session.fromUser;
  const calendarUrl = getCalendarUrl(session, peer.name);

  const createMeet = async () => {
    setMeetBusy(true);
    setMeetMessage('');
    try {
      const event = await createGoogleMeetEvent({ title: `DevSwap study session with ${peer.name}`, description: `Peer learning session on ${(session.topicsRequested || []).join(', ')}`, proposedTime: session.proposedTime, attendeeEmail: peer.email });
      await api.put(`/sessions/${sessionId}/meeting`, event);
      setSession(current => ({ ...current, meetUrl: event.meetUrl }));
      setMeetMessage('Google Meet is ready and shared with your peer.');
    } catch (error) {
      setMeetMessage(error.response?.data?.message || error.message || 'Google Meet could not be created. Check Calendar access and try again.');
    } finally { setMeetBusy(false); }
  };

  return (
    <div className="h-screen w-screen bg-[var(--surface-inverse)] text-white flex flex-col overflow-hidden font-sans select-none">
      {/* Top Session Bar */}
      <header className="h-14 bg-[var(--editor-panel)] border-b border-white/10 px-4 sm:px-6 flex items-center justify-between flex-shrink-0 z-20">
        <div className="flex items-center space-x-3">
          <div className="w-7 h-7 rounded-xl bg-[var(--brand-primary)] flex items-center justify-center font-black text-xs text-white">
            DS
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-sm text-white">Session Room</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-[var(--brand-ink)]">
                Live
              </span>
            </div>
            <p className="text-[10px] text-gray-400 hidden sm:block">
              Pairing with <strong className="text-white">{peer.name}</strong>{peer.college ? ` · ${peer.college}` : ''}
            </p>
          </div>
        </div>

        {/* Center Countdown Timer */}
        <div className="flex items-center space-x-2 bg-black/40 px-3.5 py-1.5 rounded-full border border-white/10 text-xs font-mono">
          <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span className="font-black text-sm text-white">{formatTimer(timeLeft)}</span>
          <button
            onClick={() => setTimerRunning(!timerRunning)}
            className="p-1 rounded-full hover:bg-white/10 text-gray-400 hover:text-white"
          >
            {timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          </button>
          <button
            onClick={() => { setTimeLeft(2700); setTimerRunning(false); }}
            className="p-1 rounded-full hover:bg-white/10 text-gray-400 hover:text-white"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {/* Right Action: End Session */}
        <div className="flex items-center space-x-3">
          {session.meetUrl && isMeetJoinOpen(session.proposedTime) && <a href={session.meetUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5"><Video className="w-3.5 h-3.5"/><span>Join Google Meet</span></a>}
          {calendarUrl && <a href={calendarUrl} target="_blank" rel="noreferrer" className="hidden sm:flex px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs items-center gap-1.5">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Calendar</span>
          </a>}
          <button
            onClick={handleEndSession}
            className="px-4 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs transition-transform active:scale-95 shadow-md flex items-center space-x-1.5"
          >
            <span>End Session</span>
          </button>
        </div>
      </header>

      {/* 3-Column Responsive Workstation */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden">
        {/* LEFT PANE: Google Meet handoff */}
        <div className="lg:col-span-3 bg-[var(--editor-base)] border-r border-white/10 flex flex-col h-full overflow-hidden">
          <div className="px-4 py-2 bg-[var(--editor-panel)] border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold text-gray-300 flex items-center space-x-1.5">
              <Video className="w-3.5 h-3.5 text-[var(--brand-ink)]" />
              <span>Google Meet</span>
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>

          <div className="flex-1 w-full bg-[var(--editor-surface)] p-5 flex flex-col items-center justify-center text-center gap-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-500/15 text-emerald-300 grid place-items-center"><Video className="w-8 h-8"/></div>
            <div><h2 className="text-lg font-bold">Meet your peer face to face</h2><p className="text-xs text-gray-400 mt-2">The meeting link is shared with both participants and added to Google Calendar.</p></div>
            {session.meetUrl ? (isMeetJoinOpen(session.proposedTime) ? <a href={session.meetUrl} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-3 text-sm font-bold">Join Google Meet</a> : <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-200">Meet opens 10 minutes before the scheduled time.</p>) : <button onClick={createMeet} disabled={meetBusy} className="rounded-xl bg-[var(--brand-primary)] hover:bg-violet-500 disabled:opacity-60 text-white px-5 py-3 text-sm font-bold">{meetBusy ? 'Creating secure meeting…' : 'Create Google Meet'}</button>}
            {meetMessage && <p role="status" className="max-w-sm text-xs text-gray-300">{meetMessage}</p>}
            {!session.meetUrl && <p className="max-w-sm text-[11px] text-gray-500">Google will ask you to grant Calendar access when you create the meeting. Your session can continue if you skip it.</p>}
          </div>

          {/* Peer Quick Card Below Video */}
          <div className="p-3 bg-[var(--editor-panel)] border-t border-white/10 flex items-center space-x-3">
            <img
              src={peer.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${peer.name}`}
              alt={peer.name}
              className="w-9 h-9 rounded-xl bg-white border border-gray-700 p-0.5"
            />
            <div className="text-xs flex-1 truncate">
              <span className="font-bold text-white block truncate">{peer.name}</span>
              <span className="text-[10px] text-gray-400 block truncate">{peer.college}</span>
            </div>
            {peer.badges?.some(b => b.id === 'verified_mentor') && (
              <ShieldCheck className="w-4 h-4 text-[var(--brand-ink)] flex-shrink-0" title="Verified Mentor" />
            )}
          </div>
        </div>

        {/* CENTER PANE: MONACO LIVE CODE EDITOR (6 cols) */}
        <div className="lg:col-span-6 bg-[var(--editor-surface)] border-r border-white/10 flex flex-col h-full overflow-hidden">
          {/* Editor Header Bar */}
          <div className="h-10 bg-[var(--editor-header)] px-4 flex items-center justify-between border-b border-white/10 text-xs flex-shrink-0">
            <div className="flex items-center space-x-3">
              <Code2 className="w-4 h-4 text-[var(--brand-ink)]" />
              <select
                value={language}
                onChange={e => handleLanguageChange(e.target.value)}
                className="bg-[var(--editor-surface)] text-gray-200 px-2.5 py-1 rounded-lg border border-white/15 text-xs font-semibold focus:outline-none"
              >
                <option value="javascript">JavaScript (ES6)</option>
                <option value="python">Python 3</option>
                <option value="java">Java 17</option>
                <option value="cpp">C++ 20</option>
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleRunCode}
                disabled={language !== 'javascript'}
                title={language === 'javascript' ? 'Run JavaScript in an isolated sandbox' : 'Only JavaScript execution is configured'}
                className="px-3.5 py-1 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-strong)] disabled:cursor-not-allowed disabled:opacity-50 text-white text-xs font-black flex items-center space-x-1.5 transition-transform active:scale-95 shadow-sm"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>Run Code</span>
              </button>
            </div>
          </div>

          {/* Monaco Editor Component */}
          <div className="flex-1 w-full overflow-hidden">
            <Editor
              height="100%"
              language={language}
              theme="vs-dark"
              options={{
                fontSize: 13,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                automaticLayout: true,
                padding: { top: 12, bottom: 12 }
              }}
              onMount={handleEditorDidMount}
            />
          </div>

          {/* Bottom Execution Console */}
          <div className="h-28 bg-[var(--editor-panel)] border-t border-white/10 p-3 flex flex-col flex-shrink-0">
            <div className="flex items-center justify-between text-[11px] text-gray-400 font-bold mb-1">
              <span>Execution Output & Test Result:</span>
              <button
                onClick={() => setConsoleOutput('')}
                className="text-[10px] text-gray-500 hover:text-white"
              >
                Clear
              </button>
            </div>
            <pre className="flex-1 overflow-y-auto text-xs font-mono text-emerald-400 bg-black/40 p-2 rounded-lg select-text">
              {consoleOutput || (language === 'javascript' ? 'Run JavaScript to see its output.' : 'JavaScript execution only. Other language runtimes are not configured.')}
            </pre>
          </div>
        </div>

        {/* RIGHT PANE: SHARED CHECKLIST & NOTES (3 cols) */}
        <div className="lg:col-span-3 bg-[var(--editor-panel)] flex flex-col h-full overflow-hidden">
          {/* Checklist Section */}
          <div className="flex-1 p-4 border-b border-white/10 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-wider text-gray-300 flex items-center space-x-1.5">
                <ListTodo className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Session Checklist</span>
              </span>
              <span className="text-[10px] text-gray-400 font-mono">
                {checklist.filter(c => c.completed).length} / {checklist.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {checklist.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => toggleChecklist(idx)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition-colors text-xs flex items-start space-x-2.5 ${
                    item.completed
                      ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300 line-through opacity-70'
                      : 'bg-[var(--editor-panel)] border-white/10 text-gray-200 hover:bg-[var(--editor-header)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => {}}
                    className="mt-0.5 rounded text-[var(--brand-ink)]"
                  />
                  <span className="flex-1 select-none">{item.text}</span>
                </div>
              ))}
            </div>

            <form onSubmit={addChecklistItem} className="mt-2 flex space-x-1.5">
              <input
                type="text"
                value={newCheckItem}
                onChange={e => setNewCheckItem(e.target.value)}
                placeholder="Add sub-topic..."
                className="flex-1 bg-[var(--editor-panel)] border border-white/15 px-2.5 py-1.5 rounded-lg text-xs text-white focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                +
              </button>
            </form>
          </div>

          {/* Shared Notes Section */}
          <div className="h-56 p-4 flex flex-col flex-shrink-0">
            <span className="text-xs font-black uppercase tracking-wider text-gray-300 flex items-center space-x-1.5 mb-2">
              <FileText className="w-3.5 h-3.5 text-[var(--brand-ink)]" />
              <span>Shared Notes & Complexity</span>
            </span>
            <textarea
              value={sharedNotes}
              onChange={e => handleNotesChange(e.target.value)}
              placeholder="Jot down time/space complexity, recurrence relation, or follow-up tips..."
              className="flex-1 bg-[var(--editor-panel)] border border-white/10 rounded-xl p-2.5 text-xs text-gray-200 resize-none focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </div>
      </div>

      {/* POST-SESSION RATING MODAL */}
      {showRatingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 relative">
            <div className="text-center mb-6">
              <div className="inline-flex p-3 rounded-2xl bg-[var(--brand-primary)] text-white mb-2 shadow-sm">
                <Star className="w-6 h-6 fill-white" />
              </div>
              <h3 className="text-2xl font-black text-[var(--color-ink)]">Rate Your Peer Teaching Session</h3>
              <p className="text-xs text-gray-500 mt-1">
                Your ratings update <strong>{peer.name}</strong>'s reputation score and help them earn their Verified Mentor badge.
              </p>
            </div>

            <form onSubmit={handleSubmitRating} className="space-y-4">
              {/* Star Criterion 1: Clarity */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--surface-muted)]">
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Teaching Clarity</span>
                  <span className="text-[10px] text-gray-400">Did they explain concepts clearly?</span>
                </div>
                <div className="flex space-x-1">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setClarity(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star className={`w-5 h-5 ${star <= clarity ? 'text-[var(--accent)] fill-[var(--accent)]' : 'text-gray-300'}`} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Star Criterion 2: Helpfulness */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--surface-muted)]">
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Helpfulness & Patience</span>
                  <span className="text-[10px] text-gray-400">Did they guide you through edge cases?</span>
                </div>
                <div className="flex space-x-1">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setHelpfulness(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star className={`w-5 h-5 ${star <= helpfulness ? 'text-[var(--accent)] fill-[var(--accent)]' : 'text-gray-300'}`} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Star Criterion 3: Punctuality */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--surface-muted)]">
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Punctuality</span>
                  <span className="text-[10px] text-gray-400">Joined on time and stayed focused?</span>
                </div>
                <div className="flex space-x-1">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setPunctuality(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star className={`w-5 h-5 ${star <= punctuality ? 'text-[var(--accent)] fill-[var(--accent)]' : 'text-gray-300'}`} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Comment */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Feedback Comment (Shown on profile)
                </label>
                <textarea
                  rows={3}
                  value={ratingComment}
                  onChange={e => setRatingComment(e.target.value)}
                  placeholder="Share a useful takeaway, a question to revisit, or a next step..."
                  className="w-full p-3 rounded-2xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRating}
                className="w-full py-3.5 rounded-2xl bg-[var(--brand-primary)] text-white font-extrabold text-xs hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all disabled:opacity-50 mt-2"
              >
                {submittingRating ? 'Submitting & Updating Reputation...' : 'Submit Rating & Return to Dashboard'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
