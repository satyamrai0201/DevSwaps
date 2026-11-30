const { recordActivity, getActivity } = require('../services/activityService');

async function mine(req,res) {
  try { return res.json(await getActivity(req.user._id, req.user.timezone)); }
  catch (error) { console.error('[Activity]',error.message); return res.status(500).json({message:'Could not load learning streak'}); }
}
async function checkIn(req,res) {
  try {
    const timeZone = String(req.body?.timezone || req.user.timezone || 'UTC');
    const result = await recordActivity(req.user._id,timeZone,'check_in',String(req.body?.note || '').slice(0,240));
    return res.json({message:'Today is on your learning calendar',...result});
  } catch (error) { console.error('[Activity check-in]',error.message); return res.status(500).json({message:'Could not record today’s learning'}); }
}
module.exports = { mine, checkIn };
