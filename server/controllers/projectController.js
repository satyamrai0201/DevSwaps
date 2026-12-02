const { getSupabase, throwIfError, isMissingColumn } = require('../services/supabase');
const { recordActivity } = require('../services/activityService');
const { enqueueEmail } = require('../services/emailService');
const { calculateProjectScore } = require('../services/skillScoreService');
const { extractProjectSkills } = require('../services/projectSkillService');
const { recomputePortfolioEvidence } = require('../services/passportScoringService');
const { fetchGitHubRepositoryEvidence } = require('../services/githubService');

const cleanText = (value, max = 3000) => String(value || '').trim().slice(0, max);
const cleanSkills = value => [...new Set((Array.isArray(value) ? value : String(value || '').split(',')).map(skill => cleanText(skill, 40)).filter(Boolean))].slice(0, 16);
function cleanUrl(value) {
  const raw = cleanText(value, 500);
  if (!raw) return '';
  try { const url = new URL(raw); return ['https:', 'http:'].includes(url.protocol) ? url.toString() : ''; } catch { return ''; }
}
const isSample = profile => String(profile?.bio || '').startsWith('[DEVSWAP_SAMPLE]');
async function notify(req,userId,type,title,message,data) {
  const row=throwIfError(await getSupabase().from('notifications').insert({user_id:userId,type,title,message,data}).select('*').single());
  req.app.get('io')?.to(`user_${userId}`).emit('notification:new',row);
}

async function studentProject(body) {
  const title = cleanText(body.title, 120);
  if (!title) throw Object.assign(new Error('Project title is required'), { statusCode: 400 });
  const project = { title, summary: cleanText(body.summary, 240), description: cleanText(body.description, 3000), skills: cleanSkills(body.skills), role: cleanText(body.role, 100), repo_url: cleanUrl(body.repoUrl), live_url: cleanUrl(body.liveUrl), cover_url: cleanUrl(body.coverUrl), visibility: body.visibility === 'private' ? 'private' : 'public', updated_at: new Date().toISOString() };
  const githubEvidence = project.repo_url ? await fetchGitHubRepositoryEvidence(project.repo_url) : null;
  const withEvidence = { ...project, github_evidence: githubEvidence || {} };
  const score = calculateProjectScore(withEvidence);
  return { ...project, github_evidence: withEvidence.github_evidence, score: score.score, score_breakdown: score.breakdown, extracted_skills: extractProjectSkills(withEvidence) };
}
function recruiterProject(body) {
  const title = cleanText(body.title, 120);
  const skills = cleanSkills(body.skills);
  if (!title || !cleanText(body.summary, 240) || !skills.length) throw Object.assign(new Error('Add a title, short brief, and at least one skill'), { statusCode: 400 });
  const low = body.budgetMin === '' || body.budgetMin == null ? null : Number(body.budgetMin);
  const high = body.budgetMax === '' || body.budgetMax == null ? null : Number(body.budgetMax);
  if ([low, high].some(n => n != null && (!Number.isFinite(n) || n < 0)) || (low != null && high != null && high < low)) throw Object.assign(new Error('Budget range is invalid'), { statusCode: 400 });
  const duration = body.durationWeeks == null || body.durationWeeks === '' ? null : Number(body.durationWeeks);
  if (duration != null && (!Number.isInteger(duration) || duration < 1 || duration > 104)) throw Object.assign(new Error('Project duration is invalid'), { statusCode: 400 });
  return { title, summary: cleanText(body.summary, 240), description: cleanText(body.description, 3000), skills, budget_min: low, budget_max: high, currency: ['INR','USD','EUR','GBP'].includes(body.currency) ? body.currency : 'INR', duration_weeks: duration, updated_at: new Date().toISOString() };
}
function sendError(res, error, fallback) {
  if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
  console.error(`[Project API] ${error.message}`);
  return res.status(500).json({ message: fallback });
}

async function getPortfolio(req, res) {
  try {
    const rows = throwIfError(await getSupabase().from('student_projects').select('*').eq('user_id', req.user._id).order('updated_at', { ascending: false }));
    return res.json({ projects: rows });
  } catch (error) { return sendError(res, error, 'Could not load your portfolio'); }
}
async function savePortfolioProject(req, res) {
  try {
    const fields = await studentProject(req.body || {});
    const db = getSupabase();
    if (req.params.id && !Object.keys(fields.github_evidence || {}).length) {
      const previous = throwIfError(await db.from('student_projects').select('github_evidence').eq('id', req.params.id).eq('user_id', req.user._id).maybeSingle());
      fields.github_evidence = previous?.github_evidence || {};
      const evidenceProject = { ...fields, github_evidence: fields.github_evidence };
      const evidenceScore = calculateProjectScore(evidenceProject);
      fields.score = evidenceScore.score;
      fields.score_breakdown = evidenceScore.breakdown;
      fields.extracted_skills = extractProjectSkills(evidenceProject);
    }
    const save = payload => req.params.id
      ? db.from('student_projects').update(payload).eq('id', req.params.id).eq('user_id', req.user._id).select('*').maybeSingle()
      : db.from('student_projects').insert({ ...payload, user_id: req.user._id }).select('*').single();
    let result = await save(fields);
    if (result.error && isMissingColumn(result.error) && 'score' in fields) {
      const compatible = { ...fields };
      delete compatible.score;
      delete compatible.score_breakdown;
      delete compatible.extracted_skills;
      delete compatible.github_evidence;
      result = await save(compatible);
    }
    const row = throwIfError(result);
    if (!row) return res.status(404).json({ message: 'Project not found' });
    await recordActivity(req.user._id, req.user.timezone, 'project', `Added ${fields.title}`);
    await recomputePortfolioEvidence(req.user._id).catch(error => { if (!isMissingColumn(error)) throw error; });
    return res.status(req.params.id ? 200 : 201).json({ project: row });
  } catch (error) { return sendError(res, error, 'Could not save project'); }
}
async function deletePortfolioProject(req, res) {
  try {
    const result = throwIfError(await getSupabase().from('student_projects').delete().eq('id', req.params.id).eq('user_id', req.user._id).select('id'));
    if (!result.length) return res.status(404).json({ message: 'Project not found' });
    await recomputePortfolioEvidence(req.user._id).catch(error => { if (!isMissingColumn(error)) throw error; });
    return res.status(204).end();
  } catch (error) { return sendError(res, error, 'Could not delete project'); }
}
async function getProjectFeed(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('recruiter_projects').select('*').eq('status', 'open').order('created_at', { ascending: false }).limit(100));
    const profiles = rows.length ? throwIfError(await db.from('profiles').select('id,name,company,avatar').in('id', [...new Set(rows.map(row => row.recruiter_id))])) : [];
    const map = new Map(profiles.map(profile => [profile.id, profile]));
    return res.json({ projects: rows.map(row => ({ ...row, recruiter: map.get(row.recruiter_id) || null })) });
  } catch (error) { return sendError(res, error, 'Could not load project feed'); }
}
async function expressInterest(req, res) {
  try {
    const db = getSupabase();
    const project = throwIfError(await db.from('recruiter_projects').select('id,recruiter_id,status').eq('id', req.params.id).maybeSingle());
    if (!project || project.status !== 'open') return res.status(404).json({ message: 'This project is no longer open' });
    const existing=throwIfError(await db.from('project_invites').select('id,status').eq('project_id',project.id).eq('student_id',req.user._id).maybeSingle());
    if(existing?.status==='interested') return res.json({invite:existing,message:'You already expressed interest'});
    const invite = throwIfError(await db.from('project_invites').upsert({ project_id: project.id, recruiter_id: project.recruiter_id, student_id: req.user._id, status: 'interested', message: cleanText(req.body?.message, 1000), updated_at: new Date().toISOString() }, { onConflict: 'project_id,student_id' }).select('*').single());
    await notify(req,project.recruiter_id,'PROJECT_INTEREST','Student interested in your project',`${req.user.name} is interested in your project.`,{projectId:project.id,inviteId:invite.id});
    const [owner,projectInfo]=await Promise.all([db.from('profiles').select('id,name,email').eq('id',project.recruiter_id).maybeSingle(),db.from('recruiter_projects').select('title').eq('id',project.id).maybeSingle()]);if(owner.data?.email)await enqueueEmail({userId:owner.data.id,recipientEmail:owner.data.email,relatedType:'project',relatedId:project.id,templateKey:'project_update',variables:{candidate_name:owner.data.name,status:`${req.user.name} expressed interest`,role:projectInfo.data?.title||'your project'},idempotencyKey:`project:${project.id}:interest:${req.user._id}:${invite.id}`,respectUnsubscribe:true}).catch(e=>console.warn('[Project email]',e.message));
    return res.status(201).json({ invite });
  } catch (error) { return sendError(res, error, 'Could not express interest'); }
}
async function getStudentInvites(req, res) {
  try {
    const db = getSupabase();
    const rows = throwIfError(await db.from('project_invites').select('*').eq('student_id', req.user._id).order('created_at', { ascending: false }));
    const projectIds = [...new Set(rows.map(row => row.project_id))];
    const projects = projectIds.length ? throwIfError(await db.from('recruiter_projects').select('*').in('id', projectIds)) : [];
    const recruiterIds = [...new Set(rows.map(row => row.recruiter_id))];
    const recruiters = recruiterIds.length ? throwIfError(await db.from('profiles').select('id,name,company,avatar').in('id', recruiterIds)) : [];
    const projectMap = new Map(projects.map(row => [row.id, row]));
    const recruiterMap = new Map(recruiters.map(row => [row.id, row]));
    return res.json({ invites: rows.map(row => ({ ...row, project: projectMap.get(row.project_id), recruiter: recruiterMap.get(row.recruiter_id) })) });
  } catch (error) { return sendError(res, error, 'Could not load project invitations'); }
}
async function respondToInvite(req, res) {
  try {
    const status = ['interested','declined'].includes(req.body?.status) ? req.body.status : null;
    if (!status) return res.status(400).json({ message: 'Choose interested or declined' });
    const row = throwIfError(await getSupabase().from('project_invites').update({ status, updated_at: new Date().toISOString() }).eq('id', req.params.id).eq('student_id', req.user._id).select('*').maybeSingle());
    if (!row) return res.status(404).json({ message: 'Invitation not found' });
    await notify(req,row.recruiter_id,'PROJECT_INVITE_RESPONSE',status==='interested'?'Student accepted your invitation':'Student declined your invitation',`${req.user.name} ${status==='interested'?'is interested in':'declined'} your project invitation.`,{projectId:row.project_id,inviteId:row.id});
    const owner=throwIfError(await getSupabase().from('profiles').select('id,name,email').eq('id',row.recruiter_id).maybeSingle());if(owner?.email)await enqueueEmail({userId:owner.id,recipientEmail:owner.email,relatedType:'project',relatedId:row.project_id,templateKey:'project_update',variables:{candidate_name:owner.name,status:`${req.user.name} ${status} your invitation`,role:'your project'},idempotencyKey:`project:${row.id}:${status}`,respectUnsubscribe:true}).catch(e=>console.warn('[Project email]',e.message));
    return res.json({ invite: row });
  } catch (error) { return sendError(res, error, 'Could not respond to invitation'); }
}

async function getRecruiterProjects(req, res) {
  try {
    const db = getSupabase();
    const projects = throwIfError(await db.from('recruiter_projects').select('*').eq('recruiter_id', req.user._id).order('updated_at', { ascending: false }));
    const invites = projects.length ? throwIfError(await db.from('project_invites').select('id,project_id,student_id,status,message,created_at').in('project_id', projects.map(project => project.id)).order('created_at', { ascending: false })) : [];
    const students = invites.length ? throwIfError(await db.from('profiles').select('id,name,college,avatar').in('id', [...new Set(invites.map(invite => invite.student_id))])) : [];
    const studentMap = new Map(students.map(student => [student.id, student]));
    return res.json({ projects: projects.map(project => ({ ...project, responses: invites.filter(invite => invite.project_id === project.id).map(invite => ({ ...invite, student: studentMap.get(invite.student_id) })) })) });
  } catch (error) { return sendError(res, error, 'Could not load your projects'); }
}
async function createRecruiterProject(req, res) {
  try {
    const fields = recruiterProject(req.body || {});
    const project = throwIfError(await getSupabase().from('recruiter_projects').insert({ ...fields, recruiter_id: req.user._id }).select('*').single());
    return res.status(201).json({ project });
  } catch (error) { return sendError(res, error, 'Could not publish project'); }
}
async function updateRecruiterProject(req, res) {
  try {
    const fields = recruiterProject(req.body || {});
    if (req.body?.status !== undefined) {
      if (!['open','paused','closed'].includes(req.body.status)) return res.status(400).json({ message: 'Project status is invalid' });
      fields.status = req.body.status;
    }
    const project = throwIfError(await getSupabase().from('recruiter_projects').update(fields).eq('id', req.params.id).eq('recruiter_id', req.user._id).select('*').maybeSingle());
    if (!project) return res.status(404).json({ message: 'Project not found' });
    return res.json({ project });
  } catch (error) { return sendError(res, error, 'Could not update project'); }
}
async function getProjectResponses(req,res) {
  try {
    const db = getSupabase();
    const project = throwIfError(await db.from('recruiter_projects').select('id').eq('id',req.params.id).eq('recruiter_id',req.user._id).maybeSingle());
    if (!project) return res.status(404).json({message:'Project not found'});
    const rows = throwIfError(await db.from('project_invites').select('*').eq('project_id',project.id).order('created_at',{ascending:false}));
    const ids=[...new Set(rows.map(row=>row.student_id))];
    const profiles=ids.length?throwIfError(await db.from('profiles').select('id,name,college,grad_year,avatar,badges,reputation').in('id',ids)):[];
    const map=new Map(profiles.map(profile=>[profile.id,profile]));
    return res.json({responses:rows.map(row=>({...row,student:map.get(row.student_id)}))});
  } catch(error) { return sendError(res,error,'Could not load project responses'); }
}
async function deleteRecruiterProject(req, res) {
  try {
    const rows = throwIfError(await getSupabase().from('recruiter_projects').delete().eq('id', req.params.id).eq('recruiter_id', req.user._id).select('id'));
    if (!rows.length) return res.status(404).json({ message: 'Project not found' });
    return res.status(204).end();
  } catch (error) { return sendError(res, error, 'Could not delete project'); }
}
async function getProjectMatches(req, res) {
  try {
    const db = getSupabase();
    const project = throwIfError(await db.from('recruiter_projects').select('*').eq('id', req.params.id).eq('recruiter_id', req.user._id).maybeSingle());
    if (!project) return res.status(404).json({ message: 'Project not found' });
    const projects = throwIfError(await db.from('student_projects').select('*').eq('visibility', 'public').limit(2000));
    const ids = [...new Set(projects.map(row => row.user_id))];
    if (!ids.length) return res.json({ matches: [] });
    const [profiles, passports] = await Promise.all([
      db.from('profiles').select('id,name,college,grad_year,avatar,handles,badges,reputation,bio').eq('role','STUDENT').in('id',ids),
      db.from('passports').select('user_id,score,strong_topics') .in('user_id',ids)
    ]);
    const profileRows = throwIfError(profiles).filter(profile => process.env.NODE_ENV !== 'production' || process.env.DEMO_MODE === 'true' || !isSample(profile));
    const passportMap = new Map(throwIfError(passports).map(row => [row.user_id,row]));
    const portfolioByStudent = new Map();
    for (const item of projects) portfolioByStudent.set(item.user_id, [...(portfolioByStudent.get(item.user_id) || []), item]);
    const matches = profileRows.map(profile => {
      const portfolio = portfolioByStudent.get(profile.id) || [];
      const skills = new Set(project.skills.map(skill => skill.toLowerCase()));
      const matchedSkills = [...new Set(portfolio.flatMap(item => item.skills || []))].filter(skill => skills.has(skill.toLowerCase()));
      const passport = passportMap.get(profile.id);
      const topicHits = (passport?.strong_topics || []).filter(topic => skills.has(topic.toLowerCase()));
      const fit = Math.round(100 * (0.75 * Math.min(1, matchedSkills.length / Math.max(1, project.skills.length)) + 0.25 * Math.min(1, topicHits.length / Math.max(1, project.skills.length))));
      return { user: { _id: profile.id, name: profile.name, college: profile.college, gradYear: profile.grad_year, avatar: profile.avatar, handles: profile.handles, badges: profile.badges, reputation: profile.reputation, isSample: isSample(profile) }, passport: { score: passport?.score || 0, strongTopics: passport?.strong_topics || [] }, matchPercentage: fit, matchedSkills, portfolio };
    }).filter(candidate => candidate.matchPercentage > 0).sort((a,b) => b.matchPercentage - a.matchPercentage).slice(0,100);
    return res.json({ matches });
  } catch (error) { return sendError(res, error, 'Could not find candidates for this project'); }
}
async function inviteCandidate(req, res) {
  try {
    const db = getSupabase();
    const project = throwIfError(await db.from('recruiter_projects').select('id,status').eq('id', req.params.id).eq('recruiter_id', req.user._id).maybeSingle());
    if (!project || project.status !== 'open') return res.status(404).json({ message: 'Open project not found' });
    const student = throwIfError(await db.from('profiles').select('id,role,bio').eq('id', req.body?.studentId).maybeSingle());
    if (!student || student.role !== 'STUDENT') return res.status(404).json({ message: 'Student not found' });
    if (isSample(student) && process.env.DEMO_MODE !== 'true') return res.status(409).json({ message: 'Preview profiles are read-only. Invite an active student instead.' });
    const existing=throwIfError(await db.from('project_invites').select('id,status').eq('project_id',project.id).eq('student_id',student.id).maybeSingle());
    if(existing&&['pending','interested'].includes(existing.status)) return res.status(409).json({message:'This student already has an active invitation or response'});
    const invite = throwIfError(await db.from('project_invites').upsert({ project_id: project.id, recruiter_id: req.user._id, student_id: student.id, message: cleanText(req.body?.message,1000), status: 'pending', updated_at: new Date().toISOString() }, { onConflict: 'project_id,student_id' }).select('*').single());
    await notify(req,student.id,'PROJECT_INVITE','You’ve been invited to a project',`${req.user.name} invited you to discuss a project.`,{projectId:project.id,inviteId:invite.id});
    const recipient=throwIfError(await db.from('profiles').select('id,name,email').eq('id',student.id).maybeSingle());const projectInfo=throwIfError(await db.from('recruiter_projects').select('title').eq('id',project.id).maybeSingle());if(recipient?.email)await enqueueEmail({userId:recipient.id,recruiterId:req.user._id,recipientEmail:recipient.email,relatedType:'project',relatedId:project.id,templateKey:'project_update',variables:{candidate_name:recipient.name,status:'You have a new project invitation',role:projectInfo.title||'a project'},idempotencyKey:`project:${invite.id}:invited`,respectUnsubscribe:true}).catch(e=>console.warn('[Project email]',e.message));
    return res.status(201).json({ invite });
  } catch (error) { return sendError(res, error, 'Could not invite this student'); }
}

module.exports = { getPortfolio, savePortfolioProject, deletePortfolioProject, getProjectFeed, expressInterest, getStudentInvites, respondToInvite, getRecruiterProjects, createRecruiterProject, updateRecruiterProject, deleteRecruiterProject, getProjectMatches, inviteCandidate, getProjectResponses };
