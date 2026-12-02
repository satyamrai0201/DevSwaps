const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const recruiterController = require('../controllers/recruiterController');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/roleCheck');
const interviews = require('../controllers/interviewController');
const pipeline = require('../controllers/pipelineController');
const emailLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Email actions are limited to 30 per hour. Try again later.' } });

// Recruiter-only talent search & shortlisted candidates
router.use(auth, requireRole('RECRUITER'));

router.get('/search', recruiterController.searchTalent);
router.get('/interviews', interviews.listRecruiter);
router.post('/interviews', interviews.create);
router.get('/pipeline', pipeline.listPipeline);
router.post('/pipeline', pipeline.addCandidate);
router.patch('/pipeline/:id', pipeline.updateCandidate);
router.post('/pipeline/:id/email', emailLimiter, pipeline.email);
router.get('/roles', pipeline.listRoles);
router.post('/roles', pipeline.createRole);
router.get('/roles/:id/matches', pipeline.roleMatches);
router.get('/email-settings', pipeline.getEmailSettings);
router.put('/email-templates', pipeline.saveEmailTemplate);
router.put('/email-automations', pipeline.saveAutomation);
router.post('/pipeline/email-bulk', emailLimiter, pipeline.bulkEmail);
const projects = require('../controllers/projectController');
router.get('/projects', projects.getRecruiterProjects);
router.post('/projects', projects.createRecruiterProject);
router.put('/projects/:id', projects.updateRecruiterProject);
router.delete('/projects/:id', projects.deleteRecruiterProject);
router.get('/projects/:id/matches', projects.getProjectMatches);
router.get('/projects/:id/responses', projects.getProjectResponses);
router.post('/projects/:id/invite', projects.inviteCandidate);

module.exports = router;
