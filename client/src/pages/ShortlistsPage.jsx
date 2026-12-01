import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  BookmarkCheck,
  Download,
  Trash2,
  UserMinus,
  Plus,
  ShieldCheck,
  Search,
  ExternalLink,
  Users
} from 'lucide-react';

export default function ShortlistsPage() {
  const { user } = useAuth();
  const [shortlists, setShortlists] = useState([]);
  const [selectedShortlist, setSelectedShortlist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [newListName, setNewListName] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const fetchShortlists = async () => {
    try {
      const res = await api.get('/recruiter/shortlists');
      setShortlists(res.data || []);
      if (res.data?.length > 0 && !selectedShortlist) {
        setSelectedShortlist(res.data[0]);
      } else if (selectedShortlist) {
        const found = res.data.find(s => s._id === selectedShortlist._id);
        if (found) setSelectedShortlist(found);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShortlists();
  }, []);

  const handleCreateShortlist = async (e) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    try {
      const res = await api.post('/recruiter/shortlists', { name: newListName.trim() });
      setNewListName('');
      setShowCreateModal(false);
      await fetchShortlists();
      setSelectedShortlist(res.data);
    } catch (err) {
      alert('Failed to create shortlist');
    }
  };

  const handleRemoveStudent = async (studentId) => {
    if (!selectedShortlist) return;
    try {
      const res = await api.put(`/recruiter/shortlists/${selectedShortlist._id}`, {
        action: 'remove',
        studentId
      });
      setSelectedShortlist(res.data);
      await fetchShortlists();
    } catch (err) {
      alert('Failed to remove student');
    }
  };

  const handleDeleteShortlist = async (id) => {
    if (!window.confirm('Are you sure you want to delete this entire shortlist?')) return;
    try {
      await api.delete(`/recruiter/shortlists/${id}`);
      setSelectedShortlist(null);
      await fetchShortlists();
    } catch (err) {
      alert('Failed to delete shortlist');
    }
  };

  const handleExportCsv = async (shortlistId, shortlistName) => {
    try {
      const response = await api.get(`/recruiter/shortlists/${shortlistId}/export`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${shortlistName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_export.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert('Failed to export CSV');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--surface-page)] p-2 sm:p-4 md:p-6 lg:p-8 flex flex-col justify-between">
      <main className="w-full max-w-[1440px] mx-auto bg-white rounded-4xl sm:rounded-5xl shadow-wollo overflow-hidden pb-16">
        <Navbar isPurpleSection={false} />

        <div className="px-4 sm:px-8 md:px-12 pt-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-ink)] bg-[var(--brand-primary)]/10 px-3.5 py-1.5 rounded-full inline-block mb-2">
                Hiring Pipelines
              </span>
              <h1 className="text-3xl font-black text-[var(--color-ink)] tracking-tight">Saved Candidate Shortlists</h1>
              <p className="text-xs text-gray-500 mt-1">
                Organize student candidates into cohorts and export shortlist data as CSV.
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2.5 rounded-2xl bg-[var(--brand-primary)] text-white text-xs font-bold hover:bg-[var(--brand-strong)] shadow-wollo-pop transition-all flex items-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>New Shortlist</span>
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-20 flex justify-center">
              <div className="w-8 h-8 border-4 border-[var(--brand-primary)] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : shortlists.length === 0 ? (
            <div className="p-16 text-center bg-[var(--surface-muted)] rounded-4xl border border-gray-100 max-w-lg mx-auto">
              <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <h3 className="text-base font-black text-gray-800">No Shortlists Created Yet</h3>
              <p className="text-xs text-gray-400 mt-1 mb-6">Search candidates and save them into custom lists.</p>
              <Link
                to="/recruiter"
                className="px-5 py-2.5 rounded-xl bg-[var(--surface-inverse)] text-white text-xs font-bold"
              >
                Browse Candidates
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Column: Shortlists sidebar (4 cols) */}
              <div className="lg:col-span-4 space-y-3">
                <span className="text-[10px] font-black uppercase text-gray-400 block mb-1">
                  Your Pipeline Lists
                </span>

                {shortlists.map(s => {
                  const active = selectedShortlist?._id === s._id;
                  return (
                    <div
                      key={s._id}
                      onClick={() => setSelectedShortlist(s)}
                      className={`p-4 rounded-3xl border cursor-pointer transition-all flex items-center justify-between ${
                        active
                          ? 'bg-[var(--surface-inverse)] text-white border-black shadow-md'
                          : 'bg-[var(--surface-muted)] text-[var(--color-ink)] border-gray-100 hover:border-gray-300'
                      }`}
                    >
                      <div>
                        <h4 className="text-sm font-black">{s.name}</h4>
                        <span className={`text-[10px] font-mono mt-0.5 block ${active ? 'text-gray-300' : 'text-gray-500'}`}>
                          {s.studentIds?.length || 0} candidate(s)
                        </span>
                      </div>
                      <BookmarkCheck className={`w-5 h-5 ${active ? 'text-[var(--accent)]' : 'text-gray-400'}`} />
                    </div>
                  );
                })}
              </div>

              {/* Right Column: Selected Shortlist Details (8 cols) */}
              <div className="lg:col-span-8 bg-[var(--surface-muted)] rounded-4xl p-6 sm:p-8 border border-gray-100">
                {selectedShortlist ? (
                  <div>
                    {/* Header bar */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-200">
                      <div>
                        <h3 className="text-2xl font-black text-[var(--color-ink)]">{selectedShortlist.name}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {selectedShortlist.notes || 'Pipeline candidates ready for placement rounds.'}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleExportCsv(selectedShortlist._id, selectedShortlist.name)}
                          className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-800 hover:border-black flex items-center space-x-1.5 shadow-sm"
                        >
                          <Download className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Export CSV</span>
                        </button>
                        <button
                          onClick={() => handleDeleteShortlist(selectedShortlist._id)}
                          className="p-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-red-500 hover:bg-red-50"
                          title="Delete Shortlist"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Candidate List */}
                    <div className="mt-6 space-y-3">
                      {selectedShortlist.studentIds?.length === 0 ? (
                        <div className="py-12 text-center text-xs text-gray-400">
                          This shortlist has no students yet. Find candidates in Talent Search and add them!
                        </div>
                      ) : (
                        selectedShortlist.studentIds.map(student => (
                          <div
                            key={student._id}
                            className="p-4 rounded-2xl bg-white border border-gray-100 shadow-sm flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center space-x-3.5">
                              <img
                                src={student.avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${student.name}`}
                                alt={student.name}
                                className="w-11 h-11 rounded-xl bg-[var(--surface-muted)] p-0.5 border"
                              />
                              <div>
                                <div className="flex items-center space-x-2">
                                  <h4 className="text-sm font-black text-[var(--color-ink)]">{student.name}</h4>
                                  {student.badges?.some(b => b.id === 'verified_mentor') && (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-[var(--brand-deep)] text-white">
                                      Mentor
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-500 font-semibold">{student.college} • Class of {student.gradYear}</p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-3">
                              <Link
                                to={`/passport/${student._id}`}
                                className="text-xs font-bold text-[var(--brand-ink)] hover:underline flex items-center space-x-1"
                              >
                                <span>Passport</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                              <button
                                onClick={() => handleRemoveStudent(student._id)}
                                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50"
                                title="Remove from shortlist"
                              >
                                <UserMinus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="py-16 text-center text-xs text-gray-400">
                    Select a shortlist from the left sidebar to view candidates.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* New Shortlist Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in text-[var(--color-ink)]">
          <div className="bg-white rounded-4xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100">
            <h3 className="text-xl font-black text-[var(--color-ink)] mb-1">Create New Candidate Pipeline</h3>
            <p className="text-xs text-gray-500 mb-5">Give your cohort a descriptive title.</p>
            <form onSubmit={handleCreateShortlist} className="space-y-4">
              <input
                type="text"
                required
                value={newListName}
                onChange={e => setNewListName(e.target.value)}
                placeholder="e.g. Distributed Systems Interns 2025"
                className="w-full p-3 rounded-2xl bg-[var(--surface-muted)] border border-gray-200 text-xs font-semibold focus:outline-none focus:border-[var(--brand-primary)]"
              />
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-black hover:bg-[var(--brand-strong)]"
                >
                  Create Shortlist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
