const { getSupabase, throwIfError } = require('../services/supabase');

async function getNotifications(req, res) {
  try {
    const db = getSupabase();
    const notifications = throwIfError(await db.from('notifications').select('*')
      .eq('user_id', req.user._id).order('created_at', { ascending: false }).limit(30));
    const unreadCount = notifications.filter(item => !item.read).length;
    return res.json({ unreadCount, notifications: notifications.map(item => ({ ...item, _id: item.id, userId: item.user_id, createdAt: item.created_at })) });
  } catch (error) {
    console.error('[GetNotifications Error]', error.message);
    return res.status(500).json({ message: 'Failed to fetch notifications' });
  }
}

async function markRead(req, res) {
  try {
    const db = getSupabase();
    let query = db.from('notifications').update({ read: true }).eq('user_id', req.user._id);
    if (req.body.notificationId) query = query.eq('id', req.body.notificationId);
    else query = query.eq('read', false);
    throwIfError(await query);
    return res.json({ message: 'Notifications marked as read' });
  } catch (error) {
    console.error('[MarkRead Error]', error.message);
    return res.status(500).json({ message: 'Failed to mark notifications read' });
  }
}

module.exports = { getNotifications, markRead };
