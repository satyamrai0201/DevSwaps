const cron = require('node-cron');
const { getSupabase, throwIfError } = require('./supabase');

function initSnapshotCron() {
  cron.schedule('0 0 * * *', async () => {
    try {
      const db = getSupabase();
      const passports = throwIfError(await db.from('passports').select('user_id,score,topic_counts'));
      if (!passports.length) return;
      const date = new Date().toISOString().slice(0, 10);
      const rows = passports.map(passport => ({
        user_id: passport.user_id, date, score: passport.score,
        topic_counts: passport.topic_counts || {}
      }));
      throwIfError(await db.from('snapshots').upsert(rows, { onConflict: 'user_id,date', ignoreDuplicates: true }));
      console.log(`[Cron] Saved daily growth snapshots for ${rows.length} passports.`);
    } catch (error) {
      console.error('[Cron] Could not save daily snapshots:', error.message);
    }
  });
  console.log('[Cron] Daily Supabase snapshot scheduler initialized.');
}

module.exports = { initSnapshotCron };
