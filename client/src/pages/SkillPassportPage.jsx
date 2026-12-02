import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LearningStreakCard from '../components/LearningStreakCard';
import Navbar from '../components/Navbar';
import ScoreRing from '../components/ScoreRing';
import api from '../services/api';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';
import {
  RefreshCw,
  Share2,
  Edit3,
  GitBranch,
  Code2,
  Trophy,
  ShieldCheck,
  Check,
  Sparkles,
  ExternalLink,
  Sliders,
  Download,
  FolderKanban
} from 'lucide-react';

const CANONICAL_TOPICS = ['Arrays', 'Strings', 'Graphs', 'Trees', 'DP', 'Greedy', 'Binary Search', 'Math', 'Recursion/Backtracking', 'Sorting', 'Hashing', 'SQL'];
const ROLE_OPTIONS = ['Software Engineer','Frontend Engineer','Backend Engineer','Full Stack Engineer','Mobile Engineer','Data Engineer','Machine Learning Engineer','Product Designer','DevOps Engineer'];

const profileUrl = (platform, handle) => {
  if (!handle || handle === 'self-reported') return '';
  const path = platform === 'github' ? handle : `u/${handle}`;
  const host = platform === 'github' ? 'github.com' : 'leetcode.com';
  return `https://${host}/${path}`;
};

function PlatformIdentity({ platform, stats }) {
  if (stats?.isSelfReported) return <span>Self-reported stats</span>;
  const handle = stats?.username || stats?.handle;
  const url = profileUrl(platform, handle);
  if (!url) return <span>{stats?.syncWarning || stats?.error || 'Not connected'}</span>;
  return <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
    @{handle} <ExternalLink className="w-3 h-3" />
  </a>;
}

export default function SkillPassportPage() {
  const { user, updateUser } = useAuth();
  const [passport, setPassport] = useState(null);
  const [passportError, setPassportError] = useState('');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);
  const [selectedRange, setSelectedRange] = useState('1m');
  const [historyData, setHistoryData] = useState([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSelfReportModal, setShowSelfReportModal] = useState(false);
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [profileInput, setProfileInput] = useState({ name: user?.name || '', college: user?.college || '', gradYear: user?.gradYear || '', bio: user?.bio || '' });
  const [projectCount, setProjectCount] = useState(null);
  const [confirmedSkillDraft, setConfirmedSkillDraft] = useState(user?.confirmedSkills || []);
  const [skillSaveMessage, setSkillSaveMessage] = useState('');

  // Edit Handles State
  const [showHandleEditor, setShowHandleEditor] = useState(false);
  const [handlesInput, setHandlesInput] = useState({
    github: user?.handles?.github || '',
    leetcode: user?.handles?.leetcode || ''
  });
  const [savingHandles, setSavingHandles] = useState(false);

  // Self Report state
  const [selfReportPlatform, setSelfReportPlatform] = useState('leetcode');
  const [selfReportForm, setSelfReportForm] = useState({
    easySolved: 0,
    mediumSolved: 0,
    hardSolved: 0,
    contestRating: 0,
    publicRepos: 0,
    starsReceived: 0,
  });
  const [manualTopicCounts, setManualTopicCounts] = useState({});

  // Onboarding availability state
  const [availabilitySlots, setAvailabilitySlots] = useState(user?.availability || []);
  const [targetRolesInput, setTargetRolesInput] = useState(user?.targetRoles?.join(', ') || '');

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const toggleDaySlot = (day) => {
    const exists = availabilitySlots.find(s => s.day === day);
    if (exists) {
      setAvailabilitySlots(availabilitySlots.filter(s => s.day !== day));
    } else {
      setAvailabilitySlots([...availabilitySlots, { day, start: '18:00', end: '21:00' }]);
    }
  };

  const fetchPassport = async () => {
    setPassportError('');
    try {
      const res = await api.get('/passport/me');
      setPassport(res.data);
    } catch (err) {
      setPassportError(err.response?.data?.message || 'Your Skill Passport could not load. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (range) => {
    try {
      const res = await api.get(`/passport/history?range=${range}`);
      setHistoryData(res.data.history || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchProjectCount = async () => { try { const { data } = await api.get('/projects/portfolio'); setProjectCount(data.projects?.length || 0); } catch { setProjectCount(null); } };

  useEffect(() => {
    api.get('/auth/me').then(({ data }) => { if (data.user) updateUser(data.user); }).catch(() => {});
  }, []);

  useEffect(() => {
    fetchPassport();
    fetchHistory(selectedRange);
    fetchProjectCount();
    if (user?.handles) {
      setHandlesInput({
        github: user.handles.github || '',
        leetcode: user.handles.leetcode || ''
      });
    }
    setProfileInput({ name: user?.name || '', college: user?.college || '', gradYear: user?.gradYear || '', bio: user?.bio || '' });
    setConfirmedSkillDraft(user?.confirmedSkills || []);
  }, [user]);

  const saveConfirmedSkills = async () => {
    setSkillSaveMessage('');
    try {
      const { data } = await api.put('/users/me', { confirmedSkills: confirmedSkillDraft });
      updateUser(data.user);
      setSkillSaveMessage('Confirmed skills saved.');
    } catch (error) { setSkillSaveMessage(error.response?.data?.message || 'Could not save skills.'); }
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    try {
      const { data } = await api.put('/users/me', { ...profileInput, gradYear: profileInput.gradYear ? Number(profileInput.gradYear) : null });
      updateUser(data.user);
      setShowProfileEditor(false);
    } catch (error) {
      alert(error.response?.data?.message || 'Could not save profile details.');
    }
  };

  const handleRangeChange = (range) => {
    setSelectedRange(range);
    fetchHistory(range);
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await api.post('/passport/sync');
      setPassport(res.data.passport);
      const platformStats = Object.values(res.data.passport?.platformStats || {});
      const connectedCount = platformStats.filter(platform => platform.connected && !platform.isSelfReported && !platform.syncWarning).length;
      const warningCount = platformStats.filter(platform => platform.error || platform.syncWarning).length;
      const message = connectedCount
        ? `${connectedCount} public profile${connectedCount === 1 ? '' : 's'} synced${warningCount ? `; ${warningCount} could not be refreshed` : ''}.`
        : warningCount
          ? 'A profile could not be refreshed. Previously saved stats were kept where available.'
          : 'No public profiles connected. Add a username or enter stats as self-reported.';
      setSyncMessage({ type: connectedCount ? 'success' : 'error', text: message });
      fetchHistory(selectedRange);
    } catch (err) {
      setSyncMessage({
        type: 'error',
        text: err.response?.data?.message || 'External API sync rate-limited. You can enter stats manually below.'
      });
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncMessage(null), 6000);
    }
  };

  const handleSaveHandles = async (e) => {
    e.preventDefault();
    setSavingHandles(true);
    try {
      const res = await api.put('/users/me', {
        handles: handlesInput
      });
      updateUser(res.data.user);
      setShowHandleEditor(false);
      // Immediately run real-time sync with newly saved handles
      await handleSync();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not save profile usernames.');
    } finally {
      setSavingHandles(false);
    }
  };

  const handleSaveOnboarding = async () => {
    try {
      const res = await api.put('/users/me', {
        availability: availabilitySlots,
        targetRoles: targetRolesInput.split(',').map(r => r.trim()).filter(Boolean),
        handles: handlesInput,
        isOnboarded: true
      });
      updateUser(res.data.user);
      setShowOnboardingModal(false);
      await handleSync();
    } catch (err) {
      alert('Failed to save preferences');
    }
  };

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}/passport/${user?.handles?.github || user?._id}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const handleSelfReportSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/passport/self-report', {
        platform: selfReportPlatform,
        stats: { ...selfReportForm, topicCounts: manualTopicCounts }
      });
      setPassport(res.data.passport);
      setShowSelfReportModal(false);
      setSyncMessage({ type: 'success', text: 'Self-reported stats saved successfully!' });
      fetchHistory(selectedRange);
    } catch (err) {
      alert('Failed to save self-reported stats');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--surface-page)] p-4 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-12 h-12 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-bold text-gray-700">Updating your Skill Passport…</p>
        </div>
      </div>
    );
  }

  const pStats = passport?.platformStats || {};
  const strong = passport?.strongTopics || [];
  const weak = passport?.weakTopics || [];
  const hasHandles = Boolean(user?.handles?.github || user?.handles?.leetcode);

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      <main className="w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo overflow-hidden pb-16">
        <Navbar isPurpleSection={false} />

        <div className="px-4 sm:px-8 md:px-12 pt-8">
          {/* Top Banner Notice */}
          {syncMessage && (
            <div className={`mb-6 p-4 rounded-3xl text-xs font-bold flex items-center justify-between border ${
              syncMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              <span>{syncMessage.text}</span>
              {syncMessage.type === 'error' && (
                <button
                  onClick={() => setShowSelfReportModal(true)}
                  className="ml-3 px-3 py-1 bg-amber-800 text-white rounded-xl hover:bg-amber-900"
                >
                  Enter Manually
                </button>
              )}
            </div>
          )}
          {passportError && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span>{passportError}</span><button onClick={fetchPassport} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold">Retry</button></div>}

          {/* Connect Handles Drawer */}
          {showHandleEditor && (
            <div className="mb-8 p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-200 animate-fade-in">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                  <Sparkles className="w-4 h-4 text-[var(--brand-ink)]" />
                  <h3 className="text-sm font-black text-[var(--color-ink)] uppercase tracking-wider">
                    Connect Public Coding Profiles
                  </h3>
                </div>
                <button
                  onClick={() => setShowHandleEditor(false)}
                  className="text-xs font-bold text-gray-400 hover:text-black"
                >
                  Close
                </button>
              </div>

              <form onSubmit={handleSaveHandles} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-gray-500 block mb-1">GitHub Username</label>
                  <input
                    type="text"
                    value={handlesInput.github}
                    onChange={e => setHandlesInput({ ...handlesInput, github: e.target.value })}
                    placeholder="Username or profile URL"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase text-gray-500 block mb-1">LeetCode Username</label>
                  <input
                    type="text"
                    value={handlesInput.leetcode}
                    onChange={e => setHandlesInput({ ...handlesInput, leetcode: e.target.value })}
                    placeholder="Username or profile URL"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-mono"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingHandles || syncing}
                    className="w-full py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-black hover:bg-[var(--brand-strong)] shadow-sm flex items-center justify-center space-x-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{syncing ? 'Fetching...' : 'Save & Sync Live'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Header Profile Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-gray-100">
            <div className="flex items-center space-x-4">
              <img
                src={user?.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.name}`}
                alt={user?.name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl border-2 border-gray-100 bg-[var(--surface-muted)] shadow-sm p-1"
              />
              <div>
                <div className="flex items-center space-x-2">
                  <h1 className="text-2xl sm:text-3xl font-black text-[var(--color-ink)] tracking-tight">{user?.name}</h1>
                  {user?.badges?.some(b => b.id === 'verified_mentor') && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[var(--brand-deep)] text-white flex items-center space-x-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verified Mentor</span>
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-gray-500 font-semibold mt-0.5">
                  {[user?.college, user?.gradYear && `Graduating ${user.gradYear}`].filter(Boolean).join(' • ') || 'DevSwap member'}
                </p>
                {user?.bio && <p className="mt-1 max-w-xl text-xs text-gray-500 line-clamp-2">{user.bio}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button onClick={() => setShowProfileEditor(true)} className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 hover:bg-gray-200 flex items-center gap-1"><Edit3 className="w-3 h-3"/>Edit profile</button>
                  <button
                    onClick={() => setShowHandleEditor(!showHandleEditor)}
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[var(--brand-primary)]/10 text-[var(--brand-ink)] hover:bg-[var(--brand-primary)]/20 flex items-center space-x-1"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{hasHandles ? 'Edit Handles' : 'Connect Handles'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setShowOnboardingModal(true)}
                className="px-4 py-2.5 rounded-2xl bg-[var(--surface-muted)] text-[var(--color-ink)] border border-gray-200 text-xs font-extrabold hover:border-black transition-all flex items-center space-x-1.5"
              >
                <Sliders className="w-4 h-4 text-gray-600" />
                <span>Preferences</span>
              </button>

              <button
                onClick={handleCopyLink}
                className="px-4 py-2.5 rounded-2xl bg-[var(--surface-muted)] text-[var(--color-ink)] border border-gray-200 text-xs font-extrabold hover:border-black transition-all flex items-center space-x-1.5"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4 text-gray-600" />}
                <span>{copiedLink ? 'Link Copied!' : 'Share Passport'}</span>
              </button>
              <button onClick={() => window.print()} className="px-4 py-2.5 rounded-2xl bg-[var(--surface-inverse)] text-white text-xs font-extrabold hover:bg-gray-800 flex items-center gap-1.5"><Download className="w-4 h-4"/>Download PDF</button>

              <button
                onClick={handleSync}
                disabled={syncing}
                className="px-5 py-2.5 rounded-2xl bg-[var(--brand-primary)] text-white text-xs font-extrabold hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all flex items-center space-x-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Updating…' : 'Refresh profile data'}</span>
              </button>
            </div>
          </div>

          {/* MAIN GRID */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-8">
            {/* Left Column: Big Score Tile & Topic Profile (5 cols) */}
            <div className="lg:col-span-5 space-y-6">
              {/* Big Yellow Score Ring Tile */}
              <div className="rounded-4xl bg-[var(--accent)] p-8 text-black shadow-md flex flex-col sm:flex-row items-center justify-between gap-6 relative overflow-hidden">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider bg-black text-white px-3 py-1 rounded-full inline-block mb-3">
                    Skill Score
                  </span>
                  <h3 className="text-3xl font-black tracking-tight leading-tight">Composite Mastery</h3>
                  <p className="text-xs opacity-80 mt-1 max-w-[200px]">
                    Score reflects connected GitHub, LeetCode, and project evidence.
                  </p>
                  <div className="mt-4 text-xs font-bold">
                    Reputation: <span className="font-mono">{user?.reputation?.score || 0} ★</span> ({user?.reputation?.sessionCount || 0} sessions)
                  </div>
                </div>

                <div className="bg-white/80 backdrop-blur-md p-3 rounded-full shadow-lg">
                  <ScoreRing score={passport?.score || 0} size={145} strokeWidth={12} color="var(--color-ink)" />
                </div>
              </div>

              <section className="rounded-3xl border border-gray-100 bg-[var(--surface-card)] p-5" aria-label="Skill score breakdown">
                <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-black">Evidence breakdown</h3><span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-bold text-[var(--brand-ink)]">{passport?.confidence || 'Low'} confidence · {passport?.verifiedCoverage || 0}% coverage</span></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">{[['GitHub','github'],['LeetCode','leetcode'],['Projects','projects']].map(([label,key])=><div key={key} className="rounded-2xl bg-[var(--surface-muted)] p-3"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 text-xl font-black">{passport?.subScores?.[key] == null ? '—' : `${passport.subScores[key]}/100`}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-[var(--brand-primary)]" style={{width:`${passport?.subScores?.[key] ?? 0}%`}}/></div></div>)}</div>
                <p className="mt-3 text-[11px] leading-5 text-gray-500">A provisional score uses connected evidence only. Additional sources add confidence and can only maintain or raise your score.</p>
                {(passport?.scoreBreakdown?.projects || []).length > 0 && <details className="mt-3"><summary className="cursor-pointer text-xs font-bold text-[var(--brand-ink)]">Project-by-project evidence ({passport.scoreBreakdown.projects.length})</summary><div className="mt-3 space-y-2">{passport.scoreBreakdown.projects.map((project,index)=><div key={`${project.repoUrl||project.id||project.name||index}`} className="rounded-xl border border-gray-100 bg-[var(--surface-muted)] p-3"><div className="flex items-center justify-between gap-3"><span className="truncate text-xs font-bold">{project.title||project.name||'Project'}</span><span className="shrink-0 text-xs font-black">{project.score}/100</span></div><p className="mt-1 text-[10px] leading-4 text-gray-500">{project.why?.length ? project.why.join(' · ') : 'Add a clear description, stack, README, demo, or recent commits to strengthen this evidence.'}</p></div>)}</div></details>}
              </section>

              {/* Strong & Weak Topics Card */}
              <div className="rounded-4xl bg-[var(--surface-muted)] p-8 border border-gray-100">
                <div className="mb-6">
                  <span className="text-xs font-extrabold uppercase text-gray-400">Algorithmic Distribution</span>
                  <h3 className="text-xl font-black text-[var(--color-ink)] mt-0.5">Top Strengths & Growth Areas</h3>
                </div>

                {/* Strong Topics */}
                <div className="mb-6">
                  <div className="flex items-center space-x-1.5 mb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-900">
                      Strong Topics (You Can Teach)
                    </span>
                  </div>
                  {strong.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">No topic strengths yet. Connect a coding profile to map your solved problems.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {strong.map((t, idx) => (
                        <span
                          key={idx}
                          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[var(--brand-primary)] text-white shadow-sm"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Weak Topics */}
                <div>
                  <div className="flex items-center space-x-1.5 mb-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--brand-strong)]" />
                    <span className="text-xs font-black uppercase tracking-wider text-pink-900">
                      Weak Topics (Learn From Peers)
                    </span>
                  </div>
                  {weak.length === 0 ? (
                    <p className="text-xs text-gray-400 italic">Connect handles to map topics where peer tutoring would benefit you.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {weak.map((t, idx) => (
                        <span
                          key={idx}
                          className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[var(--brand-strong)] text-white shadow-sm"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Right Column: Platform Stats & Growth Chart (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {/* Three Platform Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* 01 Orange Tile: GitHub */}
                <div className="p-6 rounded-4xl bg-[var(--accent-warm)] text-white flex flex-col justify-between shadow-md relative overflow-hidden h-56">
                  <div className="flex items-center justify-between">
                    <GitBranch className="w-6 h-6 text-white" />
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20">
                      Score {passport?.subScores?.github == null ? '—' : passport.subScores.github}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xl font-black">GitHub</h4>
                    <p className="text-xs opacity-90 font-mono mt-0.5 truncate"><PlatformIdentity platform="github" stats={pStats.github} /></p>
                  </div>
                  <div className="text-xs font-semibold space-y-0.5 pt-2 border-t border-white/20">
                    {pStats.github?.connected ? (
                      <>
                        <div>{pStats.github?.publicRepos ?? 0} public repositories</div>
                        <div>{pStats.github?.isSelfReported ? `${pStats.github?.starsReceived ?? 0} stars (self-reported)` : `${pStats.github?.starsReceived ?? 0} stars in latest ${pStats.github?.starsSampledRepos ?? 0} repositories`}</div>
                        <div>{pStats.github?.isSelfReported ? 'Values entered manually' : 'Public profile data'}</div>
                      </>
                    ) : (
                      <div className="text-[11px] opacity-80">Add your handle to import public repository data</div>
                    )}
                  </div>
                </div>

                {/* 02 Pink Tile: LeetCode */}
                <div className="p-6 rounded-4xl bg-[var(--brand-strong)] text-white flex flex-col justify-between shadow-md relative overflow-hidden h-56 border border-black/5">
                  <div className="flex items-center justify-between">
                    <Code2 className="w-6 h-6 text-black" />
                    <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/10">
                      Score {passport?.subScores?.leetcode == null ? '—' : passport.subScores.leetcode}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xl font-black">LeetCode</h4>
                    <p className="text-xs opacity-85 font-mono mt-0.5 truncate">
                      <PlatformIdentity platform="leetcode" stats={pStats.leetcode} />
                    </p>
                  </div>
                  <div className="text-xs font-semibold space-y-0.5 pt-2 border-t border-black/10">
                    {pStats.leetcode?.connected ? (
                      <>
                        <div>{pStats.leetcode?.totalSolved || 0} solved</div>
                        <div>Rating: {pStats.leetcode?.contestRating || 'Unrated'}</div>
                        <div>{pStats.leetcode?.isSelfReported ? 'Self-reported' : 'Public profile data'}</div>
                      </>
                    ) : (
                      <div className="text-[11px] opacity-80">Add your handle to import public problem stats</div>
                    )}
                  </div>
                </div>

              </div>

              {/* Growth History Line Chart */}
              <div className="p-8 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 flex flex-col justify-between">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase text-gray-400">Snapshot Track</span>
                    <h3 className="text-2xl font-black text-[var(--color-ink)]">Score Progression</h3>
                  </div>

                  {/* Segmented Range Control */}
                  <div className="flex items-center bg-[var(--surface-page)]/70 p-1 rounded-full text-xs font-bold overflow-x-auto">
                    {[
                      { label: '3 days', val: '3d' },
                      { label: '1 week', val: '1w' },
                      { label: '1 month', val: '1m' },
                      { label: '3 months', val: '3m' },
                      { label: '6 months', val: '6m' },
                      { label: '1 year', val: '1y' }
                    ].map(r => (
                      <button
                        key={r.val}
                        onClick={() => handleRangeChange(r.val)}
                        className={`px-3 py-1.5 rounded-full transition-all whitespace-nowrap ${
                          selectedRange === r.val
                            ? 'bg-[var(--surface-inverse)] text-white shadow-sm'
                            : 'text-gray-600 hover:text-black'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={historyData}>
                      <defs>
                        <linearGradient id="passportPinkGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--brand-strong)" stopOpacity={0.6}/>
                          <stop offset="95%" stopColor="var(--brand-strong)" stopOpacity={0.0}/>
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" stroke="#9CA3AF" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 100]} hide />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-[var(--surface-inverse)] text-white px-3 py-1.5 rounded-full text-xs font-bold shadow-lg">
                                Skill Score: {payload[0].value}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="var(--brand-strong)"
                        strokeWidth={4}
                        fillOpacity={1}
                        fill="url(#passportPinkGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {!historyData.length && <p className="pt-2 text-center text-xs text-gray-500">Score history will appear after your first saved snapshot.</p>}

                <div className="flex items-center justify-between text-xs text-gray-500 pt-4 border-t border-gray-200 font-semibold">
                  <span>{passport?.lastSyncedAt ? `Updated ${new Date(passport.lastSyncedAt).toLocaleDateString()}` : 'No snapshot yet'}</span>
                  <button
                    onClick={() => setShowSelfReportModal(true)}
                    className="text-[var(--brand-ink)] font-bold hover:underline flex items-center space-x-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Enter Stats Manually</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-6 rounded-3xl border border-purple-100 bg-purple-50/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 dark:border-purple-300/20 dark:bg-purple-400/10">
            <div className="flex items-start gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[var(--brand-ink)] dark:bg-slate-900"><FolderKanban className="w-5 h-5"/></div><div><h2 className="font-black">{projectCount===0?'Add your first project':'Your project portfolio'}</h2><p className="mt-1 text-xs text-gray-600 dark:text-slate-300">{projectCount===0?'Show recruiters what you can build to unlock project opportunities.':`${projectCount ?? 0} project${projectCount===1?'':'s'} in your portfolio.`}</p></div></div><Link to="/projects" className="rounded-xl bg-[var(--brand-primary)] px-4 py-2.5 text-center text-xs font-bold text-white">{projectCount===0?'Add a project':'Manage projects'}</Link>
          </div>
          <section className="mt-4 rounded-3xl border border-gray-100 bg-[var(--surface-card)] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-black">Project-backed skills</h2><p className="mt-1 text-xs text-gray-500">Confirm the skills you want peers to see and use for matching.</p></div><button onClick={saveConfirmedSkills} className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-white">Save skills</button></div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2"><div><p className="text-[10px] font-extrabold uppercase tracking-wide text-gray-500">Can teach</p><div className="mt-2 flex flex-wrap gap-2">{(passport?.skillSuggestions?.canTeach || []).map(({skill,evidenceCount})=><label key={skill} className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 bg-[var(--surface-muted)] px-3 py-2 text-xs font-bold"><input type="checkbox" checked={confirmedSkillDraft.includes(skill)} onChange={event=>setConfirmedSkillDraft(current=>event.target.checked?[...new Set([...current,skill])]:current.filter(item=>item!==skill))}/>{skill}<span className="text-[10px] font-medium text-gray-500">{evidenceCount} projects</span></label>)}{!(passport?.skillSuggestions?.canTeach || []).length&&<p className="text-xs text-gray-500">Add projects using the same skills to build teaching evidence.</p>}</div></div><div><p className="text-[10px] font-extrabold uppercase tracking-wide text-gray-500">Want to learn</p><div className="mt-2 flex flex-wrap gap-2">{(passport?.skillSuggestions?.wantToLearn || []).map(skill=><span key={skill} className="rounded-full border border-gray-200 bg-[var(--surface-muted)] px-3 py-2 text-xs font-semibold">{skill}</span>)}{!(passport?.skillSuggestions?.wantToLearn || []).length&&<p className="text-xs text-gray-500">Add target roles in Profile & settings to see skill gaps.</p>}</div></div></div>
            {skillSaveMessage&&<p role="status" className="mt-3 text-xs text-gray-600">{skillSaveMessage}</p>}
          </section>
          <div className="mt-4"><LearningStreakCard/></div>
        </div>
      </main>

      {/* Manual Self-Report Modal */}
      {showSelfReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100">
            <h3 className="text-2xl font-black text-[var(--color-ink)]">Enter Stats Manually</h3>
            <p className="text-xs text-gray-500 mt-1 mb-6">
              If a public platform temporarily blocks automated sync, enter your counts here. They will be marked as self-reported.
            </p>

            <div className="flex bg-[var(--surface-muted)] p-1 rounded-2xl mb-5">
              {['leetcode', 'github'].map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelfReportPlatform(p)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold capitalize transition-all ${
                    selfReportPlatform === p ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'text-gray-600'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <form onSubmit={handleSelfReportSubmit} className="space-y-4">
              {selfReportPlatform === 'leetcode' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Easy Solved</label>
                    <input
                      type="number"
                      value={selfReportForm.easySolved}
                      onChange={e => setSelfReportForm({ ...selfReportForm, easySolved: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Medium Solved</label>
                    <input
                      type="number"
                      value={selfReportForm.mediumSolved}
                      onChange={e => setSelfReportForm({ ...selfReportForm, mediumSolved: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Hard Solved</label>
                    <input
                      type="number"
                      value={selfReportForm.hardSolved}
                      onChange={e => setSelfReportForm({ ...selfReportForm, hardSolved: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Contest Rating</label>
                    <input
                      type="number"
                      value={selfReportForm.contestRating}
                      onChange={e => setSelfReportForm({ ...selfReportForm, contestRating: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    />
                  </div>
                </div>
              )}


              {selfReportPlatform === 'github' && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Public Repos</label>
                    <input
                      type="number"
                      value={selfReportForm.publicRepos}
                      onChange={e => setSelfReportForm({ ...selfReportForm, publicRepos: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Stars received</label>
                    <input type="number" min="0" value={selfReportForm.starsReceived} onChange={e => setSelfReportForm({ ...selfReportForm, starsReceived: Number(e.target.value) })} className="w-full p-2.5 rounded-xl bg-gray-50 border border-gray-200" />
                  </div>
                </div>
              )}

              {selfReportPlatform !== 'github' && (
                <fieldset className="border-t border-gray-100 pt-4">
                  <legend className="mb-3 text-xs font-extrabold uppercase tracking-wide text-gray-600">Solved by topic</legend>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {CANONICAL_TOPICS.map(topic => (
                      <label key={topic} className="text-[11px] font-semibold text-gray-600">
                        {topic}
                        <input
                          type="number"
                          min="0"
                          max="1000000"
                          value={manualTopicCounts[topic] ?? passport?.topicCounts?.[topic] ?? 0}
                          onChange={event => setManualTopicCounts(current => ({ ...current, [topic]: Number(event.target.value) }))}
                          className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 p-2 text-sm text-gray-900"
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="flex items-center justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowSelfReportModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-extrabold hover:bg-[var(--brand-strong)]"
                >
                  Save & Recompute
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Onboarding Preferences Modal */}
      {showProfileEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form onSubmit={handleSaveProfile} className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-4">
            <div><p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-ink)]">Skill Passport</p><h2 className="mt-1 text-2xl font-black">Edit your profile</h2></div>
            <label className="block text-xs font-bold text-gray-600">Name<input required maxLength={100} value={profileInput.name} onChange={e => setProfileInput({ ...profileInput, name: e.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm"/></label>
            <div className="grid grid-cols-2 gap-3"><label className="block text-xs font-bold text-gray-600">College<input maxLength={160} value={profileInput.college} onChange={e => setProfileInput({ ...profileInput, college: e.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm"/></label><label className="block text-xs font-bold text-gray-600">Graduation year<input type="number" min="2000" max="2100" value={profileInput.gradYear} onChange={e => setProfileInput({ ...profileInput, gradYear: e.target.value })} className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm"/></label></div>
            <label className="block text-xs font-bold text-gray-600">About you<textarea maxLength={1000} rows={4} value={profileInput.bio} onChange={e => setProfileInput({ ...profileInput, bio: e.target.value })} placeholder="What are you building or learning?" className="mt-1 w-full rounded-xl border border-gray-200 p-3 text-sm"/></label>
            <div className="flex justify-end gap-3"><button type="button" onClick={() => setShowProfileEditor(false)} className="rounded-xl px-4 py-2.5 text-sm font-bold text-gray-600">Cancel</button><button className="rounded-xl bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-bold text-white">Save profile</button></div>
          </form>
        </div>
      )}

      {/* Onboarding Preferences Modal */}
      {showOnboardingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center space-x-2 text-[var(--brand-ink)] font-black text-xs uppercase mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Placement Onboarding</span>
            </div>
            <h3 className="text-2xl font-black text-[var(--color-ink)]">Set Up Your Availability & Roles</h3>
            <p className="text-xs text-gray-500 mt-1 mb-6">
              This helps our matching algorithm pair you with students during mutual free time.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Weekly Free Slots for Peer Teaching
                </label>
                <div className="flex flex-wrap gap-2">
                  {DAYS.map(day => {
                    const active = availabilitySlots.some(s => s.day === day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDaySlot(day)}
                        className={`px-3 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                          active
                            ? 'bg-[var(--surface-inverse)] text-white shadow-sm'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Target Roles
                </label>
                <div className="flex flex-wrap gap-2">{ROLE_OPTIONS.map(role=>{const selected=targetRolesInput.split(',').map(value=>value.trim()).includes(role);return <button key={role} type="button" aria-pressed={selected} onClick={()=>{const roles=targetRolesInput.split(',').map(value=>value.trim()).filter(Boolean);setTargetRolesInput(selected?roles.filter(value=>value!==role).join(', '):[...roles,role].join(', '));}} className={`rounded-full border px-3 py-2 text-[10px] font-bold ${selected?'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white':'border-gray-200 bg-white text-gray-600 hover:border-purple-300'}`}>{role}</button>;})}</div>
                <input
                  type="text"
                  value={targetRolesInput.split(',').filter(role=>!ROLE_OPTIONS.includes(role.trim())).map(role=>role.trim()).join(', ')}
                  onChange={e => setTargetRolesInput([...targetRolesInput.split(',').map(role=>role.trim()).filter(role=>ROLE_OPTIONS.includes(role)),...e.target.value.split(',').map(role=>role.trim()).filter(Boolean)].join(', '))}
                  placeholder="Other role interests (optional)"
                  className="mt-3 w-full p-3 rounded-2xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">
                  Coding Profiles
                </label>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={handlesInput.github}
                    onChange={e => setHandlesInput({ ...handlesInput, github: e.target.value })}
                    placeholder="GitHub username (e.g. torvalds)"
                    className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={handlesInput.leetcode}
                    onChange={e => setHandlesInput({ ...handlesInput, leetcode: e.target.value })}
                    placeholder="LeetCode username (e.g. neetcode)"
                    className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-mono"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveOnboarding}
                className="w-full py-3.5 rounded-2xl bg-[var(--brand-primary)] text-white font-extrabold text-sm hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all mt-4"
              >
                Save & Continue to Passport →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
