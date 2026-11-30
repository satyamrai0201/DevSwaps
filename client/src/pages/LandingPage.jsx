import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'framer-motion';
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
import { PlanetIllustration, CodeBracketCard, AbstractShapesBackground } from '../components/DecorativeShapes';
import api from '../services/api';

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
  const containerRef = useRef(null);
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
    <div className="min-h-screen bg-[#E5E7EB] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      {/* Outer Wollo Container (Large White Rounded Card) */}
      <main
        ref={containerRef}
        className={`w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo transition-colors duration-700 overflow-hidden relative ${
          isPurpleSection ? 'bg-[#4B22BE]' : 'bg-white'
        }`}
      >
        {/* Floating Pill Navbar on top */}
        <Navbar isPurpleSection={isPurpleSection} />

        {/* SECTION A: HERO */}
        <section className="pt-12 sm:pt-20 pb-16 px-4 sm:px-8 md:px-12 text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-4xl mx-auto"
          >
            {/* Pill Announcement Tag */}
            <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-[#F3F4F6] text-[#0A0A0A] text-xs font-bold mb-6 border border-black/5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#6C3BFF] animate-ping" />
              <span>Peer-to-Peer Skill Exchange</span>
            </div>

            {/* Giant Centered Headline */}
            <h1 className="text-5xl sm:text-7xl lg:text-[80px] font-black tracking-tight text-[#0A0A0A] leading-[1.05] sm:leading-[1.02] mb-6">
              Prove Your Skills.<br />
              <span className="text-[#6C3BFF]">Teach Your Peers.</span>
            </h1>

            {/* Subheading */}
            <p className="text-base sm:text-xl text-gray-600 max-w-2xl mx-auto mb-10 leading-relaxed font-medium">
              DevSwap brings public GitHub, LeetCode, and Codeforces stats into your Skill Passport,
              then pairs you with peers who are strong exactly where you need to grow.
            </p>

            {/* Hero CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
              {!authLoading && !user ? <><Link
                to="/register"
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-[#6C3BFF] text-white font-extrabold text-base hover:bg-[#5826ee] shadow-wollo-pop transition-all hover:scale-105 active:scale-95 flex items-center justify-center space-x-2"
              >
                <span>Create Free Account</span>
                <ArrowUpRight className="w-5 h-5" />
              </Link>

              <Link
                to="/register?role=recruiter"
                className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white text-[#0A0A0A] border-2 border-gray-200 font-extrabold text-base hover:border-black hover:bg-gray-50 transition-all flex items-center justify-center space-x-2"
              >
                <span>Hiring? Build a shortlist</span>
              </Link></> : user ? <Link to={user.role === 'RECRUITER' ? '/recruiter' : '/matches'} className="px-8 py-4 rounded-2xl bg-[#6C3BFF] text-white font-extrabold text-base hover:bg-[#5826ee] shadow-wollo-pop transition-all">{user.role === 'RECRUITER' ? 'Open talent search' : 'Find a study partner'}</Link> : null}
            </div>
          </motion.div>

          {/* Three Overlapping Stacked Wollo Cards (Yellow, Pink, Deep Purple) */}
          <div className="relative max-w-lg mx-auto h-[340px] sm:h-[400px] flex items-center justify-center mt-4">
            {/* 1. Yellow Back Card */}
            <motion.div
              initial={{ rotate: -15, scale: 0.9 }}
              animate={{ rotate: -12, scale: 1 }}
              transition={{ duration: 0.8 }}
              className="absolute w-72 sm:w-80 h-72 sm:h-80 rounded-4xl bg-[#F8D448] shadow-lg transform -translate-x-8 -translate-y-4 border border-black/5"
            />

            {/* 2. Pink Middle Card */}
            <motion.div
              initial={{ rotate: 12, scale: 0.92 }}
              animate={{ rotate: 10, scale: 1 }}
              transition={{ duration: 0.8 }}
              className="absolute w-72 sm:w-80 h-72 sm:h-80 rounded-4xl bg-[#EE7EB0] shadow-xl transform translate-x-10 translate-y-3 border border-white/20"
            />

            {/* 3. Deep Purple Front Card with Planet & Code Bracket */}
            <motion.div
              initial={{ y: 20, scale: 0.95 }}
              animate={{ y: 0, scale: 1 }}
              transition={{ duration: 0.8 }}
              className="absolute w-80 sm:w-96 h-80 sm:h-96 rounded-4xl bg-[#4B22BE] shadow-2xl p-6 flex flex-col justify-between wollo-grain border border-white/20 text-white z-10"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#EE7EB0]">Skill Passport</span>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#F8D448] text-black">Skill score · 0–100</span>
              </div>

              {/* Decorative Planet & Rings in the center */}
              <div className="my-auto flex items-center justify-center relative">
                <PlanetIllustration className="w-44 h-44" />
                {/* 3D Code Bracket Floating on the card */}
                <CodeBracketCard className="absolute -bottom-4 -right-4 px-4 py-2" />
              </div>

              <div className="flex items-center justify-between text-xs font-semibold text-white/80">
                <span>Your profile</span>
                <span className="text-[#F8D448]">Skill Passport</span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION B: PURPLE HERO TRANSITION SECTION */}
        <section className={`py-20 px-6 sm:px-12 md:px-16 transition-colors duration-700 relative overflow-hidden ${
          isPurpleSection ? 'bg-[#4B22BE] text-white' : 'bg-transparent text-[#0A0A0A]'
        }`}>
          <AbstractShapesBackground />

          <div className="max-w-5xl mx-auto relative z-10 text-center">
            <span className="text-xs sm:text-sm font-extrabold uppercase tracking-widest px-4 py-1.5 rounded-full bg-white/20 backdrop-blur-md inline-block mb-4 text-[#F8D448]">
              The Problem With Traditional Prep
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight mb-6">
              Grinding LeetCode alone is slow.<br />
              <span className="text-[#EE7EB0]">Learn together through skill exchange.</span>
            </h2>
            <p className="text-base sm:text-lg max-w-2xl mx-auto opacity-90 font-medium mb-12">
              Share what you know, learn from peers, and build a clearer picture of your skills.
              DevSwap helps you find people with complementary strengths.
            </p>

            {/* 3 Quick Value Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[#F8D448] text-black flex items-center justify-center font-bold mb-3">
                  01
                </div>
                <h4 className="font-bold text-base mb-1">Skill Passport</h4>
                <p className="text-xs opacity-80">Connect public coding profiles or report your stats clearly.</p>
              </div>

              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[#EE7EB0] text-black flex items-center justify-center font-bold mb-3">
                  02
                </div>
                <h4 className="font-bold text-base mb-1">Mutual Value Pairing</h4>
                <p className="text-xs opacity-80">You teach your top topic; your peer teaches theirs. Synchronized and balanced.</p>
              </div>

              <div className="p-5 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[#6C3BFF] text-white flex items-center justify-center font-bold mb-3">
                  03
                </div>
                <h4 className="font-bold text-base mb-1">Peer Reputation</h4>
                <p className="text-xs opacity-80">Build reputation through completed sessions and peer ratings.</p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION C: ADVANCED ANALYTICS ("Your Growth, Measured") */}
        <section id="growth" className="py-20 px-4 sm:px-8 md:px-12 bg-white">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#6C3BFF] bg-[#6C3BFF]/10 px-3.5 py-1.5 rounded-full inline-block mb-3">
              Deep Analytics
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[#0A0A0A] tracking-tight">
              Your Growth, Measured
            </h2>
            <p className="text-gray-600 mt-3 text-base">
              Continuous snapshots track problem velocity, contest ratings, and mastery across 12 canonical CS topics.
            </p>
          </div>

          {/* Two rounded light-gray cards side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-6xl mx-auto">
            {/* Left Card: Topic Strength Floating Chips */}
            <div className="lg:col-span-5 bg-[#F9F9FA] rounded-4xl p-8 border border-gray-100 flex flex-col justify-between relative overflow-hidden min-h-[380px]">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">Mastery Heatmap</span>
                <h3 className="text-2xl font-black text-[#0A0A0A] mt-1">Topic Strength</h3>
                <p className="text-xs text-gray-500 mt-1">Calculated from LeetCode tag frequency & Codeforces problem status.</p>
              </div>

              {/* Floating Rotated Pill Chips with gentle animations */}
              <div className="relative h-64 w-full flex items-center justify-center">
                <div className="absolute top-4 left-6 px-4 py-2 rounded-full bg-[#6C3BFF] text-white font-extrabold text-sm shadow-md transform -rotate-12 animate-float">
                  #Graphs
                </div>
                <div className="absolute top-8 right-6 px-5 py-2 rounded-full bg-[#F8D448] text-black font-extrabold text-sm shadow-md transform rotate-12 animate-float" style={{ animationDelay: '1s' }}>
                  #DP
                </div>
                <div className="absolute top-28 left-12 px-4 py-2 rounded-full bg-[#EE7EB0] text-black font-extrabold text-sm shadow-md transform rotate-6 animate-float" style={{ animationDelay: '2s' }}>
                  #Trees
                </div>
                <div className="absolute bottom-16 right-10 px-5 py-2.5 rounded-full bg-[#0A0A0A] text-white font-extrabold text-sm shadow-lg transform -rotate-6 animate-float" style={{ animationDelay: '1.5s' }}>
                  #Greedy
                </div>
                <div className="absolute bottom-4 left-8 px-4 py-2 rounded-full bg-white text-gray-800 font-extrabold text-xs shadow-md border border-gray-200 transform rotate-4 animate-float" style={{ animationDelay: '0.8s' }}>
                  #SQL
                </div>
                <div className="absolute bottom-6 right-28 px-4 py-2 rounded-full bg-[#F0924D] text-white font-extrabold text-xs shadow-md transform -rotate-12 animate-float" style={{ animationDelay: '2.5s' }}>
                  #React
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-gray-500 pt-4 border-t border-gray-200/60 font-semibold">
                <span>Strong: Top 3 Solved</span>
                <span className="text-[#6C3BFF]">Auto-categorized</span>
              </div>
            </div>

            {/* Right Card: Skill Growth with Stat Tiles & Recharts */}
            <div className="lg:col-span-7 bg-[#F9F9FA] rounded-4xl p-8 border border-gray-100 flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">Historical Momentum</span>
                    <h3 className="text-2xl font-black text-[#0A0A0A] mt-1">Skill Growth</h3>
                  </div>

                  {/* Segmented Time Range Selector (Selected is Black Pill) */}
                  <div className="flex items-center bg-[#E5E7EB]/70 p-1 rounded-full overflow-x-auto text-xs font-bold">
                    {['3 days', '1 week', '1 month', '3 months', '6 months', '1 year'].map(range => (
                      <button
                        key={range}
                        onClick={() => setSelectedTimeRange(range)}
                        className={`px-3 py-1.5 rounded-full transition-all whitespace-nowrap ${
                          selectedTimeRange === range
                            ? 'bg-[#0A0A0A] text-white shadow-sm'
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
                  <div className="bg-[#F8D448] p-4 rounded-3xl text-[#0A0A0A] shadow-sm">
                    <span className="text-xs font-bold opacity-80 uppercase">Average skill score</span>
                    <p className="text-2xl sm:text-3xl font-black mt-1">{platformStats.averageScore ?? '—'} / 100</p>
                  </div>
                  <div className="bg-[#EE7EB0] p-4 rounded-3xl text-[#0A0A0A] shadow-sm">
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
                        <stop offset="5%" stopColor="#EE7EB0" stopOpacity={0.6}/>
                        <stop offset="95%" stopColor="#EE7EB0" stopOpacity={0.0}/>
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
                            <div className="bg-[#0A0A0A] text-white px-3 py-1.5 rounded-full text-xs font-bold shadow-lg">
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
                      stroke="#EE7EB0"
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
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#EE7EB0] bg-[#EE7EB0]/20 px-3.5 py-1.5 rounded-full inline-block mb-3">
              Profile Integrations
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[#0A0A0A] tracking-tight">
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
                <h4 className="text-lg font-black text-[#0A0A0A]">Show your real code</h4>
              </div>
              <div className="h-72 rounded-4xl bg-[#F0924D] p-6 text-white flex flex-col justify-between shadow-lg relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2">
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
                  <div className="w-9 h-9 rounded-full bg-white text-[#F0924D] flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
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
                <h4 className="text-lg font-black text-[#0A0A0A]">Prove your problem solving</h4>
              </div>
              <div className="h-80 rounded-4xl bg-[#EE7EB0] p-6 text-black flex flex-col justify-between shadow-xl relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2 border border-black/5">
                <div className="flex justify-between items-start">
                  <span className="text-5xl font-black tracking-tighter font-mono">02</span>
                  <div className="w-10 h-10 rounded-2xl bg-black/10 backdrop-blur-md flex items-center justify-center">
                    <Code2 className="w-5 h-5 text-black" />
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-black mb-1">LeetCode</h3>
                  <p className="text-xs text-black/85 font-medium">GraphQL verification: Easy, Medium, Hard breakdown + Contest Rating percentile.</p>
                </div>

                <div className="flex justify-end">
                  <div className="w-9 h-9 rounded-full bg-[#0A0A0A] text-white flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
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
                <h4 className="text-lg font-black text-[#0A0A0A]">Show your contest rating</h4>
              </div>
              <div className="h-72 rounded-4xl bg-[#6C3BFF] p-6 text-white flex flex-col justify-between shadow-lg relative overflow-hidden transition-transform duration-300 group-hover:-translate-y-2">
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
                  <div className="w-9 h-9 rounded-full bg-white text-[#6C3BFF] flex items-center justify-center shadow-md group-hover:rotate-45 transition-transform">
                    <ArrowUpRight className="w-5 h-5 font-bold" />
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION E: BIG STATS ROWS (With Live DB Count-Up) */}
        <section className="py-20 px-4 sm:px-8 md:px-12 bg-[#F9F9FA] border-y border-gray-200">
          <div className="max-w-5xl mx-auto space-y-12">
            {/* Public LeetCode total */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-8 pb-12 border-b border-gray-200">
              <div className="w-20 h-20 rounded-3xl bg-[#F8D448] flex items-center justify-center shadow-md flex-shrink-0">
                <Code2 className="w-10 h-10 text-black" />
              </div>
              <div className="text-center md:text-left flex-1">
                <span className="block text-xs font-bold uppercase tracking-wide text-gray-500 mb-1">Public LeetCode problems solved</span>
                <span className="text-6xl sm:text-8xl font-black tracking-tighter text-[#0A0A0A] font-mono">
                  {statsAvailable ? (platformStats.problemsSolvedFormatted ?? '0') : '—'}
                </span>
              </div>
              <div className="max-w-xs text-center md:text-left text-sm text-gray-600 font-semibold leading-relaxed">
                Connected public profiles and clearly labeled self-reported stats help build your Skill Passport.
              </div>
            </div>

            {/* Completed peer sessions */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="w-20 h-20 rounded-3xl bg-[#EE7EB0] flex items-center justify-center shadow-md flex-shrink-0">
                <Users className="w-10 h-10 text-black" />
              </div>
              <div className="text-center md:text-left flex-1 relative">
                <span className="inline-block px-3 py-1 rounded-full bg-[#EE7EB0] text-black text-xs font-black tracking-wider uppercase transform -rotate-6 shadow-sm mb-1">
                  Completed Sessions
                </span>
                <div className="text-6xl sm:text-8xl font-black tracking-tighter text-[#0A0A0A] font-mono">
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
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#6C3BFF] bg-[#6C3BFF]/10 px-3.5 py-1.5 rounded-full inline-block mb-3">
              5 Simple Steps
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-[#0A0A0A] tracking-tight">
              How DevSwap Works
            </h2>
            <p className="text-gray-600 mt-2 text-base">
              Connect your profiles, find a peer, and build reputation through completed sessions.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 max-w-6xl mx-auto">
            {[
              { num: '01', title: 'Connect', desc: 'Link GitHub, LeetCode & Codeforces without passwords.', color: 'bg-[#F9F9FA]' },
              { num: '02', title: 'Get Passport', desc: 'See your score and topic profile from connected or self-reported stats.', color: 'bg-[#F8D448]' },
              { num: '03', title: 'Match', desc: 'Our algorithm finds peers with complementary skills.', color: 'bg-[#EE7EB0]' },
              { num: '04', title: 'Learn Live', desc: 'Embedded Jitsi video & shared live collaborative code editor.', color: 'bg-[#6C3BFF] text-white' },
              { num: '05', title: 'Get Rated', desc: 'Earn reputation & unlock your Verified Mentor badge.', color: 'bg-[#0A0A0A] text-white' }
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
          <div className="rounded-4xl sm:rounded-5xl bg-[#4B22BE] text-white p-8 sm:p-16 text-center relative overflow-hidden wollo-grain">
            <AbstractShapesBackground />

            <div className="relative z-10 max-w-3xl mx-auto">
              <span className="text-xs font-black uppercase tracking-widest text-[#F8D448] bg-white/10 px-4 py-1.5 rounded-full inline-block mb-4">
                Learn with DevSwap
              </span>
              <h2 className="text-4xl sm:text-6xl font-black tracking-tight leading-tight mb-6">
                Ready to swap skills and grow together?
              </h2>
              <p className="text-base sm:text-lg text-white/80 max-w-xl mx-auto mb-8 font-medium">
                Create a profile, find a learning partner, and grow through practical peer sessions.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/register"
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-[#F8D448] text-black font-extrabold text-base hover:bg-yellow-400 shadow-xl transition-all hover:scale-105 active:scale-95"
                >
                  Get Started For Free
                </Link>
                <button
                  onClick={() => navigate('/login')}
                  className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/30 text-white font-extrabold text-base transition-all"
                >
                  Log into Account
                </button>
              </div>
            </div>
          </div>

          {/* Simple Clean Footer */}
          <footer className="mt-12 pb-6 px-4 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 font-medium max-w-6xl mx-auto border-t border-gray-200 pt-6">
            <div className="flex items-center space-x-2 mb-4 sm:mb-0">
              <span className="w-6 h-6 rounded-lg bg-[#6C3BFF] text-white flex items-center justify-center font-bold text-[10px]">DS</span>
              <span className="font-bold text-gray-900">DevSwap</span>
              <span>© {new Date().getFullYear()} • Peer Learning</span>
            </div>

            <div className="flex items-center space-x-6">
              <a href="#features" className="hover:text-black">Features</a>
              <a href="#integrations" className="hover:text-black">Integrations</a>
              <Link to="/login" className="hover:text-black">Sign In</Link>
              <Link to="/register?role=recruiter" className="hover:text-black">For Recruiters</Link>
            </div>
          </footer>
        </section>
      </main>
    </div>
  );
}
