const { getSupabase, mapProfile, throwIfError, isMissingColumn } = require('../services/supabase');
const { recomputePortfolioEvidence } = require('../services/passportScoringService');

function normalizeProfileHandle(value, platform) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const domains = { github: ['github.com', 'www.github.com'], leetcode: ['leetcode.com', 'www.leetcode.com'] };
  let handle = raw;
  if (/^https?:\/\//i.test(raw) || /^(?:www\.)?(?:github\.com|leetcode\.com)\//i.test(raw)) {
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if (!domains[platform].includes(url.hostname.toLowerCase())) throw new Error();
      const parts = url.pathname.split('/').filter(Boolean);
      handle = platform === 'leetcode' && parts[0]?.toLowerCase() === 'u' ? parts[1] : parts[0];
    } catch {
      const error = new Error(`Enter a ${platform} username or profile URL`);
      error.statusCode = 400;
      throw error;
    }
  }
  const patterns = {
    github: /^(?!-)[A-Za-z0-9-]{1,39}(?<!-)$/,
    leetcode: /^[A-Za-z0-9_-]{1,50}$/
  };
  if (!handle || !patterns[platform].test(handle)) {
    const error = new Error(`The ${platform} username is not valid`);
    error.statusCode = 400;
    throw error;
  }
  return handle;
}

async function updateMe(req, res) {
  try {
    const body = req.body || {};
    const updates = {};
    if (body.name !== undefined) updates.name = String(body.name).trim().slice(0, 100);
    if (body.company !== undefined) updates.company = String(body.company).trim().slice(0, 160);
    if (body.college !== undefined) updates.college = String(body.college).slice(0, 160);
    if (body.gradYear !== undefined) updates.grad_year = body.gradYear === null || body.gradYear === '' ? null : Number(body.gradYear);
    if (body.targetRoles !== undefined && Array.isArray(body.targetRoles)) updates.target_roles = body.targetRoles.slice(0, 20).map(value => String(value).slice(0, 80));
    if (body.availability !== undefined && Array.isArray(body.availability)) updates.availability = body.availability.slice(0, 40);
    if (body.bio !== undefined) updates.bio = String(body.bio).slice(0, 1000);
    if (body.timezone !== undefined) {
      const timezone = String(body.timezone).slice(0, 80);
      try { new Intl.DateTimeFormat('en', { timeZone: timezone }); updates.timezone = timezone; }
      catch { return res.status(400).json({ message: 'Choose a valid time zone, such as Asia/Kolkata' }); }
    }
    if (body.name !== undefined && !updates.name) return res.status(400).json({ message: 'Name is required' });
    if (body.isOnboarded !== undefined) updates.is_onboarded = Boolean(body.isOnboarded);
    if (body.handles && typeof body.handles === 'object') {
      updates.handles = {
        github: normalizeProfileHandle(body.handles.github ?? req.user.handles.github, 'github'),
        leetcode: normalizeProfileHandle(body.handles.leetcode ?? req.user.handles.leetcode, 'leetcode')
      };
    }
    if (Array.isArray(body.confirmedSkills)) updates.confirmed_skills = [...new Set(body.confirmedSkills.map(value => String(value).trim().slice(0, 60)).filter(Boolean))].slice(0, 60);
    if (updates.grad_year && (!Number.isInteger(updates.grad_year) || updates.grad_year < 2000 || updates.grad_year > 2100)) {
      return res.status(400).json({ message: 'Graduation year is invalid' });
    }
    const db = getSupabase();
    let result = await db.from('profiles').update(updates).eq('id', req.user._id).select('*').single();
    let scoringSchemaReady = true;
    if (result.error && updates.confirmed_skills && isMissingColumn(result.error)) {
      const compatibleUpdates = { ...updates };
      delete compatibleUpdates.confirmed_skills;
      result = await db.from('profiles').update(compatibleUpdates).eq('id', req.user._id).select('*').single();
      scoringSchemaReady = false;
    }
    const profile = throwIfError(result);
    if (scoringSchemaReady && profile.role === 'STUDENT' && (body.targetRoles !== undefined || body.confirmedSkills !== undefined)) await recomputePortfolioEvidence(profile.id);
    return res.json({ message: 'Profile updated successfully', user: mapProfile(profile) });
  } catch (error) {
    if (error.statusCode === 400) return res.status(400).json({ message: error.message });
    console.error('[UpdateMe Error]', error.message);
    return res.status(500).json({ message: 'Failed to update user profile' });
  }
}

async function getPublicUser(req, res) {
  try {
    const profile = throwIfError(await getSupabase().from('profiles').select('*').eq('id', req.params.id).maybeSingle());
    if (!profile) return res.status(404).json({ message: 'User not found' });
    if (String(profile.bio || '').startsWith('[DEVSWAP_SAMPLE]')) return res.status(404).json({ message: 'Sample preview profiles are not public accounts' });
    const isPrivateView = req.user?.role !== 'RECRUITER' && req.user?._id === profile.id;
    const sanitized = mapProfile(profile);
    delete sanitized.email;
    delete sanitized.availability;
    if (isPrivateView) {
      sanitized.email = profile.email;
      sanitized.availability = profile.availability;
    }
    return res.json(sanitized);
  } catch (error) {
    console.error('[GetPublicUser Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch user' });
  }
}

module.exports = { updateMe, getPublicUser };
