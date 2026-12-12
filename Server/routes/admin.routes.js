const { Router } = require('express');
const { handle } = require('../utils/http');
const { requireAuth, requireRole } = require('../middleware/auth');
const admin = require('../controllers/admin.controller');

const router = Router();
router.use(requireAuth, requireRole('admin', 'mod'));

router.get('/users', requireRole('admin'), handle(admin.listUsers));
router.patch('/users/:id/role', requireRole('admin'), handle(admin.setRole));
router.delete('/users/:id', requireRole('admin'), handle(admin.deleteUser));
router.post('/users', requireRole('admin'), handle(admin.createUser))
router.get('/communities', requireRole('admin'), handle(admin.listCommunitiesAdmin));
router.delete('/communities/:id', requireRole('admin'), handle(admin.disbandCommunity));

router.get('/report-appeals', requireRole('admin', 'mod'), handle(admin.listReportAppeals));
router.post('/report-appeals/:id/resolve', requireRole('admin', 'mod'), handle(admin.resolveReportAppeal));

router.get('/mod-stats', handle(admin.getModStats));

module.exports = router;