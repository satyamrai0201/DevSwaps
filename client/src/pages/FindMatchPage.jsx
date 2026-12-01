import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../services/api';
import { getDateInputValue, nextDateForWeekday } from '../services/dateTime';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles,
  Users,
  Compass,
  ArrowRight,
  ShieldCheck,
  Calendar,
  Clock,
  BookOpen,
  Send,
  CheckCircle2,
  X
} from 'lucide-react';

const TOPIC_OPTIONS = ['Arrays', 'Strings', 'Graphs', 'Trees', 'DP', 'Greedy', 'Binary Search', 'Math', 'Recursion/Backtracking', 'Sorting', 'Hashing', 'SQL'];

export default function FindMatchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [matches, setMatches] = useState([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [availabilityOnly, setAvailabilityOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [requestModalCandidate, setRequestModalCandidate] = useState(null);

  // Request form state
  const [topicOffered, setTopicOffered] = useState('');
  const [topicRequested, setTopicRequested] = useState('');
  const [proposedDate, setProposedDate] = useState('');
  const [proposedTime, setProposedTime] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [successBanner, setSuccessBanner] = useState(null);

  const fetchMatches = async () => {
    try {
      const params = new URLSearchParams({ topic: topicFilter, availabilityOnly: String(availabilityOnly) });
      const res = await api.get(`/matches?${params.toString()}`);
      setMatches(res.data.matches || []);
      setLoadError('');
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Could not load matches. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/register`);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2500);
    } catch {
      window.prompt('Copy this link to invite a peer:', `${window.location.origin}/register`);
    }
  };

  useEffect(() => {
    fetchMatches();
  }, [topicFilter, availabilityOnly]);

  const openRequestModal = (match) => {
    setRequestModalCandidate(match);
    setRequestError('');
    setTopicOffered(match.details?.youCanTeach?.[0] || 'Problem solving');
    setTopicRequested(match.details?.theyCanTeach?.[0] || match.passport?.strongTopics?.[0] || 'Data structures');
    const suggestedSlot = match.details?.overlappingSlots?.[0]?.match(/^([^ ]+) (\d{2}:\d{2})-/);
    setProposedTime(suggestedSlot?.[2] || '19:00');
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    setProposedDate(suggestedSlot?.[1] ? nextDateForWeekday(suggestedSlot[1], suggestedSlot[2]) : getDateInputValue(tomorrow));
    setMessage(`Hi ${match.user.name.split(' ')[0]}! I saw our skills complement each other on DevSwap and would love to pair up for a live peer teaching session.`);
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!requestModalCandidate) return;

    setSending(true);
    try {
      const { data } = await api.post('/sessions/request', {
        toUserId: requestModalCandidate.user._id,
        topicsOffered: [topicOffered],
        topicsRequested: [topicRequested],
        proposedTime: {
          date: proposedDate,
          day: new Date(`${proposedDate}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' }),
          time: proposedTime,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        },
        message,
        demoMode: Boolean(requestModalCandidate.user.isSample && import.meta.env.DEV)
      });

      if (data.demoMode) {
        setSuccessBanner('Demo session is ready. Open the room to try live video and collaborative coding.');
        setRequestModalCandidate(null);
        navigate(`/session/${data.session._id}`);
        return;
      }
      setSuccessBanner(`Session request sent to ${requestModalCandidate.user.name}!`);
      setRequestModalCandidate(null);
      // Refresh matches list
      fetchMatches();
    } catch (err) {
      setRequestError(err.response?.data?.message || 'Failed to send session request. Try another time or refresh matches.');
    } finally {
      setSending(false);
      setTimeout(() => setSuccessBanner(null), 5000);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      <main className="w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo overflow-hidden pb-16">
        <Navbar isPurpleSection={false} />

        <div className="px-4 sm:px-8 md:px-12 pt-8">
          {successBanner && (
            <div className="mb-6 p-4 rounded-3xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{successBanner}</span>
            </div>
          )}

          {/* Header */}
          <div className="max-w-3xl mb-10">
            <h1 className="text-3xl sm:text-4xl font-black text-[var(--color-ink)] tracking-tight">
              Find a study partner
            </h1>
            <p className="text-sm text-gray-500 mt-2 font-medium">
              Practice together with peers who bring different strengths.
            </p>
          </div>

          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-gray-100 bg-[var(--surface-muted)] p-4 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-900">
            <label className="text-xs font-bold text-gray-600 dark:text-slate-300">Focus topic<select value={topicFilter} onChange={e => setTopicFilter(e.target.value)} className="ml-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"><option value="">Any topic</option>{TOPIC_OPTIONS.map(topic => <option key={topic} value={topic}>{topic}</option>)}</select></label>
            <label className="flex items-center gap-2 text-xs font-bold text-gray-600 dark:text-slate-300"><input type="checkbox" checked={availabilityOnly} onChange={e => setAvailabilityOnly(e.target.checked)} className="h-4 w-4 accent-[var(--brand-primary)]"/>Only peers with overlapping availability</label>
            {(topicFilter || availabilityOnly) && <button onClick={() => { setTopicFilter(''); setAvailabilityOnly(false); }} className="text-left text-xs font-bold text-[var(--brand-ink)] hover:underline">Clear filters</button>}
          </div>

          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center space-y-3">
              <div className="w-10 h-10 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-bold text-gray-500">Calculating mutual topic compatibility...</p>
            </div>
          ) : loadError ? (
            <div role="alert" className="py-12 text-center bg-rose-50 rounded-4xl p-8 border border-rose-100 max-w-xl mx-auto">
              <h3 className="text-lg font-black text-gray-800">Matches couldn’t load</h3>
              <p className="text-sm text-gray-600 mt-2">{loadError}</p>
              <button onClick={fetchMatches} className="mt-5 px-5 py-2.5 rounded-xl bg-[var(--surface-inverse)] text-white text-sm font-bold">Try again</button>
            </div>
          ) : matches.length === 0 ? (
            <div className="py-14 text-center bg-[var(--surface-muted)] rounded-4xl p-8 border border-gray-100 max-w-2xl mx-auto">
              <Users className="w-11 h-11 text-[var(--brand-ink)] mx-auto mb-4" />
              <h3 className="text-xl font-black text-gray-900">{topicFilter || availabilityOnly ? 'No peers match these filters' : 'Your next study partner is one profile away'}</h3>
              <p className="text-sm text-gray-600 mt-2 max-w-lg mx-auto">
                {topicFilter || availabilityOnly ? 'Clear one or both filters to see more peers.' : user?.handles?.github || user?.handles?.leetcode || user?.handles?.codeforces
                  ? 'There are no available peers to match right now. Invite a classmate and check back as more students join.'
                  : 'Connect GitHub, LeetCode, or Codeforces so peers can find what you can teach and what you want to learn.'}
              </p>
              <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
                <a href="/passport" className="px-5 py-3 rounded-xl bg-[var(--brand-primary)] text-white text-sm font-bold hover:bg-[var(--brand-strong)]">
                  Complete your Skill Passport
                </a>
                <button onClick={copyInviteLink} className="px-5 py-3 rounded-xl bg-white border border-gray-200 text-gray-900 text-sm font-bold hover:border-gray-400">
                  {inviteCopied ? 'Invite link copied' : 'Invite a classmate'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-w-5xl">
              {matches.map((match, idx) => {
                const isMentor = match.user.badges?.some(b => b.id === 'verified_mentor');

                return (
                  <div
                    key={match.user._id}
                    className="p-6 sm:p-7 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 hover:border-gray-300 transition-all shadow-sm hover:shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                  >
                    {/* Peer Info */}
                    <div className="flex items-start space-x-4 min-w-[280px]">
                      <img
                        src={match.user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${match.user.name}`}
                        alt={match.user.name}
                        className="w-16 h-16 rounded-3xl border-2 border-white bg-white p-1 shadow-sm"
                      />
                      <div>
                        <div className="flex items-center space-x-2">
                          <h3 className="text-lg font-black text-[var(--color-ink)]">{match.user.name}</h3>
                          {match.user.isSample && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">Preview</span>}
                          {isMentor && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--brand-deep)] text-white flex items-center space-x-1">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Mentor</span>
                            </span>
                          )}
                        </div>
                        {(match.user.college || match.user.gradYear) && <p className="text-xs text-gray-500 font-semibold mt-0.5">
                          {[match.user.college, match.user.gradYear && `Class of ${match.user.gradYear}`].filter(Boolean).join(' • ')}
                        </p>}
                        <div className="flex items-center space-x-3 text-xs text-gray-400 mt-2 font-mono">
                          <span>Score: <strong className="text-gray-900">{match.passport.score}</strong></span>
                          <span>•</span>
                          <span>Rep: <strong className="text-gray-900">{match.user.reputation?.score ?? '—'} ★</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Skill Exchange Details */}
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {/* You can teach */}
                      <div className="p-3.5 rounded-2xl bg-white border border-gray-100">
                        <span className="text-[10px] font-black uppercase text-emerald-600 block mb-1">
                          You Can Teach Them:
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {match.details.youCanTeach.map((t, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-extrabold text-[11px]">
                              #{t}
                            </span>
                          ))}
                          {!match.details.youCanTeach.length && <span className="text-gray-400">Add skill data to reveal shared topics.</span>}
                        </div>
                      </div>

                      {/* They can teach */}
                      <div className="p-3.5 rounded-2xl bg-white border border-gray-100">
                        <span className="text-[10px] font-black uppercase text-[var(--brand-ink)] block mb-1">
                          They Can Teach You:
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {match.details.theyCanTeach.map((t, i) => (
                            <span key={i} className="px-2 py-0.5 rounded-md bg-purple-50 text-[var(--brand-ink)] font-extrabold text-[11px]">
                              #{t}
                            </span>
                          ))}
                          {!match.details.theyCanTeach.length && <span className="text-gray-400">No complementary topic data yet.</span>}
                        </div>
                      </div>
                    </div>

                    {/* Match Score & CTA */}
                    <div className="flex items-center justify-between lg:flex-col lg:items-end gap-3 flex-shrink-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-3xl font-black font-mono tracking-tight text-[var(--color-ink)]">
                          {match.matchPercentage}%
                        </span>
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-[var(--accent)] text-black uppercase tracking-wider">
                          Fit
                        </span>
                      </div>

                      <button
                        onClick={() => openRequestModal(match)}
                        disabled={match.user.isSample && !import.meta.env.DEV}
                        title={match.user.isSample ? 'Development demo: open a sample session room' : 'Request a meeting and choose a time'}
                        className="px-5 py-2.5 rounded-2xl bg-[var(--surface-inverse)] text-white text-xs font-black hover:bg-neutral-800 transition-all hover:scale-105 active:scale-95 flex items-center space-x-1.5 shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <span>{match.user.isSample ? (import.meta.env.DEV ? 'Try demo session' : 'Preview only') : 'Request a meeting'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Session Request Modal */}
      {requestModalCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-4xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 relative">
            <button
              onClick={() => setRequestModalCandidate(null)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-gray-100 text-gray-500"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-6">
              <span className="text-[10px] font-black uppercase text-[var(--brand-ink)] tracking-wider block mb-1">
                Peer Session Proposal
              </span>
              <h3 className="text-2xl font-black text-[var(--color-ink)]">
                Pair with {requestModalCandidate.user.name}
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {requestModalCandidate.matchPercentage}% algorithmic compatibility
              </p>
            </div>

            <form onSubmit={handleSendRequest} className="space-y-4 text-xs font-semibold">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 uppercase tracking-wider text-[10px] font-bold mb-1">
                    What You Will Teach
                  </label>
                  <select required value={topicOffered} onChange={e => setTopicOffered(e.target.value)} className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200">
                    {[...new Set([topicOffered, ...TOPIC_OPTIONS])].filter(Boolean).map(topic => <option key={topic} value={topic}>{topic}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 uppercase tracking-wider text-[10px] font-bold mb-1">
                    What You Want to Learn
                  </label>
                  <select required value={topicRequested} onChange={e => setTopicRequested(e.target.value)} className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200">
                    {[...new Set([topicRequested, ...TOPIC_OPTIONS])].filter(Boolean).map(topic => <option key={topic} value={topic}>{topic}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-700 uppercase tracking-wider text-[10px] font-bold mb-1">
                    Session date
                  </label>
                  <input
                    type="date"
                    required
                    min={getDateInputValue()}
                    value={proposedDate}
                    onChange={e => setProposedDate(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200"
                  />
                </div>

                <div>
                  <label className="block text-gray-700 uppercase tracking-wider text-[10px] font-bold mb-1">
                    Local start time
                  </label>
                  <input
                    type="time"
                    required
                    value={proposedTime}
                    onChange={e => setProposedTime(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200"
                  />
                </div>
              </div>
              <p className="text-[11px] font-normal text-gray-500">Time uses your local time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). The session room includes video and collaborative coding.{requestModalCandidate.user.isSample ? ' Demo mode opens a sample room immediately.' : ' A room and calendar invite are ready when your peer accepts.'}</p>

              <div>
                <label className="block text-gray-700 uppercase tracking-wider text-[10px] font-bold mb-1">
                  Message to Peer
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-normal"
                />
              </div>

              {requestError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:border-rose-300/20 dark:bg-rose-300/10 dark:text-rose-200">{requestError}</p>}
              <button
                type="submit"
                disabled={sending}
                className="w-full py-3.5 rounded-2xl bg-[var(--brand-primary)] text-white font-black text-xs hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all disabled:opacity-50 mt-2 flex items-center justify-center space-x-1.5"
              >
                <span>{sending ? 'Sending Proposal...' : 'Send Session Request'}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
