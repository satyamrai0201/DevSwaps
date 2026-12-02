const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

// This server client bypasses RLS. Every API route must authenticate the caller
// and scope queries to req.user before it reads or mutates private records.
const supabase = url && secretKey
  ? createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
    })
  : null;

function getSupabase() {
  if (!supabase) {
    throw new Error('Supabase server configuration is missing. Set SUPABASE_URL and SUPABASE_SECRET_KEY.');
  }
  return supabase;
}

function mapProfile(row) {
  if (!row) return null;
  return {
    ...row,
    _id: row.id,
    gradYear: row.grad_year,
    targetRoles: row.target_roles || [],
    confirmedSkills: row.confirmed_skills || [],
    isOnboarded: row.is_onboarded,
    createdAt: row.created_at
  };
}

function toProfileRow(fields) {
  const row = { ...fields };
  if ('gradYear' in row) { row.grad_year = row.gradYear; delete row.gradYear; }
  if ('targetRoles' in row) { row.target_roles = row.targetRoles; delete row.targetRoles; }
  if ('isOnboarded' in row) { row.is_onboarded = row.isOnboarded; delete row.isOnboarded; }
  if ('createdAt' in row) { row.created_at = row.createdAt; delete row.createdAt; }
  if ('_id' in row) { row.id = row._id; delete row._id; }
  return row;
}

function throwIfError(result) {
  if (result.error) throw result.error;
  return result.data;
}

function isMissingColumn(error) {
  return Boolean(error && (error.code === '42703' || error.code === 'PGRST204' || /column .* does not exist|could not find the .* column/i.test(error.message || '')));
}

module.exports = { getSupabase, mapProfile, toProfileRow, throwIfError, isMissingColumn };
