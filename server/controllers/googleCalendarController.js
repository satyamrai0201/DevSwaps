const { getSupabase, throwIfError } = require('../services/supabase');
const calendar = require('../services/googleCalendarService');

async function connect(req, res) {
  try { return res.json({ url: await calendar.createAuthorizationUrl(req.user._id) }); }
  catch (error) { return res.status(503).json({ message: error.message || 'Could not start Google Calendar connection' }); }
}

async function status(req, res) {
  try { return res.json(await calendar.getCalendarStatus(req.user._id)); }
  catch { return res.status(500).json({ message: 'Could not load Google Calendar status' }); }
}

async function callback(req, res) {
  const frontend = calendar.FRONTEND_URL();
  try {
    if (req.query.error) throw new Error(req.query.error === 'access_denied'
      ? 'Google blocked Calendar access. Add this Google account as a Test user in Google Auth Platform → Audience, then reconnect. For public access, publish and verify the Calendar scope.'
      : 'Google Calendar authorization failed. Check the OAuth client and redirect URI, then reconnect.');
    if (!req.query.code || !req.query.state) throw new Error('Google did not return an authorization code. Connect again.');
    await calendar.handleOAuthCallback(String(req.query.code), String(req.query.state));
    return res.redirect(`${frontend}/settings?calendar=connected`);
  } catch (error) {
    console.error('[Google Calendar OAuth]', error.message);
    const message = encodeURIComponent(error.message || 'Could not connect Google Calendar.');
    return res.redirect(`${frontend}/settings?calendar=error&message=${message}`);
  }
}

async function disconnect(req, res) {
  try {
    const db = getSupabase();
    const active = throwIfError(await db.from('session_requests').select('id').eq('organizer_id', req.user._id).in('status', ['scheduled','in_progress']).limit(1));
    const interviews = throwIfError(await db.from('recruiter_interviews').select('id').eq('organizer_id', req.user._id).in('status', ['scheduled','in_progress']).limit(1));
    if (active.length || interviews.length) return res.status(409).json({ message: 'Finish or cancel your scheduled meetings before disconnecting Google Calendar.' });
    await calendar.disconnectCalendar(req.user._id);
    return res.json({ message: 'Google Calendar disconnected.' });
  } catch (error) { return res.status(500).json({ message: error.message || 'Could not disconnect Google Calendar' }); }
}

module.exports = { connect, status, callback, disconnect };
