import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';
import {
  ArrowUpRight,
  Sparkles,
  GitBranch,
  Code2,
  Trophy,
  CheckCircle2,
  Users,
  Video,
  Star,
  ChevronRight,
  ShieldCheck,
  TrendingUp,
  Cpu
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { AbstractShapesBackground } from '../components/DecorativeShapes';
import api from '../services/api';
import BrandLogo from '../components/BrandLogo';

export default function LandingPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [selectedTimeRange, setSelectedTimeRange] = useState('1 month');
  const [platformStats, setPlatformStats] = useState({ growthHistory: [] });
  const [statsAvailable, setStatsAvailable] = useState(false);
  const rangeDays = { '3 days': 3, '1 week': 7, '1 month': 30, '3 months': 90, '6 months': 180, '1 year': 365 };
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - rangeDays[selectedTimeRange]);
  const growthData = (platformStats.growthHistory || [])
    .filter(point => new Date(`${point.date}T00:00:00`) >= cutoff)
    .map(point => ({ ...point, name: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(`${point.date}T00:00:00`)) }));

  // Fetch live stats from backend
  useEffect(() => {
    async function loadStats() {
      try {
        const res = await api.get('/stats/platform');
        if (res.data) {
          setPlatformStats(res.data);
          setStatsAvailable(true);
        }
        } catch (err) {
          console.warn('Platform statistics are currently unavailable.');
      }
    }
    loadStats();
  }, []);

  // Scroll detection for Purple Transition
  const [isPurpleSection, setIsPurpleSection] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      // Transition when user scrolls down ~380px into Section B
      setIsPurpleSection(scrollY > 380 && scrollY < 1250);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      {/* Outer Wollo Container (Large White Rounded Card) */}
      <main
        className={`w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo transition-colors duration-700 overflow-hidden relative ${
          isPurpleSection ? 'bg-[var(--brand-deep)]' : 'bg-white'
        }`}
      >
        {/* Floating Pill Navbar on top */}
        <Navbar isPurpleSection={isPurpleSection} />

        {/* Brand promise and product preview */}
        <section className="relative z-10 grid items-center gap-12 px-5 pb-20 pt-16 sm:px-10 sm:pt-24 lg:grid-cols-[1.05fr_.95fr] lg:px-16 lg:pb-28">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45 }} className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--brand-soft)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-bold text-[var(--brand-ink)]">
              <ShieldCheck className="h-4 w-4" /><span>Skills with evidence. Progress with peers.</span>
            </div>
            <h1 className="text-5xl font-extrabold leading-[1.04] tracking-[-.055em] text-[var(--color-ink)] sm:text-6xl lg:text-[4.5rem]">
              Show what you know.<br /><span className="text-[var(--brand-ink)]">Grow with your peers.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-gray-600 sm:text-lg">
              Build a source-linked Skill Passport, learn by teaching, and help early-career recruiters see the work behind your potential.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {!authLoading && !user ? <>
                <Link to="/register" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3.5 text-sm font-bold text-white shadow-wollo-pop transition hover:-translate-y-0.5 hover:bg-[var(--brand-strong)]">Build your Skill Passport <ArrowUpRight className="h-4 w-4" /></Link>
                <Link to="/register?role=recruiter" className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-6 py-3.5 text-sm font-bold text-[var(--color-ink)] transition hover:border-[var(--brand-primary)]">Find early-career talent</Link>
              </> : user ? <Link to={user.role === 'RECRUITER' ? '/recruiter' : '/matches'} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 py-3.5 text-sm font-bold text-white shadow-wollo-pop">{user.role === 'RECRUITER' ? 'Explore candidates' : 'Find a learning partner'} <ArrowUpRight className="h-4 w-4" /></Link> : null}
            </div>
            <p className="mt-5 text-xs text-gray-500">GitHub · LeetCode · Codeforces · Peer sessions</p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55, delay: .08 }} className="relative mx-auto w-full max-w-[540px]">
            <div aria-hidden="true" className="absolute -right-4 -top-5 h-32 w-32 rounded-full bg-[var(--brand-soft)] blur-2xl" />
            <div className="relative rounded-[2rem] border border-gray-200 bg-[var(--surface-card)] p-5 shadow-wollo sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-5">
                <div><p className="text-xs font-bold uppercase tracking-[.14em] text-[var(--brand-ink)]">Skill Passport</p><h2 className="mt-2 text-xl font-extrabold tracking-tight text-[var(--color-ink)]">A clearer view of your work</h2><p className="mt-1 text-sm text-gray-500">One profile. Evidence from the platforms you use.</p></div>
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-ink)]"><ShieldCheck className="h-6 w-6" /></div>
              </div>
              <div className="mt-5 space-y-3">
                {[
                  { name: 'GitHub', detail: 'Projects and public contribution signals', icon: <GitBranch className="h-5 w-5" />, tint: 'bg-[var(--brand-soft)] text-[var(--brand-ink)]' },
                  { name: 'LeetCode', detail: 'Problem-solving practice and topic strengths', icon: <Code2 className="h-5 w-5" />, tint: 'bg-[var(--accent-soft)] text-[var(--warning)]' },
                  { name: 'Codeforces', detail: 'Contest performance and problem history', icon: <Trophy className="h-5 w-5" />, tint: 'bg-[var(--surface-muted)] text-[var(--color-muted)]' }
                ].map(source => <div key={source.name} className="flex items-center gap-3 rounded-2xl bg-[var(--surface-muted)] p-3.5">
                  <div className={`grid h-10 w-10 place-items-center rounded-xl ${source.tint}`}>{source.icon}</div>
                  <div className="min-w-0"><h3 className="text-sm font-bold text-[var(--color-ink)]">{source.name}</h3><p className="text-xs text-gray-500">{source.detail}</p></div>
                  <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-[var(--success)]" aria-label="Supported profile source" />
                </div>)}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--brand-deep)] px-4 py-4 text-white">
                <div><p className="text-xs font-bold text-white/70">Built for shared progress</p><p className="mt-1 text-sm font-semibold">Teach a strength. Learn a new one.</p></div>
                <Users className="h-6 w-6 text-[var(--accent)]" />
              </div>
              <p className="mt-3 text-[11px] leading-5 text-gray-500">Public platform data is labeled by source; manually entered stats stay clearly marked.</p>
            </div>
          </motion.div>
        </section>

        {/* SECTION B: PURPLE HERO TRANSITION SECTION */}
        <section className={`py-20 px-6 sm:px-12 md:px-16 transition-colors duration-700 relative overflow-hidden ${
          isPurpleSection ? 'bg-[var(--brand-deep)] text-white' : 'bg-transparent text-[var(--color-ink)]'
        }`}>
          <AbstractShapesBackground />

          <div className="max-w-5xl mx-auto relative z-10 text-center">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-widest px-4 py-1.5 rounded-full bg-white/20 backdrop-blur-md inline-block mb-4 text-[var(--accent)]">
              Learn by sharing what you know
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight mb-6">
              Your next step is easier<br />
              <span className="text-[var(--brand-ink)]">when you grow together.</span>
            </h2>
            <p className="text-base sm:text-lg max-w-2xl mx-auto opacity-90 font-medium mb-12">
              Teach a topic you know. Learn one you want to master. Build experience together and keep your progress in one place.
            </p>

            {/* 3 Quick Value Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[var(--accent)] text-black flex items-center justify-center font-bold mb-3">
                  01
                </div>
                <h4 className="font-bold text-base mb-1">Skill Passport</h4>
                <p className="text-xs opacity-80">Connect public coding profiles or report your stats clearly.</p>
              </div>

              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[var(--brand-strong)] text-white flex items-center justify-center font-bold mb-3">
                  02
                </div>
                <h4 className="font-bold text-base mb-1">Peer matching</h4>
                <p className="text-xs opacity-80">Find peers who can share the topics you want to learn and learn from what you know.</p>
              </div>

              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[var(--brand-primary)] text-white flex items-center justify-center font-bold mb-3">
                  03
                </div>
                <h4 className="font-bold text-base mb-1">Build reputation</h4>
                <p className="text-xs opacity-80">Build reputation through completed sessions and peer ratings.</p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION C: ADVANCED ANALYTICS ("Your Growth, Measured") */}
        <section id="growth" className="py-20 px-4 sm:px-8 md:px-12 bg-white">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-primary)]/10 px-3.5 py-1.5 rounded-full inline-block mb-3">
              Growth insights
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[var(--color-ink)] tracking-tight">
              Your Growth, Measured
            </h2>
            <p className="text-gray-600 mt-3 text-base">
              Follow changes in your connected coding profiles and see how your topic strengths develop over time.
            </p>
          </div>

          {/* Two rounded light-gray cards side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-6xl mx-auto">
            {/* Left Card: Topic Strength Floating Chips */}
            <div className="lg:col-span-5 bg-[var(--surface-muted)] rounded-4xl p-8 border border-gray-100 flex flex-col justify-between relative overflow-hidden min-h-[380px]">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">Mastery Heatmap</span>
                <h3 className="text-2xl font-black text-[var(--color-ink)] mt-1">Topic Strength</h3>
                <p className="text-xs text-gray-500 mt-1">Calculated from LeetCode tag frequency & Codeforces problem status.</p>
              </div>

              {/* Floating Rotated Pill Chips with gentle animations */}
              <div className="relative h-64 w-full flex items-center justify-center">
                <div className="absolute top-4 left-6 px-4 py-2 rounded-full bg-[var(--brand-primary)] text-white font-extrabold text-sm shadow-md transform -rotate-12 animate-float">
                  #Graphs
                </div>
                <div className="absolute top-8 right-6 px-5 py-2 rounded-full bg-[var(--accent)] text-black font-extrabold text-sm shadow-md transform rotate-12 animate-float" style={{ animationDelay: '1s' }}>
                  #DP
                </div>
                <div className="absolute top-28 left-12 px-4 py-2 rounded-full bg-[var(--brand-strong)] text-white font-extrabold text-sm shadow-md transform rotate-6 animate-float" style={{ animationDelay: '2s' }}>
                  #Trees
                </div>
                <div className="absolute bottom-16 right-10 px-5 py-2.5 rounded-full bg-[var(--surface-inverse)] text-white font-extrabold text-sm shadow-lg transform -rotate-6 animate-float" style={{ animationDelay: '1.5s' }}>
                  #Greedy
                </div>
                <div className="absolute bottom-4 left-8 px-4 py-2 rounded-full bg-white text-gray-800 font-extrabold text-xs shadow-md border border-gray-200 transform rotate-4 animate-float" style={{ animationDelay: '0.8s' }}>
                  #SQL
                </div>
                <div className="absolute bottom-6 right-28 px-4 py-2 rounded-full bg-[var(--accent-warm)] text-white font-extrabold text-xs shadow-md transform -rotate-12 animate-float" style={{ animationDelay: '2.5s' }}>
                  #React
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500 pt-4 border-t border-gray-200/60 font-semibold">
                <span>Strong: Top 3 Solved</span>
                <span className="text-[var(--brand-ink)]">Auto-categorized</span>
              </div>
            </div>

            {/* Right Card: Skill Growth with Stat Tiles & Recharts */}
            <div className="lg:col-span-7 bg-[var(--surface-muted)] rounded-4xl p-8 border border-gray-100 flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">Historical Momentum</span>
                    <h3 className="text-2xl font-black text-[var(--color-ink)] mt-1">Skill Growth</h3>
                  </div>

                  {/* Segmented Time Range Selector (Selected is Black Pill) */}
                  <div className="flex items-center bg-[var(--surface-page)]/70 p-1 rounded-full overflow-x-auto text-xs font-bold">
                    {['3 days', '1 week', '1 month', '3 months', '6 months', '1 year'].map(range => (
                      <button
                        key={range}
                        onClick={() => setSelectedTimeRange(range)}
                        className={`px-3 py-1.5 rounded-full transition-all whitespace-nowrap ${
                          selectedTimeRange === range
                            ? 'bg-[var(--surface-inverse)] text-white shadow-sm'
                            : 'text-gray-600 hover:text-black'
                        }`}
                      >
                        {range}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Two Stat Tiles Stacked */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-[var(--accent)] p-4 rounded-3xl text-[var(--color-ink)] shadow-sm">
                    <span className="text-xs font-bold opacity-80 uppercase">Average skill score</span>
                    <p className="text-2xl sm:text-3xl font-black mt-1">{platformStats.averageScore ?? '—'} / 100</p>
                  </div>
                  <div className="bg-[var(--brand-strong)] p-4 rounded-3xl text-white shadow-sm">
                    <span className="text-xs font-bold opacity-80 uppercase">Completed sessions</span>
                    <p className="text-2xl sm:text-3xl font-black mt-1">{platformStats.sessionsConducted ?? '—'}</p>
                  </div>
                </div>
              </div>

              {/* Smooth Pink Line Chart with Peak Percentage Badges */}
              <div className="h-56 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={growthData}>
                    <defs>
                      <linearGradient id="pinkGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--brand-strong)" stopOpacity={0.6}/>
                        <stop offset="95%" stopColor="var(--brand-strong)" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="name"
                      stroke="#9CA3AF"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis domain={[0, 100]} hide />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-[var(--surface-inverse)] text-white px-3 py-1.5 rounded-full text-xs font-bold shadow-lg">
                              Score: {payload[0].value}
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
                      fill="url(#pinkGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {!growthData.length && <p className="pt-3 text-center text-xs text-gray-500">Growth history will appear as students build their passports.</p>}
            </div>
          </div>
        </section>

        {/* SECTION D: INTEGRATIONS (Huge Heading Text Staggered Cards) */}
        <section id="integrations" className="py-24 px-4 sm:px-8 md:px-12 bg-white relative overflow-hidden">
          {/* Subtle Background Watermark Heading */}
          <div className="absolute top-6 left-1/2 -translate-x-1/2 font-black text-7xl sm:text-9xl text-gray-100/70 select-none pointer-events-none tracking-tighter whitespace-nowrap z-0">
            INTEGRATIONS
          </div>

          <div className="relative z-10 text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-strong)]/20 px-3.5 py-1.5 rounded-full inline-block mb-3">
              Profile Integrations
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[var(--color-ink)] tracking-tight">
              Connect Profiles. Build Context.
            </h2>
            <p className="text-gray-600 mt-2 text-base">
              Add public coding profiles to sync available stats, or enter your numbers as self-reported data.
            </p>
          </div>

          {/* Three Staggered Cards at Different Vertical Offsets (Left low, Middle high, Right low) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto items-center">
            {/* 01 Orange Tile: GitHub (Low offset) */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="mt-8 md:mt-12 flex flex-col group cursor-pointer"
            >
              <div className="mb-3 px-2">
                <span className="text-xs font-extrabold uppercase text-gray-400">01 / Real Projects</span>
                <h4 className="text-lg font-black text-[var(--color-ink)]">Show your real code</h4>
              </div>
              <div className="h-72 rounded-4xl bg-[var(--accent-warm)] p-6 text-white flex flex-col justify-between shadow-lg relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-5xl font-black tracking-tighter font-mono">01</span>
                  <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center">
                    <GitBranch className="w-5 h-5 text-white" />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-black mb-1">GitHub</h3>
                  <p className="text-xs text-white/90 font-medium">Public repos, 90-day commit consistency, stars received & merged PRs.</p>
                </div>

                <div className="flex justify-end">
                  <div className="w-9 h-9 rounded-full bg-white text-[var(--accent-warm)] flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
                    <ArrowUpRight className="w-5 h-5 font-bold" />
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 02 Pink Tile: LeetCode (High offset) */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="flex flex-col group cursor-pointer -mt-4 md:-mt-8"
            >
              <div className="mb-3 px-2">
                <span className="text-xs font-extrabold uppercase text-gray-400">02 / Problem Solving</span>
                <h4 className="text-lg font-black text-[var(--color-ink)]">Prove your problem solving</h4>
              </div>
              <div className="h-80 rounded-4xl bg-[var(--brand-strong)] p-6 text-white flex flex-col justify-between shadow-xl relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2 border border-white/10">
                <div className="flex justify-between items-start">
                  <span className="text-5xl font-black tracking-tighter font-mono">02</span>
                  <div className="w-10 h-10 rounded-2xl bg-black/10 backdrop-blur-md flex items-center justify-center">
                    <Code2 className="w-5 h-5 text-black" />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-black mb-1">LeetCode</h3>
                  <p className="text-xs text-white/85 font-medium">Public profile data includes problem totals and contest ratings where available.</p>
                </div>

                <div className="flex justify-end">
                  <div className="w-9 h-9 rounded-full bg-[var(--surface-inverse)] text-white flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
                    <ArrowUpRight className="w-5 h-5 font-bold" />
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 03 Violet Tile: Codeforces (Low offset) */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="mt-8 md:mt-12 flex flex-col group cursor-pointer"
            >
              <div className="mb-3 px-2">
                <span className="text-xs font-extrabold uppercase text-gray-400">03 / Contest Elo</span>
                <h4 className="text-lg font-black text-[var(--color-ink)]">Show your contest rating</h4>
              </div>
              <div className="h-72 rounded-4xl bg-[var(--brand-primary)] p-6 text-white flex flex-col justify-between shadow-lg relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2">
                <div className="flex justify-between items-start">
                  <span className="text-5xl font-black tracking-tighter font-mono">03</span>
                  <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center">
                    <Trophy className="w-5 h-5 text-white" />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-black mb-1">Codeforces</h3>
                  <p className="text-xs text-white/90 font-medium">Contest rating, current rank, and solve count from your public profile.</p>
                </div>

                <div className="flex justify-end">
                  <div className="w-9 h-9 rounded-full bg-white text-[var(--brand-ink)] flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
                    <ArrowUpRight className="w-5 h-5 font-bold" />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION E: BIG STATS ROWS (With Live DB Count-Up) */}
        <section className="py-20 px-4 sm:px-8 md:px-12 bg-[var(--surface-muted)] border-y border-gray-200">
          <div className="max-w-5xl mx-auto space-y-12">
            {/* Public LeetCode total */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-8 pb-12 border-b border-gray-200">
              <div className="w-20 h-20 rounded-3xl bg-[var(--accent)] flex items-center justify-center shadow-md flex-shrink-0">
                <Code2 className="w-10 h-10 text-black" />
              </div>
              <div className="text-center md:text-left flex-1">
                <span className="block text-xs font-bold uppercase tracking-wide text-gray-500 mb-1">Public LeetCode problems solved</span>
                <span className="text-6xl sm:text-8xl font-black tracking-tighter text-[var(--color-ink)] font-mono">
                  {statsAvailable ? (platformStats.problemsSolvedFormatted ?? '0') : '—'}
                </span>
              </div>
              <div className="max-w-xs text-center md:text-left text-sm text-gray-600 font-semibold leading-relaxed">
                Connected public profiles and clearly labeled self-reported stats help build your Skill Passport.
              </div>
            </div>

            {/* Completed peer sessions */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="w-20 h-20 rounded-3xl bg-[var(--brand-strong)] flex items-center justify-center shadow-md flex-shrink-0">
                <Users className="w-10 h-10 text-white" />
              </div>
              <div className="text-center md:text-left flex-1 relative">
                <span className="inline-block px-3 py-1 rounded-full bg-[var(--brand-strong)] text-white text-xs font-black tracking-wider uppercase transform -rotate-6 shadow-sm mb-1">
                  Completed Sessions
                </span>
                <div className="text-6xl sm:text-8xl font-black tracking-tighter text-[var(--color-ink)] font-mono">
                  {statsAvailable ? (platformStats.sessionsConductedFormatted ?? '0') : '—'}
                </div>
              </div>
              <div className="max-w-xs text-center md:text-left text-sm text-gray-600 font-semibold leading-relaxed">
                Learn from peers, share what you know, and build experience through completed sessions.
              </div>
            </div>
          </div>
        </section>

        {/* SECTION F: HOW IT WORKS (5 Horizontal Cards) */}
        <section id="how-it-works" className="py-24 px-4 sm:px-8 md:px-12 bg-white">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-primary)]/10 px-3.5 py-1.5 rounded-full inline-block mb-3">
              How it works
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[var(--color-ink)] tracking-tight">
              How DevSwap Works
            </h2>
            <p className="text-gray-600 mt-2 text-base">
              Connect your profiles, find a peer, and build reputation through completed sessions.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 max-w-6xl mx-auto">
            {[
              { num: '01', title: 'Connect', desc: 'Link GitHub, LeetCode & Codeforces without passwords.', color: 'bg-[var(--surface-muted)]' },
              { num: '02', title: 'Build your Passport', desc: 'See your score and topic profile from connected or self-reported stats.', color: 'bg-[var(--accent)]' },
              { num: '03', title: 'Match', desc: 'See peers ranked by shared topics, complementary strengths, and availability.', color: 'bg-[var(--brand-strong)]' },
              { num: '04', title: 'Learn Live', desc: 'Meet face to face and work through code together in a shared session room.', color: 'bg-[var(--brand-primary)] text-white' },
              { num: '05', title: 'Build reputation', desc: 'Earn peer ratings through completed sessions.', color: 'bg-[var(--surface-inverse)] text-white' }
            ].map((step, idx) => (
              <div
                key={idx}
                className={`p-6 rounded-3xl border border-gray-100 flex flex-col justify-between h-64 shadow-sm hover:-translate-y-1 transition-transform ${step.color}`}
              >
                <span className="text-3xl font-black font-mono tracking-tight">{step.num}</span>
                <div>
                  <h4 className="text-xl font-black mb-2">{step.title}</h4>
                  <p className="text-xs opacity-85 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION G: FINAL CTA BANNER & FOOTER */}
        <section className="p-4 sm:p-8 md:p-12">
          <div className="rounded-4xl sm:rounded-5xl bg-[var(--brand-deep)] text-white p-8 sm:p-16 text-center relative overflow-hidden wollo-grain">
            <AbstractShapesBackground />

            <div className="relative z-10 max-w-3xl mx-auto">
              <span className="text-xs font-black uppercase tracking-widest text-[var(--accent)] bg-white/10 px-4 py-1.5 rounded-full inline-block mb-4">Make your next step count</span>
              <h2 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight mb-6">
                Put your skills to work.
              </h2>
              <p className="text-base sm:text-lg text-white/80 max-w-xl mx-auto mb-8 font-medium">
                Build your Skill Passport, learn with peers, or discover students for your next early-career role.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/register"
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-[var(--accent)] text-black font-extrabold text-base hover:brightness-95 shadow-xl transition-all hover:scale-105 active:scale-95"
                >
                  Build your Skill Passport
                </Link>
                <button
                  onClick={() => navigate('/login')}
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/30 text-white font-extrabold text-base transition-all"
                >
                  Sign in
                </button>
              </div>
            </div>
          </div>

          {/* Simple Clean Footer */}
          <footer className="mt-12 pb-6 px-4 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 font-medium max-w-6xl mx-auto border-t border-gray-200 pt-6">
            <div className="flex items-center space-x-2 mb-4 sm:mb-0">
              <BrandLogo compact className="mr-1" />
              <span className="font-bold text-gray-900">© {new Date().getFullYear()}</span>
              <span>Show what you know. Grow with your peers.</span>
            </div>

            <div className="flex items-center space-x-6">
              <a href="#how-it-works" className="hover:text-[var(--brand-ink)]">How it works</a>
              <a href="#integrations" className="hover:text-[var(--brand-ink)]">Profile sources</a>
              <Link to="/login" className="hover:text-[var(--brand-ink)]">Sign in</Link>
              <Link to="/register?role=recruiter" className="hover:text-[var(--brand-ink)]">Recruiters</Link>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
