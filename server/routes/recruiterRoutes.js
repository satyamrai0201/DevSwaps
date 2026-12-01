const express = require('express');
const router = express.Router();
const recruiterController = require('../controllers/recruiterController');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/roleCheck');
const interviews = require('../controllers/interviewController');

// Recruiter-only talent search & shortlisted candidates
router.use(auth, requireRole('RECRUITER'));

router.get('/search', recruiterController.searchTalent);
router.get('/interviews', interviews.listRecruiter);
router.post('/interviews', interviews.create);
router.get('/shortlists', recruiterController.getShortlists);
router.post('/shortlists', recruiterController.createShortlist);
router.put('/shortlists/:id', recruiterController.updateShortlist);
router.delete('/shortlists/:id', recruiterController.deleteShortlist);
router.get('/shortlists/:id/export', recruiterController.exportShortlistCsv);
const projects = require('../controllers/projectController');
router.get('/projects', projects.getRecruiterProjects);
router.post('/projects', projects.createRecruiterProject);
router.put('/projects/:id', projects.updateRecruiterProject);
router.delete('/projects/:id', projects.deleteRecruiterProject);
router.get('/projects/:id/matches', projects.getProjectMatches);
router.get('/projects/:id/responses', projects.getProjectResponses);
router.post('/projects/:id/invite', projects.inviteCandidate);

module.exports = router;
