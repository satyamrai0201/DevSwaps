import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import ScoreRing from '../components/ScoreRing';
import api from '../services/api';
import {
  ShieldCheck,
  Award,
  GitBranch,
  Code2,
  Trophy,
  Share2,
  Check,
  ArrowLeft
} from 'lucide-react';

export default function PublicPassportPage() {
  const { identifier } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await api.get(`/passport/public/${identifier}`);
        setData(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [identifier]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--surface-page)] flex items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[var(--surface-page)] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md text-center shadow-lg">
          <h3 className="text-xl font-black text-gray-900 mb-2">Passport Not Found</h3>
          <p className="text-xs text-gray-500 mb-6">No public Skill Passport was found for that profile.</p>
          <Link to="/" className="px-5 py-2.5 bg-[var(--brand-primary)] text-white text-xs font-bold rounded-xl">
            Go to DevSwap Home
          </Link>
        </div>
      </div>
    );
  }

  const { user, passport } = data;
  const pStats = passport.platformStats || {};

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-8 flex justify-center">
      <div className="w-full max-w-4xl bg-white rounded-4xl sm:rounded-5xl shadow-wollo p-6 sm:p-10 border border-gray-100">
        <div className="flex items-center justify-between pb-6 border-b border-gray-100">
          <Link to="/" className="flex items-center space-x-2 text-xs font-bold text-gray-500 hover:text-black">
            <ArrowLeft className="w-4 h-4" />
            <span>DevSwap Skill Passport</span>
          </Link>
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            }}
            className="px-4 py-2 rounded-xl bg-gray-100 text-xs font-bold flex items-center space-x-1 hover:bg-gray-200"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        {/* Profile Card */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6 my-8">
          <div className="flex items-center space-x-4">
            <img
              src={user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name}`}
              alt={user.name}
              className="w-20 h-20 rounded-3xl border-2 border-gray-100 bg-[var(--surface-muted)] p-1"
            />
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-3xl font-black text-[var(--color-ink)]">{user.name}</h1>
                {user.badges?.some(b => b.id === 'verified_mentor') && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[var(--brand-deep)] text-white flex items-center space-x-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Verified Mentor</span>
                  </span>
                )}
              </div>
              {(user.college || user.gradYear) && <p className="text-sm text-gray-500 font-semibold mt-0.5">
                {[user.college, user.gradYear && `Class of ${user.gradYear}`].filter(Boolean).join(' • ')}
              </p>}
              <div className="text-xs font-mono text-gray-400 mt-1">
                {(user.badges || []).filter(b => b.kind === 'rank').slice(-1).map(badge => `${badge.icon} ${badge.name} · `)}Reputation: {user.reputation?.score ?? '—'} ★ ({user.reputation?.sessionCount || 0} peer sessions) · {user.reputation?.streak || 0} day streak
              </div>
            </div>
          </div>

          <div className="bg-[var(--accent)] p-4 rounded-3xl flex items-center space-x-4 shadow-sm">
            <div>
              <span className="text-[10px] font-black uppercase text-black block">Skill Score</span>
              <span className="text-xs opacity-75">Calculated from saved stats</span>
            </div>
            <ScoreRing score={passport.score} size={100} strokeWidth={9} color="var(--color-ink)" />
          </div>
        </div>

        {/* Platform Stat Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="p-5 rounded-3xl bg-[var(--accent-warm)] text-white">
            <GitBranch className="w-5 h-5 mb-2" />
            <span className="text-xs opacity-80 uppercase block">GitHub</span>
            <span className="text-2xl font-black">{pStats.github?.publicRepos ?? '—'} Repos</span>
            <span className="text-[10px] block opacity-90 mt-1">{pStats.github?.isSelfReported ? `${pStats.github?.starsReceived ?? '—'} stars (self-reported)` : `${pStats.github?.starsReceived ?? '—'} stars across latest ${pStats.github?.starsSampledRepos ?? 0} public repos`}</span>
            <span className="text-[10px] block opacity-90 mt-1">{pStats.github?.isSelfReported ? 'Self-reported' : pStats.github?.connected ? 'Public profile data' : 'No profile data'}</span>
          </div>

          <div className="p-5 rounded-3xl bg-[var(--brand-strong)] text-white">
            <Code2 className="w-5 h-5 mb-2" />
            <span className="text-xs opacity-80 uppercase block">LeetCode</span>
            <span className="text-2xl font-black">{pStats.leetcode?.totalSolved ?? '—'} Solved</span>
            <span className="text-[10px] block opacity-90 mt-1">Rating: {pStats.leetcode?.contestRating ?? 'N/A'}</span>
            <span className="text-[10px] block opacity-90 mt-1">{pStats.leetcode?.isSelfReported ? 'Self-reported' : pStats.leetcode?.connected ? 'Public profile data' : 'No profile data'}</span>
          </div>

          <div className="p-5 rounded-3xl bg-[var(--brand-primary)] text-white">
            <Trophy className="w-5 h-5 mb-2" />
            <span className="text-xs opacity-80 uppercase block">Codeforces</span>
            <span className="text-2xl font-black">{pStats.codeforces?.rating ?? '—'} Rating</span>
            <span className="text-[10px] block opacity-90 mt-1 capitalize">Rank: {pStats.codeforces?.rank || 'N/A'}</span>
            <span className="text-[10px] block opacity-90 mt-1">{pStats.codeforces?.isSelfReported ? 'Self-reported' : pStats.codeforces?.connected ? 'Public profile data' : 'No profile data'}</span>
          </div>
        </div>

        {/* Topics */}
        <div className="p-6 rounded-3xl bg-[var(--surface-muted)] border border-gray-100">
          <h4 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-3">Topic Strengths</h4>
          <div className="flex flex-wrap gap-2">
            {(passport.strongTopics || []).map((t, i) => (
              <span key={i} className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-[var(--brand-primary)] text-white">
                #{t}
              </span>
            ))}
          </div>
        </div>

        <section className="mt-5 rounded-3xl border border-gray-100 bg-[var(--surface-muted)] p-6">
          <div className="flex items-end justify-between gap-3"><div><h2 className="text-xl font-black">Selected projects</h2><p className="mt-1 text-sm text-gray-500">Work, tools, and ideas {user.name} has shared.</p></div><span className="text-xs font-bold text-gray-400">{data.projects?.length||0}</span></div>
          {data.projects?.length?<div className="mt-4 grid gap-3 sm:grid-cols-2">{data.projects.map(project=><article key={project.id} className="rounded-2xl border border-gray-100 bg-white p-4"><p className="text-[10px] font-bold uppercase text-[var(--brand-ink)]">{project.role||'Project'}</p><h3 className="mt-1 font-black">{project.title}</h3><p className="mt-1 text-xs text-gray-500">{project.summary}</p><div className="mt-3 flex flex-wrap gap-1.5">{(project.skills||[]).map(skill=><span key={skill} className="rounded-full bg-purple-50 px-2.5 py-1 text-[10px] font-bold text-purple-900">{skill}</span>)}</div><div className="mt-3 flex gap-3">{project.repo_url&&<a className="text-xs font-bold text-[var(--brand-ink)]" href={project.repo_url} target="_blank" rel="noreferrer">Code ↗</a>}{project.live_url&&<a className="text-xs font-bold text-[var(--brand-ink)]" href={project.live_url} target="_blank" rel="noreferrer">Live ↗</a>}</div></article>)}</div>:<p className="mt-4 text-sm text-gray-500">No public projects shared yet.</p>}
        </section>

        <div className="mt-5 p-6 rounded-3xl bg-gradient-to-br from-[var(--brand-deep)] to-[var(--brand-strong)] text-white">
          <h4 className="text-xs font-black uppercase tracking-wider text-[var(--accent)]">Peer session gifts</h4>
          <p className="mt-1 text-sm text-white/70">{user.reputation?.sessionCount || 0} completed sessions · {user.badges?.filter(b => b.kind === 'milestone_gift').length || 0} milestones unlocked</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(user.badges || []).filter(b => b.kind === 'milestone_gift').map(badge => <span key={badge.id} title={badge.description} className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold">{badge.icon} {badge.name}</span>)}
            {!user.badges?.some(b => b.kind === 'milestone_gift') && <span className="text-xs text-white/60">Their first profile gift unlocks after session one.</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
