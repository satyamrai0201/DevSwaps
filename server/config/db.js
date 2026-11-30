const { getSupabase, throwIfError } = require('../services/supabase');

async function connectDB() {
  const result = await getSupabase().from('profiles').select('id', { head: true, count: 'exact' });
  throwIfError(result);
  console.log('[Database] Supabase Postgres is connected.');
}

module.exports = { connectDB };
