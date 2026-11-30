const { getSupabase, mapProfile, throwIfError } = require('../services/supabase');
const { getSession, hashSession } = require('../services/googleAuth');

async function auth(req, res, next) {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  if (!token) return res.status(401).json({ message: 'Sign in with Google to continue' });

  try {
    const session = await getSession(token);
    if (!session) return res.status(401).json({ message: 'Your session expired. Sign in again.' });
    const profile = throwIfError(await getSupabase().from('profiles').select('*').eq('id', session.user_id).maybeSingle());
    if (!profile) return res.status(401).json({ message: 'Your account is unavailable. Sign in again.' });
    req.user = mapProfile(profile);
    req.sessionTokenHash = hashSession(token);
    return next();
  } catch (error) {
    if (error.message?.includes('Supabase server configuration')) {
      return res.status(503).json({ message: 'Supabase is not configured on the server' });
    }
    console.error('[Auth] Session lookup failed:', error.message);
    return res.status(503).json({ message: 'Authentication service is temporarily unavailable' });
  }
}

module.exports = auth;
