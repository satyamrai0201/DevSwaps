import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Bell, LogOut, Compass, Award, Calendar, Search, BookmarkCheck, Menu, X, Building2, Moon, Sun, FolderKanban } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import BrandLogo from './BrandLogo';

export default function Navbar({ isPurpleSection = false }) {
  const { user, logout, loading: authLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notifications, unreadCount, markNotificationsRead } = useSocket();
  const [showNotifications, setShowNotifications] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <>
      <header className="sticky top-4 z-50 px-4 sm:px-6 max-w-7xl mx-auto w-full transition-colors duration-300">
        <div className={`flex items-center justify-between px-5 py-3 rounded-full transition-all duration-300 shadow-sm border backdrop-blur-md ${
          isPurpleSection
            ? 'bg-white/10 border-white/20 text-white'
            : 'bg-white/80 border-[var(--surface-page)]/80 text-[var(--color-ink)]'
        }`}>
          <BrandLogo variant={isPurpleSection || theme === 'dark' ? 'light' : 'dark'} className="hidden transition-transform duration-200 hover:scale-[1.02] sm:inline-flex" />
          <BrandLogo compact variant={isPurpleSection || theme === 'dark' ? 'light' : 'dark'} className="sm:hidden" />

          {/* Center Pill Navigation (Desktop) */}
          <nav className="hidden md:flex items-center">
            <div className={`flex items-center space-x-1 px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${
              isPurpleSection ? 'bg-white text-[var(--color-ink)] shadow-md' : 'bg-[var(--surface-muted)] text-[var(--color-ink)]'
            }`}>
              {authLoading ? null : !user ? (
                <>
                  <a href="#integrations" className="px-3.5 py-1.5 rounded-full hover:bg-black/5 transition-colors">Profile sources</a>
                  <a href="#growth" className="px-3.5 py-1.5 rounded-full hover:bg-black/5 transition-colors">Growth insights</a>
                  <a href="#how-it-works" className="px-3.5 py-1.5 rounded-full hover:bg-black/5 transition-colors">How it works</a>
                </>
              ) : user.role === 'STUDENT' ? (
                <>
                  <Link
                    to="/passport"
                    className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${
                      location.pathname === '/passport' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span>Skill Passport</span>
                  </Link>
                  <Link
                    to="/matches"
                    className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${
                      location.pathname === '/matches' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'
                    }`}
                  >
                    <Compass className="w-4 h-4" />
                    <span>Find a Peer</span>
                  </Link>
                  <Link
                    to="/sessions"
                    className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${
                      location.pathname === '/sessions' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Sessions</span>
                  </Link>
                  <Link to="/projects" className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${location.pathname === '/projects' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'}`}><FolderKanban className="w-4 h-4"/><span>Projects</span></Link>
                  <Link to="/interviews" className={`px-3.5 py-1.5 rounded-full transition-colors ${location.pathname === '/interviews' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'}`}>Interviews</Link>
                </>
              ) : (
                <>
                  <Link
                    to="/recruiter"
                    className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${
                      location.pathname === '/recruiter' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                    <span>Find Talent</span>
                  </Link>
                  <Link
                    to="/recruiter/pipeline"
                    className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${
                      location.pathname === '/recruiter/pipeline' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'
                    }`}
                  >
                    <BookmarkCheck className="w-4 h-4" />
                    <span>Pipeline</span>
                  </Link>
                  <Link to="/recruiter/profile" className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${location.pathname === '/recruiter/profile' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'}`}>
                    <Building2 className="w-4 h-4" /><span>Company Profile</span>
                  </Link>
                  <Link to="/recruiter/projects" className={`px-3.5 py-1.5 rounded-full transition-colors flex items-center space-x-1.5 ${location.pathname === '/recruiter/projects' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'}`}><FolderKanban className="w-4 h-4"/><span>Projects</span></Link>
                  <Link to="/interviews" className={`px-3.5 py-1.5 rounded-full transition-colors ${location.pathname === '/interviews' ? 'bg-[var(--brand-primary)] text-white shadow-sm' : 'hover:bg-black/5'}`}>Interviews</Link>
                </>
              )}
            </div>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center space-x-3">
            {authLoading ? null : !user ? (
              <>
                <Link
                  to="/login"
                  className={`hidden text-sm font-semibold hover:opacity-80 transition-opacity px-2 sm:inline-flex ${
                    isPurpleSection ? 'text-white' : 'text-[var(--color-ink)]'
                  }`}
                >
                  Log in
                </Link>

                <Link
                  to="/register"
                  className="hidden px-5 py-2 rounded-xl text-sm font-semibold bg-[var(--surface-inverse)] text-white hover:bg-neutral-800 transition-transform active:scale-95 shadow-md sm:inline-flex"
                >
                  Get Started
                </Link>
              </>
            ) : (
              <div className="flex items-center space-x-3">
                {/* Notification Bell */}
                <div className="relative">
                  <button
                    onClick={() => {
                      const opening = !showNotifications;
                      setShowNotifications(opening);
                      if (opening) markNotificationsRead();
                    }}
                    className={`p-2 rounded-full relative transition-colors ${
                      isPurpleSection ? 'hover:bg-white/10 text-white' : 'hover:bg-gray-100 text-[var(--color-ink)]'
                    }`}
                    title="Notifications"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-[var(--brand-strong)] rounded-full ring-2 ring-white animate-pulse" />
                    )}
                  </button>

                  {/* Notification Dropdown */}
                  {showNotifications && (
                    <div className="absolute right-0 mt-3 w-80 bg-white rounded-3xl shadow-2xl border border-gray-100 py-3 px-2 z-50 text-[var(--color-ink)]">
                      <div className="px-4 py-2 border-b border-gray-100 flex items-center justify-between">
                        <span className="font-bold text-sm">Notifications</span>
                        <span className="text-xs text-gray-500 font-medium">Real-time alerts</span>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-gray-50 py-1">
                        {notifications.length === 0 ? (
                          <div className="py-6 text-center text-xs text-gray-400">
                            No notifications yet
                          </div>
                        ) : (
                          notifications.map((notif, idx) => (
                            <div key={notif.id || idx} className="px-4 py-2.5 hover:bg-gray-50 transition-colors rounded-xl text-xs">
                              <p className="font-bold text-gray-900">{notif.title}</p>
                              <p className="text-gray-600 mt-0.5">{notif.message}</p>
                              <span className="text-[10px] text-gray-400 mt-1 block">{notif.created_at ? new Date(notif.created_at).toLocaleString() : 'Just now'}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* User Avatar & Logout */}
                <div className="flex items-center space-x-2 pl-2">
                  <button onClick={() => navigate('/settings')} title="Profile and settings" className="rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]">
                    <img src={user.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name}`} alt={user.name} className="w-8 h-8 rounded-full border border-gray-200 bg-white shadow-sm" />
                  </button>
                  <button onClick={() => navigate('/settings')} className={`text-sm font-bold hidden sm:inline hover:underline ${
                    isPurpleSection ? 'text-white' : 'text-[var(--color-ink)]'
                  }`}>
                    {user.name.split(' ')[0]}
                  </button>
                  <button onClick={toggleTheme} className={`p-1.5 rounded-full hover:bg-black/10 ${isPurpleSection ? 'text-white' : 'text-gray-500'}`} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>{theme === 'dark' ? <Sun className="w-4 h-4"/> : <Moon className="w-4 h-4"/>}</button>
                  <button
                    onClick={() => {
                      logout();
                      navigate('/');
                    }}
                    className={`p-1.5 rounded-full hover:bg-black/10 transition-colors ${
                      isPurpleSection ? 'text-white' : 'text-gray-500'
                    }`}
                    title="Log Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-1.5 rounded-lg hover:bg-black/5"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-2 p-4 bg-white rounded-3xl shadow-xl border border-gray-100 flex flex-col space-y-2 text-[var(--color-ink)] font-semibold text-sm">
            {authLoading ? null : !user ? (
              <>
                <a href="#integrations" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Profile sources</a>
                <a href="#growth" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Growth insights</a>
                <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">How it works</a>
                <div className="pt-2 border-t flex flex-col space-y-2">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="text-center py-2">Log in</Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="text-center py-2 bg-[var(--brand-primary)] text-white rounded-xl">Get Started</Link>
                </div>
              </>
            ) : user.role === 'STUDENT' ? (
              <>
                <Link to="/passport" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Skill Passport</Link>
                <Link to="/matches" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Find a Peer</Link>
                <Link to="/sessions" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Sessions</Link>
                <Link to="/projects" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Projects</Link>
                <Link to="/opportunities" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Opportunities</Link>
                <Link to="/interviews" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Interviews</Link>
                <Link to="/settings" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Profile & settings</Link>
                <button onClick={toggleTheme} className="text-left px-3 py-2 rounded-xl hover:bg-gray-50">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
                <button
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="text-left px-3 py-2 text-red-600 rounded-xl hover:bg-red-50"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link to="/recruiter" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Find Talent</Link>
                <Link to="/recruiter/pipeline" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Hiring pipeline</Link>
                <Link to="/interviews" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Interviews</Link>
                <Link to="/recruiter/profile" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Company Profile</Link>
                <Link to="/recruiter/projects" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Projects</Link>
                <Link to="/settings" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 rounded-xl hover:bg-gray-50">Profile & settings</Link>
                <button onClick={toggleTheme} className="text-left px-3 py-2 rounded-xl hover:bg-gray-50">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
                <button
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="text-left px-3 py-2 text-red-600 rounded-xl hover:bg-red-50"
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        )}
      </header>

    </>
  );
}
