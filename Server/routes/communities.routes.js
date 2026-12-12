const { Router } = require('express');
const { handle } = require('../utils/http');
const { optionalAuth, requireAuth, requireRole } = require('../middleware/auth');
const c = require('../controllers/communities.controller');

const router = Router();

router.get('/communities', optionalAuth, handle(c.listCommunities));
router.get('/communities/my', requireAuth, handle(c.myCommunities));
router.get('/communities/:id', optionalAuth, handle(c.getCommunity));
router.post('/communities/:id/subscribe', requireAuth, handle(c.subscribe));
router.delete('/communities/:id/subscribe', requireAuth, handle(c.unsubscribe));
router.post('/communities/:id/notify', requireAuth, handle(c.toggleNotify));
router.patch('/communities/:id', requireAuth, handle(c.updateCommunity));
router.patch('/communities/:id/keepers', requireAuth, requireRole('admin'), handle(c.setKeepers));

router.post('/communities/:id/pin/:postId', requireAuth, handle(c.togglePinPost));
router.post('/communities/:id/invite-keeper', requireAuth, handle(c.inviteKeeper));
router.delete('/communities/:id/keepers/:userId', requireAuth, handle(c.removeKeeper));
router.get('/communities/:id/reports', requireAuth, handle(c.getCommunityReports));

// Админ-панель
router.get('/admin/community-candidates', requireAuth, requireRole('admin'), handle(c.listCandidates));
router.post('/admin/community-candidates/:id/approve', requireAuth, requireRole('admin'), handle(c.approveCandidate));
router.post('/admin/community-candidates/:id/reject', requireAuth, requireRole('admin'), handle(c.rejectCandidate));
router.post('/admin/crystallization/check', requireAuth, requireRole('admin'),
  handle(async () => ({ created: await checkAllTags() })));


module.exports = router;