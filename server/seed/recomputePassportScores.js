require('dotenv').config();
const { getSupabase, throwIfError } = require('../services/supabase');
const { recomputePortfolioEvidence } = require('../services/passportScoringService');

async function main() {
  const db = getSupabase();
  const users = throwIfError(await db.from('passports').select('user_id'));
  for (const { user_id: userId } of users) await recomputePortfolioEvidence(userId);
  console.log(`Recomputed ${users.length} Skill Passport scores.`);
}

main().catch(error => { console.error('[Recompute scores]', error.message); process.exitCode = 1; });
