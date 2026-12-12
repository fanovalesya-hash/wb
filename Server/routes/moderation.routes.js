 const { Router } = require('express');
const { handle } = require('../utils/http');
const { requireAuth, requireRole } = require('../middleware/auth');
const m = require('../controllers/moderation.controller');

const router = Router();

router.post('/reports', requireAuth, handle(m.createReport));
router.get('/reports', requireAuth, handle(m.listReports));
router.post('/reports/:id/resolve', requireAuth, handle(m.resolveReport));

router.post('/posts/:id/hide', requireAuth, handle(m.hidePost));
router.post('/posts/:id/unhide', requireAuth, handle(m.unhidePost));
router.post('/comments/:commentId/hide', requireAuth, handle(m.hideComment));
router.post('/comments/:commentId/unhide', requireAuth, handle(m.unhideComment));

router.post('/admin/users/:userId/ban', requireAuth, requireRole('admin'), handle(m.globalBan));
router.delete('/admin/users/:userId/ban', requireAuth, requireRole('admin'), handle(m.globalUnban));
router.get('/admin/global-bans', requireAuth, requireRole('admin'), handle(m.listGlobalBans));

router.post('/communities/:id/bans/:userId', requireAuth, handle(m.communityBan));
router.delete('/communities/:id/bans/:userId', requireAuth, handle(m.communityUnban));
router.get('/communities/:id/bans', requireAuth, handle(m.listCommunityBans));

router.post('/appeals', requireAuth, handle(m.createAppeal));
router.get('/appeals', requireAuth, handle(m.listAppeals));
router.post('/appeals/:id/resolve', requireAuth, handle(m.resolveAppeal));

// В moderation.routes.js
router.post('/report-appeals', requireAuth, handle(m.createReportAppeal));
router.get('/report-appeals', requireAuth, requireRole('admin', 'mod'), handle(m.listReportAppeals));
router.post('/report-appeals/:id/resolve', requireAuth, requireRole('admin', 'mod'), handle(m.resolveReportAppeal));

module.exports = router;