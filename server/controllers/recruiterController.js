const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');

const csvCell = value => {
  const text = String(value ?? '');
  // Prevent spreadsheet formula execution in recruiter exports.
  const safe = /^[\s]*[=+@\-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
const mapShortlist = (row, profiles = []) => ({
  ...row, _id: row.id, recruiterId: row.recruiter_id,
  studentIds: (row.student_ids || []).map(id => profiles.find(profile => profile.id === id) || id),
  createdAt: row.created_at, updatedAt: row.updated_at
});

async function searchTalent(req, res) {
  try {
    const db = getSupabase();
    const q = String(req.query.query || '').trim().slice(0, 100).toLowerCase();
    const minScore = Math.max(0, Math.min(100, Number(req.query.minScore) || 0));
    const minRep = Math.max(0, Math.min(5, Number(req.query.minReputation) || 0));
    const year = Number(req.query.gradYear) || 0;
    const targetRole = String(req.query.targetRole || '').trim().toLowerCase().slice(0, 80);
    const topics = String(req.query.topics || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
    const sort = ['score', 'reputation', 'growth'].includes(req.query.sort) ? req.query.sort : 'score';
    const [profileResult, passportResult] = await Promise.all([
      db.from('profiles').select('id,name,college,grad_year,avatar,handles,badges,reputation,bio,target_roles').eq('role', 'STUDENT').limit(1000),
      db.from('passports').select('*').gte('score', minScore).limit(1000)
    ]);
    const profiles = throwIfError(profileResult).filter(profile => process.env.NODE_ENV !== 'production' || !String(profile.bio || '').startsWith('[DEVSWAP_SAMPLE]'));
    const passports = throwIfError(passportResult);
    const passportMap = new Map(passports.map(passport => [passport.user_id, passport]));
    const snapshotStart = new Date();
    snapshotStart.setDate(snapshotStart.getDate() - 30);
    const snapshots = sort === 'growth'
      ? throwIfError(await db.from('snapshots').select('user_id,date,score').gte('date', snapshotStart.toISOString().slice(0, 10)).order('date').limit(10000))
      : [];
    const historyByUser = new Map();
    snapshots.forEach(snapshot => {
      const history = historyByUser.get(snapshot.user_id) || [];
      history.push(snapshot);
      historyByUser.set(snapshot.user_id, history);
    });
    let results = profiles.flatMap(profile => {
      const passport = passportMap.get(profile.id);
      if (!passport || (q && !`${profile.name} ${profile.college}`.toLowerCase().includes(q))) return [];
      if (year && profile.grad_year !== year) return [];
      const targetRoles = profile.target_roles || [];
      if (targetRole && !targetRoles.some(role => String(role).toLowerCase().includes(targetRole))) return [];
      if (Number(profile.reputation?.score || 0) < minRep) return [];
      const mentor = (profile.badges || []).some(badge => badge.id === 'verified_mentor');
      if (req.query.verifiedMentor === 'true' && !mentor) return [];
      if (topics.length && !topics.some(topic => (passport.strong_topics || []).some(item => item.toLowerCase() === topic))) return [];
      const stats = passport.platform_stats || {};
      const history = historyByUser.get(profile.id) || [];
      const first = history[0];
      const last = history[history.length - 1];
      const rangeStart = snapshotStart.toISOString().slice(0, 10);
      const rangeEnd = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const hasThirtyDayTrend = first && last && first.date <= new Date(Date.parse(`${rangeStart}T00:00:00Z`) + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        && last.date >= rangeEnd && first.score > 0;
      const growth30d = hasThirtyDayTrend ? Math.round(((last.score - first.score) / first.score) * 100) : null;
      return [{
        _id: profile.id, name: profile.name, college: profile.college,
        gradYear: profile.grad_year, avatar: profile.avatar, handles: profile.handles,
        badges: profile.badges, reputation: profile.reputation, isVerifiedMentor: mentor, targetRoles,
        isSample: String(profile.bio || '').startsWith('[DEVSWAP_SAMPLE]'),
        passport: {
          score: passport.score, subScores: passport.sub_scores,
          strongTopics: passport.strong_topics, weakTopics: passport.weak_topics,
          platformStats: {
            github: { connected: Boolean(stats.github?.connected), isSelfReported: Boolean(stats.github?.isSelfReported), publicRepos: stats.github?.publicRepos ?? null, starsReceived: stats.github?.starsReceived ?? null, starsSampledRepos: stats.github?.starsSampledRepos ?? null },
            leetcode: { connected: Boolean(stats.leetcode?.connected), isSelfReported: Boolean(stats.leetcode?.isSelfReported), totalSolved: stats.leetcode?.totalSolved ?? null, contestRating: stats.leetcode?.contestRating ?? null },
            codeforces: { connected: Boolean(stats.codeforces?.connected), isSelfReported: Boolean(stats.codeforces?.isSelfReported), rating: stats.codeforces?.rating ?? null, rank: stats.codeforces?.rank || 'unrated', solvedCount: stats.codeforces?.solvedCount ?? null, solvedCountWindow: stats.codeforces?.solvedCountWindow ?? 200 }
          }
        }, growth30d
      }];
    });
    if (sort === 'reputation') results.sort((a, b) => (b.reputation?.score || 0) - (a.reputation?.score || 0));
    else if (sort === 'growth') results.sort((a, b) => (b.growth30d ?? -Infinity) - (a.growth30d ?? -Infinity));
    else results.sort((a, b) => b.passport.score - a.passport.score);
    return res.json({ total: results.length, students: results.slice(0, 100) });
  } catch (error) {
    console.error('[SearchTalent Error]', error.message);
    return res.status(500).json({ message: 'Failed to search talent' });
  }
}

async function getShortlists(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('shortlists').select('*').eq('recruiter_id', req.user._id).order('updated_at', { ascending: false }));
    const ids = [...new Set(rows.flatMap(row => row.student_ids || []))];
    const profiles = ids.length ? throwIfError(await db.from('profiles').select('id,name,avatar,college,grad_year,badges,reputation').in('id', ids)) : [];
    return res.json(rows.map(row => mapShortlist(row, profiles)));
  } catch (error) {
    console.error('[GetShortlists Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch shortlists' });
  }
}

async function createShortlist(req, res) {
  try {
    const name = String(req.body.name || '').trim().slice(0, 100);
    if (!name) return res.status(400).json({ message: 'Shortlist name is required' });
    const studentIds = Array.isArray(req.body.studentIds) ? [...new Set(req.body.studentIds)].slice(0, 500) : [];
    if (studentIds.length) {
      const valid = throwIfError(await getSupabase().from('profiles').select('id').eq('role', 'STUDENT').in('id', studentIds));
      if (valid.length !== studentIds.length) return res.status(400).json({ message: 'One or more candidates are invalid' });
    }
    const row = throwIfError(await getSupabase().from('shortlists').insert({ recruiter_id: req.user._id, name, notes: String(req.body.notes || '').slice(0, 2000), student_ids: studentIds }).select('*').single());
    return res.status(201).json(mapShortlist(row));
  } catch (error) {
    console.error('[CreateShortlist Error]', error.message);
    return res.status(500).json({ message: 'Failed to create shortlist' });
  }
}

async function updateShortlist(req, res) {
  try {
    const db = getSupabase();
    const row = throwIfError(await db.from('shortlists').select('*').eq('id', req.params.id).eq('recruiter_id', req.user._id).maybeSingle());
    if (!row) return res.status(404).json({ message: 'Shortlist not found' });
    const updates = { updated_at: new Date().toISOString() };
    if (req.body.name !== undefined) updates.name = String(req.body.name).trim().slice(0, 100);
    if (req.body.notes !== undefined) updates.notes = String(req.body.notes).slice(0, 2000);
    if (Array.isArray(req.body.studentIds)) updates.student_ids = [...new Set(req.body.studentIds)].slice(0, 500);
    else if (req.body.action === 'add' && req.body.studentId) updates.student_ids = [...new Set([...(row.student_ids || []), req.body.studentId])];
    else if (req.body.action === 'remove' && req.body.studentId) updates.student_ids = (row.student_ids || []).filter(id => id !== req.body.studentId);
    const updated = throwIfError(await db.from('shortlists').update(updates).eq('id', row.id).eq('recruiter_id', req.user._id).select('*').single());
    const profiles = updated.student_ids.length ? throwIfError(await db.from('profiles').select('id,name,avatar,college,grad_year,badges,reputation').in('id', updated.student_ids)) : [];
    return res.json(mapShortlist(updated, profiles));
  } catch (error) {
    console.error('[UpdateShortlist Error]', error.message);
    return res.status(500).json({ message: 'Failed to update shortlist' });
  }
}

async function deleteShortlist(req, res) {
  try {
    const deleted = throwIfError(await getSupabase().from('shortlists').delete().eq('id', req.params.id).eq('recruiter_id', req.user._id).select('id'));
    if (!deleted.length) return res.status(404).json({ message: 'Shortlist not found' });
    return res.json({ message: 'Shortlist deleted successfully' });
  } catch (error) {
    console.error('[DeleteShortlist Error]', error.message);
    return res.status(500).json({ message: 'Failed to delete shortlist' });
  }
}

async function exportShortlistCsv(req, res) {
  try {
    const db = getSupabase();
    const shortlist = throwIfError(await db.from('shortlists').select('*').eq('id', req.params.id).eq('recruiter_id', req.user._id).maybeSingle());
    if (!shortlist) return res.status(404).json({ message: 'Shortlist not found' });
    const ids = shortlist.student_ids || [];
    const [profileRows, passportRows] = ids.length ? await Promise.all([
      db.from('profiles').select('id,name,college,grad_year,handles,badges,reputation').in('id', ids),
      db.from('passports').select('*').in('user_id', ids)
    ]) : [{ data: [], error: null }, { data: [], error: null }];
    const profiles = throwIfError(profileRows);
    const passports = throwIfError(passportRows);
    const passportMap = new Map(passports.map(item => [item.user_id, item]));
    const columns = ['Name','College','Graduation Year','Skill Score','Skill Score Sources','LeetCode Score','LeetCode Data Source','Codeforces Score','Codeforces Data Source','GitHub Score','GitHub Data Source','Score Updated','Reputation','Verified Mentor','Strong Topics','GitHub Handle','LeetCode Handle','Codeforces Handle'];
    const lines = [columns.map(csvCell).join(',')];
    for (const student of profiles) {
      const passport = passportMap.get(student.id);
      const sub = passport?.sub_scores || {};
      const stats = passport?.platform_stats || {};
      const source = platform => !stats[platform]?.connected ? 'Not connected' : stats[platform].isSelfReported ? 'Self-reported' : stats[platform].syncWarning ? 'Public profile (last sync failed)' : 'Public profile';
      const sources = ['github', 'leetcode', 'codeforces'].map(source).filter(value => value !== 'Not connected');
      const values = [student.name, student.college, student.grad_year || '', passport?.score ?? '', sources.length ? [...new Set(sources)].join('; ') : 'No platform data',
        sub.leetcode ?? '', source('leetcode'), sub.codeforces ?? '', source('codeforces'), sub.github ?? '', source('github'), passport?.last_synced_at || '', student.reputation?.score ?? '',
        (student.badges || []).some(badge => badge.id === 'verified_mentor') ? 'YES' : 'NO',
        (passport?.strong_topics || []).join('; '), student.handles?.github || '', student.handles?.leetcode || '', student.handles?.codeforces || ''];
      lines.push(values.map(csvCell).join(','));
    }
    const filename = `${shortlist.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_export.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(`\uFEFF${lines.join('\r\n')}\r\n`);
  } catch (error) {
    console.error('[ExportShortlist Error]', error.message);
    return res.status(500).json({ message: 'Failed to export shortlist' });
  }
}

module.exports = { searchTalent, getShortlists, createShortlist, updateShortlist, deleteShortlist, exportShortlistCsv };
