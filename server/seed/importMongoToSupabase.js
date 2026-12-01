require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const crypto = require('crypto');
const mongoose = require('mongoose');
const { getSupabase, throwIfError } = require('../services/supabase');
const User = require('../models/User');
const Passport = require('../models/Passport');
const Snapshot = require('../models/Snapshot');
const SessionRequest = require('../models/SessionRequest');
const Rating = require('../models/Rating');
const Shortlist = require('../models/Shortlist');
const Notification = require('../models/Notification');

const batches = async (db, table, rows, conflict) => {
  for (let i = 0; i < rows.length; i += 250) {
    const result = await db.from(table).upsert(rows.slice(i, i + 250), { onConflict: conflict });
    throwIfError(result);
  }
};
const stableId = value => {
  const bytes = crypto.createHash('sha256').update(value).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
const plainObject = value => value instanceof Map ? Object.fromEntries(value) : (value || {});

async function migrate() {
  const legacyUri = process.env.LEGACY_MONGODB_URI || process.env.MONGODB_URI;
  if (!legacyUri || !process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    throw new Error('Set LEGACY_MONGODB_URI, SUPABASE_URL, and server-only SUPABASE_SECRET_KEY before importing.');
  }
  const db = getSupabase();
  await mongoose.connect(legacyUri, { serverSelectionTimeoutMS: 5000 });
  const [legacyUsers, legacyPassports, legacySnapshots, legacySessions, legacyRatings, legacyLists, legacyNotifications] = await Promise.all([
    User.find().lean(), Passport.find().lean(), Snapshot.find().lean(), SessionRequest.find().lean(),
    Rating.find().lean(), Shortlist.find().lean(), Notification.find().lean()
  ]);
  const userIds = new Map();
  const profileRows = [];
  for (const user of legacyUsers) {
    const email = user.email.toLowerCase();
    const current = throwIfError(await db.from('profiles').select('id,google_sub').eq('email', email).maybeSingle());
    const profileId = current?.id || stableId(`profile:${email}`);
    userIds.set(String(user._id), profileId);
    profileRows.push({
      id: profileId, email, google_sub: current?.google_sub || null, name: user.name, role: user.role,
      college: user.college || '', grad_year: user.gradYear || null, company: user.company || '',
      avatar: user.avatar || '', bio: user.bio || '', handles: user.handles || {},
      availability: user.availability || [], target_roles: user.targetRoles || [],
      badges: user.badges || [], reputation: user.reputation || {},
      is_onboarded: Boolean(user.isOnboarded), created_at: user.createdAt || new Date().toISOString()
    });
  }

  const sessionIds = new Map(legacySessions.map(row => [String(row._id), stableId(`session:${row._id}`)]));
  const shortlistIds = new Map(legacyLists.map(row => [String(row._id), stableId(`shortlist:${row._id}`)]));
  const snapshotsByDay = new Map();
  for (const row of legacySnapshots) {
    const userId = userIds.get(String(row.userId));
    if (!userId) continue;
    const date = new Date(row.date).toISOString().slice(0, 10);
    snapshotsByDay.set(`${userId}:${date}`, { user_id: userId, date, score: row.score || 0, topic_counts: plainObject(row.topicCounts) });
  }
  const ratingsBySessionAndRater = new Map();
  for (const row of legacyRatings) {
    const sessionId = sessionIds.get(String(row.sessionId));
    const rater = userIds.get(String(row.rater));
    const ratee = userIds.get(String(row.ratee));
    if (!sessionId || !rater || !ratee) continue;
    const key = `${sessionId}:${rater}`;
    const prior = ratingsBySessionAndRater.get(key);
    if (!prior || new Date(row.createdAt || 0) > new Date(prior.createdAt || 0)) ratingsBySessionAndRater.set(key, row);
  }
  await batches(db, 'profiles', profileRows, 'id');
  await batches(db, 'passports', legacyPassports.map(row => ({
    user_id: userIds.get(String(row.userId)), score: row.score || 0,
    sub_scores: row.subScores || {}, platform_stats: row.platformStats || {},
    strong_topics: row.strongTopics || [], weak_topics: row.weakTopics || [],
    topic_counts: plainObject(row.topicCounts), last_synced_at: row.lastSyncedAt || new Date().toISOString()
  })).filter(row => row.user_id), 'user_id');
  await batches(db, 'snapshots', [...snapshotsByDay.values()], 'user_id,date');
  await batches(db, 'session_requests', legacySessions.map(row => ({
    id: sessionIds.get(String(row._id)), from_user: userIds.get(String(row.fromUser)),
    to_user: userIds.get(String(row.toUser)), topics_offered: row.topicsOffered || [],
    topics_requested: row.topicsRequested || [], proposed_time: row.proposedTime || {},
    message: row.message || '', status: row.status, room_id: row.roomId || `migrated-${sessionIds.get(String(row._id))}`,
    shared_notes: row.sharedNotes || '', meeting_code: row.codeSnippet || { language: 'javascript', code: '' },
    completed_at: row.completedAt || null, created_at: row.createdAt || new Date().toISOString()
  })).filter(row => row.from_user && row.to_user), 'id');
  await batches(db, 'ratings', [...ratingsBySessionAndRater.values()].map(row => ({
    id: stableId(`rating:${row._id}`), session_id: sessionIds.get(String(row.sessionId)),
    rater: userIds.get(String(row.rater)), ratee: userIds.get(String(row.ratee)),
    clarity: row.clarity, helpfulness: row.helpfulness, punctuality: row.punctuality,
    overall: row.overall, comment: row.comment || '', created_at: row.createdAt || new Date().toISOString()
  })).filter(row => row.session_id && row.rater && row.ratee), 'id');
  await batches(db, 'shortlists', legacyLists.map(row => ({
    id: shortlistIds.get(String(row._id)), recruiter_id: userIds.get(String(row.recruiterId)),
    name: row.name, notes: row.notes || '',
    student_ids: (row.studentIds || []).map(id => userIds.get(String(id))).filter(Boolean),
    created_at: row.createdAt || new Date().toISOString(), updated_at: row.updatedAt || new Date().toISOString()
  })).filter(row => row.recruiter_id), 'id');
  await batches(db, 'notifications', legacyNotifications.map(row => ({
    id: stableId(`notification:${row._id}`), user_id: userIds.get(String(row.userId)), type: row.type,
    title: row.title, message: row.message, data: row.data || {},
    read: Boolean(row.read), created_at: row.createdAt || new Date().toISOString()
  })).filter(row => row.user_id), 'id');

  console.log(`Imported ${profileRows.length} profiles, ${legacyPassports.length} passports, ${legacySessions.length} sessions, and ${legacyRatings.length} ratings.`);
  console.log('Imported accounts can sign in with Google using the email address stored in each profile.');
}

migrate().catch(error => {
  console.error('[Supabase Import Failed]', error.message);
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect().catch(() => {});
});
