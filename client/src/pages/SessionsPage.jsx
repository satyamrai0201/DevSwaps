import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../services/api';
import { getCalendarUrl, isMeetJoinOpen } from '../services/sessionLinks';
import { createGoogleMeetEvent } from '../services/googleMeet';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import {
  Calendar,
  CalendarDays,
  Clock,
  Video,
  CheckCircle2,
  XCircle,
  Clock3,
  Star,
  ArrowRight,
  ShieldCheck,
  ChevronRight,
  MessageSquare
} from 'lucide-react';

export default function SessionsPage() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState({ incoming: [], outgoing: [], upcoming: [], past: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('upcoming');
  const [actionLoading, setActionLoading] = useState(null);
  const [actionMessage, setActionMessage] = useState('');

  const fetchSessions = useCallback(async () => {
    try {
      const res = await api.get('/sessions/mine');
      setSessions(res.data);
      // Auto pick first non-empty tab if upcoming is empty
      if (res.data.upcoming?.length === 0 && res.data.incoming?.length > 0) {
        setActiveTab('incoming');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
    const timer = setInterval(fetchSessions, 30000);
    return () => clearInterval(timer);
  }, [fetchSessions]);

  useEffect(() => {
    if (!socket) return undefined;
    const refreshForSessionUpdate = notification => {
      if (['SESSION_REQUEST', 'SESSION_ACCEPTED', 'SESSION_DECLINED'].includes(notification?.type)) fetchSessions();
    };
    socket.on('notification:new', refreshForSessionUpdate);
    return () => socket.off('notification:new', refreshForSessionUpdate);
  }, [socket, fetchSessions]);

  const handleRespond = async (sessionId, action) => {
    setActionLoading(sessionId);
    try {
      const pending = sessions.incoming.find(item => item._id === sessionId);
      await api.put(`/sessions/${sessionId}/respond`, { action });
      if (action === 'accept' && pending?.proposedTime) {
        try {
          const event = await createGoogleMeetEvent({
            title: `DevSwap study session with ${pending.fromUser.name}`,
            description: `Peer learning session on ${(pending.topicsRequested || []).join(', ')}`,
            proposedTime: pending.proposedTime,
            attendeeEmail: pending.fromUser.email
          });
          await api.put(`/sessions/${sessionId}/meeting`, event);
          setActionMessage('Session accepted and Google Meet link added to both accounts.');
        } catch (meetError) {
          setActionMessage(`Session accepted. Google Meet could not be created: ${meetError.message} You can retry from the session room.`);
        }
      }
      await fetchSessions();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update session');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      <main className="w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo overflow-hidden pb-16">
        <Navbar isPurpleSection={false} />

        <div className="px-4 sm:px-8 md:px-12 pt-8">
          {actionMessage && <div role="status" className="mb-5 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">{actionMessage}<button className="ml-3 font-bold underline" onClick={() => setActionMessage('')}>Dismiss</button></div>}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-primary)]/10 px-3.5 py-1.5 rounded-full inline-block mb-2">
                Peer learning
              </span>
              <h1 className="text-3xl font-black text-[var(--color-ink)] tracking-tight">Your Sessions</h1>
              <p className="text-xs text-gray-500 mt-1">Review requests, prepare for upcoming sessions, and reflect on completed ones.</p>
            </div>

            <Link
              to="/matches"
              className="self-start sm:self-auto px-5 py-2.5 rounded-2xl bg-[var(--brand-primary)] text-white text-xs font-bold hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all flex items-center space-x-1.5"
            >
              <span>Find a Peer</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Tab Selector */}
          <div className="flex bg-[var(--surface-muted)] p-1 rounded-2xl max-w-xl mb-8 overflow-x-auto text-xs font-extrabold">
            {[
              { id: 'upcoming', label: 'Upcoming', count: sessions.upcoming?.length },
              { id: 'incoming', label: 'Incoming Requests', count: sessions.incoming?.length },
              { id: 'outgoing', label: 'Sent', count: sessions.outgoing?.length },
              { id: 'past', label: 'Past & Ratings', count: sessions.past?.length }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 py-2.5 px-3 rounded-xl transition-all whitespace-nowrap flex items-center justify-center space-x-1.5 ${
                  activeTab === tab.id
                    ? 'bg-white text-[var(--color-ink)] shadow-sm'
                    : 'text-gray-500 hover:text-black'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                    activeTab === tab.id ? 'bg-[var(--brand-primary)] text-white' : 'bg-gray-200 text-gray-700'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-20 flex justify-center">
              <div className="w-8 h-8 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div>
              {/* TAB 1: UPCOMING SESSIONS */}
              {activeTab === 'upcoming' && (
                <div className="space-y-4 max-w-4xl">
                  {sessions.upcoming.length === 0 ? (
                    <div className="p-12 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100">
                      <Calendar className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                      <p className="text-sm font-bold text-gray-700">No upcoming sessions scheduled</p>
                      <p className="text-xs text-gray-400 mt-1">Accept an incoming request or invite a matched peer.</p>
                    </div>
                  ) : (
                    sessions.upcoming.map(session => {
                      const peer = session.fromUser._id === user._id ? session.toUser : session.fromUser;
                      return (
                        <div
                          key={session._id}
                          className="p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm"
                        >
                          <div className="flex items-center space-x-4">
                            <img
                              src={peer.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${peer.name}`}
                              alt={peer.name}
                              className="w-14 h-14 rounded-2xl bg-white border border-gray-200 p-1 shadow-sm"
                            />
                            <div>
                              <div className="flex items-center space-x-2">
                                <h3 className="text-base font-black text-[var(--color-ink)]">{peer.name}</h3>
                                {peer.badges?.some(b => b.id === 'verified_mentor') && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--brand-deep)] text-white">
                                    Mentor
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-500 font-semibold">{peer.college}</p>
                              <div className="flex items-center space-x-3 text-xs text-gray-600 mt-2 font-medium">
                                <span className="flex items-center space-x-1">
                                  <Calendar className="w-3.5 h-3.5 text-[var(--brand-ink)]" />
                                  <span>{session.proposedTime?.date || session.proposedTime?.day}</span>
                                </span>
                                <span>•</span>
                                <span className="flex items-center space-x-1">
                                  <Clock className="w-3.5 h-3.5 text-[var(--brand-ink)]" />
                                  <span>{session.proposedTime?.time}{session.proposedTime?.timezone ? ` · ${session.proposedTime.timezone}` : ''}</span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center space-x-3">
                            {getCalendarUrl(session, peer.name) && <a
                              href={getCalendarUrl(session, peer.name)}
                              target="_blank"
                              rel="noreferrer"
                              className="px-4 py-3 rounded-2xl bg-white border border-gray-200 text-gray-800 text-xs font-bold hover:border-gray-400 flex items-center space-x-2"
                            >
                              <CalendarDays className="w-4 h-4" />
                              <span>Add to Calendar</span>
                            </a>}
                            {session.meetUrl && isMeetJoinOpen(session.proposedTime) && <a href={session.meetUrl} target="_blank" rel="noreferrer" className="px-4 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2"><Video className="w-4 h-4"/><span>Join Google Meet</span></a>}
                            {session.meetUrl && !isMeetJoinOpen(session.proposedTime) && <span className="px-4 py-3 rounded-2xl bg-emerald-50 text-emerald-800 text-xs font-bold">Meet opens 10 min before</span>}
                            <Link
                              to={`/session/${session._id}`}
                              className="px-6 py-3 rounded-2xl bg-[var(--brand-primary)] text-white text-xs font-black hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all flex items-center space-x-2 hover:scale-105 active:scale-95"
                            >
                              <Video className="w-4 h-4" />
                              <span>Join Session Room</span>
                            </Link>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 2: INCOMING REQUESTS */}
              {activeTab === 'incoming' && (
                <div className="space-y-4 max-w-4xl">
                  {sessions.incoming.length === 0 ? (
                    <div className="p-12 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100">
                      <Clock3 className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                      <p className="text-sm font-bold text-gray-700">No pending incoming requests</p>
                    </div>
                  ) : (
                    sessions.incoming.map(session => (
                      <div
                        key={session._id}
                        className="p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-sm"
                      >
                        <div className="flex items-start space-x-4">
                          <img
                            src={session.fromUser.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${session.fromUser.name}`}
                            alt={session.fromUser.name}
                            className="w-14 h-14 rounded-2xl bg-white border border-gray-200 p-1 shadow-sm"
                          />
                          <div>
                            <h3 className="text-base font-black text-[var(--color-ink)]">{session.fromUser.name}</h3>
                            <p className="text-xs text-gray-500 font-semibold">{session.fromUser.college}</p>
                            <p className="text-xs text-gray-600 bg-white p-2.5 rounded-xl border border-gray-100 mt-2 max-w-md font-medium">
                              "{session.message}"
                            </p>
                            <div className="text-[11px] text-gray-500 mt-2 font-semibold">
                              Wants to learn: <span className="text-[var(--brand-ink)]">#{session.topicsRequested?.join(', ')}</span> |
                              Will teach: <span className="text-emerald-700">#{session.topicsOffered?.join(', ')}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handleRespond(session._id, 'decline')}
                            disabled={actionLoading === session._id}
                            className="px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100"
                          >
                            Decline
                          </button>
                          <button
                            onClick={() => handleRespond(session._id, 'accept')}
                            disabled={actionLoading === session._id}
                            className="px-5 py-2.5 rounded-xl bg-[var(--surface-inverse)] text-white text-xs font-black hover:bg-neutral-800"
                          >
                            Accept Session
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: OUTGOING REQUESTS */}
              {activeTab === 'outgoing' && (
                <div className="space-y-4 max-w-4xl">
                  {sessions.outgoing.length === 0 ? (
                    <div className="p-12 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100">
                      <p className="text-sm font-bold text-gray-700">No outgoing requests waiting</p>
                    </div>
                  ) : (
                    sessions.outgoing.map(session => (
                      <div
                        key={session._id}
                        className="p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 flex items-center justify-between shadow-sm"
                      >
                        <div className="flex items-center space-x-4">
                          <img
                            src={session.toUser.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${session.toUser.name}`}
                            alt={session.toUser.name}
                            className="w-12 h-12 rounded-2xl bg-white border border-gray-200 p-1"
                          />
                          <div>
                            <h4 className="text-sm font-black text-[var(--color-ink)]">Request to {session.toUser.name}</h4>
                            <p className="text-xs text-gray-500 font-semibold">{session.toUser.college}</p>
                            <span className="text-[11px] text-amber-600 font-bold mt-1 inline-block">
                              Status: Awaiting confirmation
                            </span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 4: PAST & RATINGS */}
              {activeTab === 'past' && (
                <div className="space-y-4 max-w-4xl">
                  {sessions.past.length === 0 ? (
                    <div className="p-12 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100">
                      <p className="text-sm font-bold text-gray-700">No completed sessions yet</p>
                    </div>
                  ) : (
                    sessions.past.map(session => {
                      const peer = session.fromUser._id === user._id ? session.toUser : session.fromUser;
                      return (
                        <div
                          key={session._id}
                          className="p-6 rounded-4xl bg-[var(--surface-muted)] border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                        >
                          <div className="flex items-center space-x-4">
                            <img
                              src={peer.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${peer.name}`}
                              alt={peer.name}
                              className="w-12 h-12 rounded-2xl bg-white border border-gray-200 p-1"
                            />
                            <div>
                              <h4 className="text-sm font-black text-[var(--color-ink)]">{peer.name}</h4>
                              <p className="text-xs text-gray-500">Completed on {new Date(session.completedAt || session.createdAt).toLocaleDateString()}</p>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2">
                            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800">
                              Completed Session
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
