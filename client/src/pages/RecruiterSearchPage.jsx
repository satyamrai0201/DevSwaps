import React, { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import ScoreRing from '../components/ScoreRing';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Search,
  Filter,
  ShieldCheck,
  TrendingUp,
  Bookmark,
  BookmarkCheck,
  Download,
  ExternalLink,
  X,
  Plus,
  Check,
  SlidersHorizontal,
  ChevronDown
} from 'lucide-react';

const ALL_TOPICS = [
  'Arrays', 'Strings', 'Graphs', 'Trees', 'DP',
  'Greedy', 'Binary Search', 'Math', 'Recursion/Backtracking',
  'Sorting', 'Hashing', 'SQL'
];
const ROLE_OPTIONS = ['Software Engineer', 'Frontend Engineer', 'Backend Engineer', 'Full Stack Engineer', 'Mobile Engineer', 'Data Engineer', 'Machine Learning Engineer', 'Product Designer', 'DevOps Engineer'];

export default function RecruiterSearchPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [minScore, setMinScore] = useState(60);
  const [selectedTopics, setSelectedTopics] = useState([]);
  const [minReputation, setMinReputation] = useState(0);
  const [verifiedMentorOnly, setVerifiedMentorOnly] = useState(false);
  const [gradYear, setGradYear] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [sortBy, setSortBy] = useState('score');

  // Shortlists state
  const [shortlists, setShortlists] = useState([]);
  const [activeCandidateForShortlist, setActiveCandidateForShortlist] = useState(null);
  const [newShortlistName, setNewShortlistName] = useState('');
  const [shortlistSuccessMsg, setShortlistSuccessMsg] = useState(null);

  // Passport Preview Modal
  const [previewCandidate, setPreviewCandidate] = useState(null);
  const [interviewDateTime, setInterviewDateTime] = useState('');
  const [interviewMessage, setInterviewMessage] = useState('');
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [interviewNotice, setInterviewNotice] = useState('');

  const sendInterviewInvite = async (event) => {
    event.preventDefault();
    if (!previewCandidate || !interviewDateTime) return;
    setInterviewBusy(true);
    setInterviewNotice('');
    const [date, time] = interviewDateTime.split('T');
    const weekday = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
    try {
      const result = await api.post('/recruiter/interviews', {
        studentId: previewCandidate._id,
        message: interviewMessage,
        proposedTime: { date, time, day: weekday, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }
      });
      setInterviewNotice(result.data.message || 'Interview invitation sent.');
      setInterviewDateTime('');
      setInterviewMessage('');
    } catch (error) {
      setInterviewNotice(error.response?.data?.message || 'Could not send the invitation. Try again.');
    } finally { setInterviewBusy(false); }
  };

  const fetchTalent = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        query: searchQuery,
        minScore,
        topics: selectedTopics.join(','),
        minReputation,
        verifiedMentor: verifiedMentorOnly ? 'true' : 'false',
        gradYear,
        targetRole,
        sort: sortBy
      });

      const res = await api.get(`/recruiter/search?${params.toString()}`);
      setStudents(res.data.students || []);
      setTotal(res.data.total || 0);
      setSearchError('');
    } catch (err) {
      setSearchError(err.response?.data?.message || 'Candidate search is unavailable. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchShortlists = async () => {
    try {
      const res = await api.get('/recruiter/shortlists');
      setShortlists(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchTalent();
    fetchShortlists();
  }, [minScore, selectedTopics, minReputation, verifiedMentorOnly, gradYear, targetRole, sortBy]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchTalent();
  };

  const toggleTopic = (topic) => {
    if (selectedTopics.includes(topic)) {
      setSelectedTopics(selectedTopics.filter(t => t !== topic));
    } else {
      setSelectedTopics([...selectedTopics, topic]);
    }
  };

  const handleAddToShortlist = async (shortlistId, studentId) => {
    try {
      await api.put(`/recruiter/shortlists/${shortlistId}`, {
        action: 'add',
        studentId
      });
      await fetchShortlists();
      setShortlistSuccessMsg('Student added to shortlist!');
      setTimeout(() => setShortlistSuccessMsg(null), 3000);
      setActiveCandidateForShortlist(null);
    } catch (err) {
      alert('Failed to update shortlist');
    }
  };

  const handleCreateShortlistAndAdd = async (e) => {
    e.preventDefault();
    if (!newShortlistName.trim() || !activeCandidateForShortlist) return;

    try {
      await api.post('/recruiter/shortlists', {
        name: newShortlistName.trim(),
        studentIds: [activeCandidateForShortlist._id]
      });
      setNewShortlistName('');
      await fetchShortlists();
      setShortlistSuccessMsg('Created shortlist and added candidate!');
      setTimeout(() => setShortlistSuccessMsg(null), 3000);
      setActiveCandidateForShortlist(null);
    } catch (err) {
      alert('Failed to create shortlist');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      <main className="w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo overflow-hidden pb-16">
        <Navbar isPurpleSection={false} />

        <div className="px-4 sm:px-8 md:px-12 pt-8">
          {shortlistSuccessMsg && (
            <div className="mb-6 p-4 rounded-3xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
              {shortlistSuccessMsg}
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-primary)]/10 px-3.5 py-1.5 rounded-full inline-block mb-2">
                Recruiter Talent Engine
              </span>
              <h1 className="text-3xl font-extrabold text-[var(--color-ink)] tracking-tight">Find early-career talent</h1>
              <p className="text-xs text-gray-500 mt-1">
                Compare source-labeled coding signals, project work, role interests, and peer reputation.
              </p>
            </div>
          </div>

          {/* Filters Bar Card */}
          <div className="bg-[var(--surface-muted)] rounded-4xl p-6 sm:p-8 border border-gray-100 mb-8 space-y-6">
            {/* Top row: search & sort */}
            <div className="flex flex-col sm:flex-row gap-3">
              <form onSubmit={handleSearchSubmit} className="flex-1 relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-4 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search candidate name, college (e.g. Stanford, MIT, IIT)..."
                  className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-gray-200 text-xs font-medium focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </form>

              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold text-gray-500">Sort:</span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  className="px-3.5 py-3 rounded-2xl bg-white border border-gray-200 text-xs font-bold focus:outline-none"
                >
                  <option value="score">Top Skill Score</option>
                  <option value="growth">Highest 30d Growth</option>
                  <option value="reputation">Highest Reputation</option>
                </select>
              </div>
            </div>

            {/* Filter controls row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-gray-200/60 text-xs font-bold">
              {/* Min Score Slider */}
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-gray-600">Min Skill Score:</span>
                  <span className="font-mono text-[var(--brand-ink)]">{minScore}/100</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="95"
                  value={minScore}
                  onChange={e => setMinScore(Number(e.target.value))}
                  className="w-full accent-[var(--brand-primary)]"
                />
              </div>

              {/* Verified Mentor Toggle */}
              <div className="flex items-center space-x-2 pt-3 sm:pt-0">
                <input
                  type="checkbox"
                  id="verifiedMentor"
                  checked={verifiedMentorOnly}
                  onChange={e => setVerifiedMentorOnly(e.target.checked)}
                  className="w-4 h-4 rounded text-[var(--brand-ink)] accent-[var(--brand-primary)]"
                />
                <label htmlFor="verifiedMentor" className="cursor-pointer text-gray-700 flex items-center space-x-1">
                  <ShieldCheck className="w-4 h-4 text-[var(--brand-ink)]" />
                  <span>Verified Mentors Only</span>
                </label>
              </div>

              {/* Grad Year */}
              <div>
                <select
                  value={gradYear}
                  onChange={e => setGradYear(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-200"
                >
                  <option value="">All Graduation Years</option>
                  <option value="2024">Class of 2024</option>
                  <option value="2025">Class of 2025 (Graduating)</option>
                  <option value="2026">Class of 2026 (Internships)</option>
                  <option value="2027">Class of 2027</option>
                </select>
              </div>

              {/* Min Reputation */}
              <div>
                <select
                  value={minReputation}
                  onChange={e => setMinReputation(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-200"
                >
                  <option value="0">All Reputations</option>
                  <option value="4.0">4.0+ Stars</option>
                  <option value="4.5">4.5+ Stars</option>
                  <option value="4.8">4.8+ Stars</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[minmax(220px,320px)_1fr] sm:items-center text-xs">
              <label className="font-bold text-gray-600">Hiring for
                <select value={targetRole} onChange={e => setTargetRole(e.target.value)} className="mt-1 block w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-xs font-semibold">
                  <option value="">Any role</option>{ROLE_OPTIONS.map(role => <option key={role} value={role}>{role}</option>)}
                </select>
              </label>
              <p className="text-gray-500">Candidate fit considers stated role interests, source-labeled coding data, portfolio work, and peer reputation.</p>
            </div>

            {/* Topic multi-select chips */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-2">
                Filter by Strong Topics
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALL_TOPICS.map(topic => {
                  const active = selectedTopics.includes(topic);
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleTopic(topic)}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold transition-all ${
                        active
                          ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                          : 'bg-white text-gray-600 border border-gray-200 hover:border-black'
                      }`}
                    >
                      #{topic}
                    </button>
                  );
                })}
                {selectedTopics.length > 0 && (
                  <button
                    onClick={() => setSelectedTopics([])}
                    className="px-2 py-1 text-xs text-red-500 font-bold hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Results Summary */}
          <div className="flex items-center justify-between mb-6">
            <span className="text-xs font-bold text-gray-500">
              Showing <strong className="text-black">{total}</strong> student candidates
            </span>
          </div>

          {/* Candidate Cards Grid */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <div className="w-10 h-10 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : searchError ? (
            <div role="alert" className="p-12 text-center bg-rose-50 rounded-4xl border border-rose-100">
              <p className="text-sm font-bold text-gray-800">Search couldn’t load</p>
              <p className="text-xs text-gray-600 mt-1">{searchError}</p>
              <button onClick={fetchTalent} className="mt-4 px-4 py-2 rounded-xl bg-[var(--surface-inverse)] text-white text-xs font-bold">Try again</button>
            </div>
          ) : students.length === 0 ? (
            <div className="p-12 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100">
              <p className="text-sm font-bold text-gray-700">No candidates match your current filter criteria.</p>
              <p className="text-xs text-gray-400 mt-1">Try lowering the minimum score or clearing topic filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {students.map(student => (
                <div
                  key={student._id}
                  className="p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 hover:border-gray-300 transition-all shadow-sm hover:shadow-md flex flex-col justify-between"
                >
                  <div>
                    {/* Top row: Avatar, Info & Score */}
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center space-x-3">
                        <img
                          src={student.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${student.name}`}
                          alt={student.name}
                          className="w-12 h-12 rounded-2xl bg-white border border-gray-200 p-0.5"
                        />
                        <div>
                          <h3 className="text-base font-black text-[var(--color-ink)] leading-tight">{student.name}</h3>
                          {student.college && <p className="text-xs text-gray-500 font-medium truncate max-w-[150px]">{student.college}</p>}
                          {student.gradYear && <span className="text-[10px] text-gray-400 font-mono">Class of {student.gradYear}</span>}
                        </div>
                      </div>

                      <div className="bg-[var(--accent)] px-3 py-1.5 rounded-2xl text-center shadow-sm">
                        <span className="text-[10px] font-black uppercase block leading-none">Score</span>
                        <span className="text-xl font-black font-mono leading-none">{student.passport.score}</span>
                      </div>
                    </div>

                    {/* Badges & Growth */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-4">
                      {student.isSample && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">Demo profile</span>}
                      {student.isVerifiedMentor && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--brand-deep)] text-white flex items-center space-x-1">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified Mentor</span>
                        </span>
                      )}
                      {student.growth30d !== null && student.growth30d !== undefined && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center space-x-1">
                        <TrendingUp className="w-3 h-3" />
                        <span>{student.growth30d > 0 ? '+' : ''}{student.growth30d}% (30d)</span>
                      </span>}
                      {Object.values(student.passport.platformStats || {}).some(platform => platform.isSelfReported) && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 border border-amber-200 text-amber-800">Includes self-reported data</span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 font-mono">
                        {student.reputation?.score ?? '—'} ★
                      </span>
                    </div>

                    {/* Strong Topics */}
                    {student.targetRoles?.length > 0 && <div className="mb-3"><span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-1">Interested in</span><div className="flex flex-wrap gap-1">{student.targetRoles.map(role => <span key={role} className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-bold text-violet-800">{role}</span>)}</div></div>}
                    <div className="mb-4">
                      <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block mb-1">
                        Top Strong Topics
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(student.passport.strongTopics || []).map((t, idx) => (
                          <span key={idx} className="px-2 py-0.5 rounded-md bg-[var(--brand-primary)]/10 text-[var(--brand-ink)] font-bold text-[11px]">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-4 border-t border-gray-200/60 flex items-center justify-between gap-2">
                    <button
                      onClick={() => setPreviewCandidate(student)}
                      className="px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-800 hover:border-black flex items-center space-x-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>View Passport</span>
                    </button>

                    <button
                      onClick={() => setActiveCandidateForShortlist(student)}
                      className="px-3.5 py-2 rounded-xl bg-[var(--surface-inverse)] text-white text-xs font-extrabold hover:bg-neutral-800 flex items-center space-x-1 shadow-sm"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Shortlist</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Candidate Shortlist Modal */}
      {activeCandidateForShortlist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 relative">
            <button
              onClick={() => setActiveCandidateForShortlist(null)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-gray-100 text-gray-500"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-black text-[var(--color-ink)]">
              Shortlist {activeCandidateForShortlist.name}
            </h3>
            <p className="text-xs text-gray-500 mt-1 mb-5">
              Add this student to an existing pipeline or create a new candidate list.
            </p>

            {/* Existing Shortlists */}
            <div className="space-y-2 mb-6">
              <span className="text-[10px] font-black uppercase text-gray-400 block">Existing Lists</span>
              {shortlists.length === 0 ? (
                <p className="text-xs text-gray-400 italic">No shortlists created yet.</p>
              ) : (
                shortlists.map(s => {
                  const alreadyIn = s.studentIds?.some(st => (st._id || st) === activeCandidateForShortlist._id);
                  return (
                    <button
                      key={s._id}
                      onClick={() => !alreadyIn && handleAddToShortlist(s._id, activeCandidateForShortlist._id)}
                      disabled={alreadyIn}
                      className={`w-full p-3 rounded-2xl border text-xs font-bold flex items-center justify-between text-left ${
                        alreadyIn
                          ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                          : 'bg-[var(--surface-muted)] hover:bg-[var(--brand-primary)]/10 hover:border-[var(--brand-primary)] border-gray-200 text-[var(--color-ink)]'
                      }`}
                    >
                      <span>{s.name} ({s.studentIds?.length || 0})</span>
                      {alreadyIn ? <Check className="w-4 h-4 text-emerald-600" /> : <Plus className="w-4 h-4 text-gray-400" />}
                    </button>
                  );
                })
              )}
            </div>

            {/* Create New Shortlist Form */}
            <form onSubmit={handleCreateShortlistAndAdd} className="pt-4 border-t border-gray-100">
              <span className="text-[10px] font-black uppercase text-gray-400 block mb-2">Create New Shortlist</span>
              <div className="flex space-x-2">
                <input
                  type="text"
                  required
                  value={newShortlistName}
                  onChange={e => setNewShortlistName(e.target.value)}
                  placeholder="e.g. SDE Interns Summer 2025"
                  className="flex-1 p-2.5 rounded-xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-medium"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-black hover:bg-[var(--brand-strong)]"
                >
                  Create & Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Candidate Full Passport Preview Modal */}
      {previewCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setPreviewCandidate(null)}
              className="absolute top-5 right-5 p-2 rounded-full hover:bg-gray-100 text-gray-500"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-4 mb-6">
              <img
                src={previewCandidate.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${previewCandidate.name}`}
                alt={previewCandidate.name}
                className="w-16 h-16 rounded-2xl bg-[var(--surface-muted)] p-1 border"
              />
              <div>
                <h3 className="text-2xl font-black">{previewCandidate.name}</h3>
                {(previewCandidate.college || previewCandidate.gradYear) && <p className="text-xs text-gray-500 font-semibold">{[previewCandidate.college, previewCandidate.gradYear && `Class of ${previewCandidate.gradYear}`].filter(Boolean).join(' • ')}</p>}
                <div className="mt-1 flex items-center space-x-2">
                  <span className="text-xs font-mono text-gray-700">Reputation: {previewCandidate.reputation?.score ?? '—'} ★</span>
                  {previewCandidate.isVerifiedMentor && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--brand-deep)] text-white">
                      Verified Mentor
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Score Ring & Subscores */}
            <div className="p-6 rounded-3xl bg-[var(--accent)] flex items-center justify-between mb-6">
              <div>
                <span className="text-xs font-black uppercase text-black">Skill Score</span>
                <p className="text-xs opacity-75 mt-0.5">LeetCode, Codeforces & GitHub</p>
              </div>
              <ScoreRing score={previewCandidate.passport.score} size={90} strokeWidth={8} color="var(--color-ink)" />
            </div>

            {/* Platform breakdowns */}
            <div className="grid grid-cols-3 gap-3 mb-3 text-xs">
              <div className="p-4 rounded-2xl bg-[var(--accent-warm)] text-white">
                <span className="font-black uppercase block text-[10px]">GitHub</span>
                <span className="text-xl font-black">{previewCandidate.passport.platformStats?.github?.connected ? `${previewCandidate.passport.platformStats.github.publicRepos ?? 0} Repos` : '—'}</span>
                <span className="block text-[10px] mt-1">{previewCandidate.passport.platformStats?.github?.isSelfReported ? 'Self-reported' : previewCandidate.passport.platformStats?.github?.connected ? 'Public profile' : 'Not connected'}</span>
              </div>
              <div className="p-4 rounded-2xl bg-[var(--brand-strong)] text-white">
                <span className="font-black uppercase block text-[10px]">LeetCode</span>
                <span className="text-xl font-black">{previewCandidate.passport.platformStats?.leetcode?.connected ? `${previewCandidate.passport.platformStats.leetcode.totalSolved ?? 0} Solved` : '—'}</span>
                <span className="block text-[10px] mt-1">{previewCandidate.passport.platformStats?.leetcode?.isSelfReported ? 'Self-reported' : previewCandidate.passport.platformStats?.leetcode?.connected ? 'Public profile' : 'Not connected'}</span>
              </div>
              <div className="p-4 rounded-2xl bg-[var(--brand-primary)] text-white">
                <span className="font-black uppercase block text-[10px]">Codeforces</span>
                <span className="text-xl font-black">{previewCandidate.passport.platformStats?.codeforces?.connected ? `${previewCandidate.passport.platformStats.codeforces.rating ?? 0} Rating` : '—'}</span>
                <span className="block text-[10px] mt-1">{previewCandidate.passport.platformStats?.codeforces?.isSelfReported ? 'Self-reported' : previewCandidate.passport.platformStats?.codeforces?.connected ? 'Public profile' : 'Not connected'}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mb-6">
              {[
                ['GitHub', previewCandidate.handles?.github, `https://github.com/${encodeURIComponent(previewCandidate.handles?.github || '')}`],
                ['LeetCode', previewCandidate.handles?.leetcode, `https://leetcode.com/u/${encodeURIComponent(previewCandidate.handles?.leetcode || '')}/`],
                ['Codeforces', previewCandidate.handles?.codeforces, `https://codeforces.com/profile/${encodeURIComponent(previewCandidate.handles?.codeforces || '')}`]
              ].filter(([, handle]) => handle).map(([label, handle, url]) => (
                <a key={label} href={url} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:border-[var(--brand-primary)]">
                  {label} · {handle}
                </a>
              ))}
            </div>

            {/* Topics */}
            <div className="p-4 rounded-2xl bg-[var(--surface-muted)] mb-6">
              <span className="text-[10px] font-black uppercase text-gray-400 block mb-2">Topic Strengths</span>
              <div className="flex flex-wrap gap-1.5">
                {(previewCandidate.passport.strongTopics || []).map((t, idx) => (
                  <span key={idx} className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--brand-primary)] text-white">
                    #{t}
                  </span>
                ))}
              </div>
            </div>

            <form onSubmit={sendInterviewInvite} className="rounded-2xl border border-violet-200 bg-violet-50 p-4 mb-5">
              <h4 className="text-sm font-extrabold text-gray-900">Invite to an interview</h4>
              <p className="text-xs text-gray-600 mt-1 mb-3">Choose a time in your local time zone. The student will receive an invitation and can accept it with a Google Meet link.</p>
              <div className="grid sm:grid-cols-[1fr_1.4fr_auto] gap-2">
                <input aria-label="Interview date and time" type="datetime-local" required value={interviewDateTime} onChange={event => setInterviewDateTime(event.target.value)} className="min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs" />
                <input aria-label="Interview message" value={interviewMessage} onChange={event => setInterviewMessage(event.target.value)} maxLength={1000} placeholder="Optional note about the role" className="min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs" />
                <button disabled={interviewBusy} className="rounded-xl bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{interviewBusy ? 'Sending…' : 'Send invite'}</button>
              </div>
              {interviewNotice && <p role="status" className="mt-2 text-xs font-semibold text-violet-900">{interviewNotice}</p>}
            </form>

            {/* Privacy Notice */}
            <p className="text-[11px] text-gray-400 text-center italic">
              Student personal email & weekly availability are protected by DevSwap student privacy controls.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
